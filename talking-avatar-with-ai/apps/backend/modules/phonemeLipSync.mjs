import { spawn } from "child_process";
import { execCommand } from "../utils/files.mjs";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");

const ESPEAK = process.env.ESPEAK_BIN || "espeak-ng";

// espeak-ng (en-us) phoneme -> Rhubarb mouth shape.
// A closed (P/B/M)   B teeth together (most consonants, EE)   C open (EH)
// D wide open (AA)   E rounded-open (AW/ER)                   F puckered (OO/W)
// G lip to teeth (F/V)   H tongue visible (L/TH)              X rest
const VISEME = {
  // stops
  p: "A", b: "A", m: "A",
  t: "B", d: "B", k: "B", g: "B", "t#": "B", "?": "X",
  // affricates + sibilants
  tS: "B", dZ: "B", s: "B", z: "B", S: "B", Z: "B",
  // fricatives
  f: "G", v: "G", T: "H", D: "H", h: "B",
  // nasals
  n: "B", N: "B",
  // approximants
  l: "H", L: "H", "@L": "H", r: "E", w: "F", j: "B",
  // vowels, front/close
  "i:": "B", i: "B", I: "B", eI: "B", "I@": "B",
  // vowels, mid
  e: "C", E: "C", "e@": "C", "@": "C", "@2": "C", V: "C", "3:": "E",
  // vowels, open
  a: "D", "a#": "D", "A:": "D", "A@": "D", aI: "D", aU: "D",
  // vowels, back/rounded
  "0": "E", "O:": "E", OI: "E", oU: "F", U: "F", "u:": "F", "U@": "F",
};

// Relative durations. Normalised against the real audio length later, so these
// only need to be right in proportion to each other, not in absolute ms.
const LONG_VOWELS = new Set(["i:", "A:", "O:", "u:", "3:", "aI", "aU", "OI", "oU", "eI", "e@", "I@", "U@", "A@"]);
const SHORT_VOWELS = new Set(["I", "e", "E", "a", "a#", "0", "U", "V", "@", "@2", "@L", "i"]);
const AFFRICATES = new Set(["tS", "dZ"]);
const FRICATIVES = new Set(["f", "v", "T", "D", "s", "z", "S", "Z", "h"]);
const NASALS = new Set(["m", "n", "N"]);
const APPROXIMANTS = new Set(["l", "L", "r", "w", "j"]);
const STOPS = new Set(["p", "b", "t", "d", "k", "g", "t#", "?"]);

const LEAD_PAUSE = 60;   // Piper leaves a little silence at each end
const CLAUSE_PAUSE = 190; // espeak emits one line per clause, so breaks = punctuation
const MIN_CUE = 0.035;   // shorter than this reads as a flicker, not a mouth shape

function weightOf(p) {
  if (LONG_VOWELS.has(p)) return 145;
  if (SHORT_VOWELS.has(p)) return 95;
  if (AFFRICATES.has(p)) return 95;
  if (FRICATIVES.has(p)) return 100;
  if (NASALS.has(p)) return 75;
  if (APPROXIMANTS.has(p)) return 70;
  if (STOPS.has(p)) return 55;
  return 80;
}

// Text goes in over stdin so punctuation and leading dashes can't be read as flags.
function phonemize(text) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ESPEAK, ["-v", "en-us", "-q", "-x", "--sep=_"]);
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d) => (stdout += d.toString()));
    proc.stderr.on("data", (d) => (stderr += d.toString()));
    proc.on("error", reject);
    proc.on("close", (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`espeak-ng exited ${code}: ${stderr}`))
    );
    proc.stdin.write(text);
    proc.stdin.end();
  });
}

function buildCues(phonemeText, duration) {
  const lines = phonemeText.split("\n").map((l) => l.trim()).filter(Boolean);
  const items = [{ v: "X", w: LEAD_PAUSE }];

  lines.forEach((line, lineIndex) => {
    // A line break in espeak's output is a clause boundary, i.e. a real pause.
    if (lineIndex > 0) items.push({ v: "X", w: CLAUSE_PAUSE });

    // No gap between words: speech doesn't close the mouth at every word edge.
    line.split(/\s+/).filter(Boolean).forEach((word) => {
      word.split("_").filter(Boolean).forEach((token) => {
        let p = token;
        let stressed = false;
        while (p && (p[0] === "'" || p[0] === "," || p[0] === "%")) {
          stressed = stressed || p[0] === "'";
          p = p.slice(1);
        }
        if (!p) return;
        items.push({
          v: VISEME[p] ?? "B",
          w: weightOf(p) * (stressed ? 1.25 : 1),
        });
      });
    });
  });

  items.push({ v: "X", w: LEAD_PAUSE });

  const totalWeight = items.reduce((sum, it) => sum + it.w, 0);
  if (!totalWeight) return [{ start: 0, end: duration, value: "X" }];

  // Stretch the weighted sequence onto the measured audio length.
  const scale = duration / totalWeight;
  const cues = [];
  let t = 0;
  for (const it of items) {
    const start = t;
    t += it.w * scale;
    const last = cues[cues.length - 1];
    if (last && last.value === it.v) {
      last.end = t;
    } else if (last && t - start < MIN_CUE) {
      last.end = t; // absorb slivers into the previous shape
    } else {
      cues.push({ start, end: t, value: it.v });
    }
  }

  if (cues.length) cues[cues.length - 1].end = duration;
  return cues.map((c) => ({
    start: Number(c.start.toFixed(3)),
    end: Number(c.end.toFixed(3)),
    value: c.value,
  }));
}

async function getAudioDuration(audioPath) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const stat = fs.statSync(audioPath);
      if (stat.size > 1000) {
        const stdout = await execCommand({
          command: `ffprobe -v error -show_entries format=duration -of csv=p=0 "${audioPath}"`,
        });
        const dur = parseFloat(stdout.trim());
        if (dur > 0) return dur;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  return 3.0;
}

export const getPhonemes = async ({ message, text }) => {
  const mp3Path = path.join(backendDir, "audios", `message_${message}.mp3`);
  const jsonPath = path.join(backendDir, "audios", `message_${message}.json`);

  try {
    const duration = await getAudioDuration(mp3Path);
    const phonemeText = await phonemize(text || "");
    const mouthCues = buildCues(phonemeText, duration);

    fs.writeFileSync(jsonPath, JSON.stringify({ mouthCues }, null, 2));
    console.log(`[LipSync] ${mouthCues.length} cues over ${duration.toFixed(2)}s audio`);
  } catch (error) {
    console.error(`[LipSync Error]:`, error.message);
    // Never leave the frontend without a transcript to read.
    fs.writeFileSync(jsonPath, JSON.stringify({ mouthCues: [{ start: 0, end: 3, value: "X" }] }, null, 2));
  }
};
