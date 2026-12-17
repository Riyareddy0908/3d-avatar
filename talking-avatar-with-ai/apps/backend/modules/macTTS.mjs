import { spawn, exec } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import os from "os";
import { fileURLToPath } from "url";

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VOICE_MODEL = path.join(__dirname, "..", "piper_voices", "en_US-ryan-high.onnx");

export async function convertTextToSpeech({ text, fileName }) {
  if (process.platform === "linux") {
    await piperTTS(text, fileName);
  } else {
    await edgeTTS(text, fileName);
  }
}

async function edgeTTS(text, fileName) {
  // Use macOS built-in `say` with Eddy (US) male voice — works fully offline
  const aiffFile = fileName.replace(/\.mp3$/, ".aiff");
  await new Promise((resolve, reject) => {
    const proc = spawn("say", ["-v", "Eddy (English (US))", "-o", aiffFile, "--", text]);
    proc.on("close", code => code === 0 ? resolve() : reject(new Error(`say exited ${code}`)));
    proc.on("error", reject);
  });
  // Convert AIFF → MP3
  await execAsync(`ffmpeg -y -i "${aiffFile}" -codec:a libmp3lame -q:a 2 "${fileName}"`);
  fs.unlinkSync(aiffFile);
  const size = fs.statSync(fileName).size;
  console.log(`[macOS say] Audio saved to: ${fileName} (${size} bytes)`);
}

async function piperTTS(text, fileName) {
  const tmpScript = path.join(os.tmpdir(), `tts_${Date.now()}.py`);
  const wavOut = fileName.replace(/\.mp3$/, "_raw.wav");
  const script = `
import subprocess, sys
text = ${JSON.stringify(text)}
wav_out = ${JSON.stringify(wavOut)}
model = ${JSON.stringify(VOICE_MODEL)}
proc = subprocess.run(
    ["python3", "-m", "piper", "--model", model, "--output_file", wav_out],
    input=text.encode(), capture_output=True
)
if proc.returncode != 0:
    sys.exit(proc.stderr.decode())
`;
  fs.writeFileSync(tmpScript, script);
  try {
    await execAsync(`python3 "${tmpScript}"`);
    await execAsync(`ffmpeg -y -i "${wavOut}" -codec:a libmp3lame -q:a 2 "${fileName}"`);
    fs.unlinkSync(wavOut);
    console.log(`[Piper] Audio saved to: ${fileName}`);
  } finally {
    if (fs.existsSync(tmpScript)) fs.unlinkSync(tmpScript);
  }
}
