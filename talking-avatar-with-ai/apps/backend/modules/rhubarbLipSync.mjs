import { execCommand } from "../utils/files.mjs";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");

// Rhubarb mouth shape map (A-H, X=silence)
// Maps common English phoneme patterns to mouth shapes
const PHONEME_MAP = {
  // Silence / rest
  " ": "X", ",": "X", ".": "X", "!": "X", "?": "X",
  // B, M, P sounds
  b: "A", m: "A", p: "A",
  // EE sounds
  e: "B", i: "B",
  // EH sounds
  a: "C",
  // AY/AI sounds
  y: "D",
  // OH sounds
  o: "E",
  // W/OO sounds
  w: "F", u: "F",
  // F/V sounds
  f: "G", v: "G",
  // Everything else (L, T, D, N, S, etc.)
};

function textToMouthCues(text, durationSec) {
  const chars = text.toLowerCase().replace(/[^a-z ,.\!\?]/g, "");
  if (!chars.length) return [{ start: 0, end: durationSec, value: "X" }];

  const timePerChar = durationSec / chars.length;
  const cues = [];
  let current = null;

  chars.split("").forEach((ch, i) => {
    const shape = PHONEME_MAP[ch] || "H";
    const start = i * timePerChar;
    const end = (i + 1) * timePerChar;

    if (current && current.value === shape) {
      current.end = end;
    } else {
      if (current) cues.push(current);
      current = { start, end, value: shape };
    }
  });
  if (current) cues.push(current);

  return cues;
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
    await new Promise(r => setTimeout(r, 200));
  }
  return 3.0;
}

export const getPhonemes = async ({ message, text }) => {
  try {
    const mp3Path = path.join(backendDir, "audios", `message_${message}.mp3`);
    const wavPath = path.join(backendDir, "audios", `message_${message}.wav`);
    const jsonPath = path.join(backendDir, "audios", `message_${message}.json`);

    const duration = await getAudioDuration(mp3Path);
    const mouthCues = textToMouthCues(text || "", duration);

    fs.writeFileSync(jsonPath, JSON.stringify({ mouthCues }, null, 2));
    console.log(`[LipSync] Generated ${mouthCues.length} cues for ${duration.toFixed(2)}s audio`);
  } catch (error) {
    console.error(`[LipSync Error]:`, error.message);
  }
};
