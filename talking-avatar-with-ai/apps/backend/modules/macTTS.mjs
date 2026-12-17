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
  if (process.platform === "linux") {
    await piperTTS(text, fileName);
  } else {
    await edgeTTS(text, fileName);
  }
}

async function edgeTTS(text, fileName) {
  const EDGE_TTS = "/tmp/kokoro_env/bin/edge-tts";
  const safeText = text.replace(/"/g, '\\"');
  await execAsync(`${EDGE_TTS} --voice en-US-AndrewNeural --text "${safeText}" --write-media "${fileName}"`);
  console.log(`[EdgeTTS] Audio saved to: ${fileName}`);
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
