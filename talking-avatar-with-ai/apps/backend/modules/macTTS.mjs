import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import os from "os";
import { fileURLToPath } from "url";

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VOICE_MODEL = path.join(__dirname, "..", "piper_voices", "en_US-ryan-high.onnx");

export async function convertTextToSpeech({ text, fileName }) {
  // Piper outputs WAV, but lip-Sync.mjs expects mp3 — convert after
  const wavOut = fileName.replace(/\.mp3$/, "_raw.wav");
  const tmpScript = path.join(os.tmpdir(), `tts_${Date.now()}.py`);

  const script = `
import subprocess, json, sys
text = ${JSON.stringify(text)}
wav_out = ${JSON.stringify(wavOut)}
model = ${JSON.stringify(VOICE_MODEL)}
proc = subprocess.run(
    ["python3", "-m", "piper", "--model", model, "--output_file", wav_out],
    input=text.encode(),
    capture_output=True
)
if proc.returncode != 0:
    sys.exit(proc.stderr.decode())
`;
  fs.writeFileSync(tmpScript, script);
  try {
    await execAsync(`python3 "${tmpScript}"`);
    // Convert WAV → MP3 so the rest of the pipeline is unchanged
    await execAsync(`ffmpeg -y -i "${wavOut}" -codec:a libmp3lame -q:a 2 "${fileName}"`);
    fs.unlinkSync(wavOut);
    console.log(`[Piper] Audio saved to: ${fileName}`);
  } finally {
    if (fs.existsSync(tmpScript)) fs.unlinkSync(tmpScript);
  }
}
