import { spawn, exec } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VOICE_MODEL = path.join(__dirname, "..", "piper_voices", "en_US-ryan-high.onnx");

// piper binary location differs by platform
const PIPER = process.platform === "linux"
  ? "piper"
  : "/Users/riyareddy/Library/Python/3.9/bin/piper";

export async function convertTextToSpeech({ text, fileName }) {
  const wavOut = fileName.replace(/\.mp3$/, "_raw.wav");

  await new Promise((resolve, reject) => {
    const proc = spawn(PIPER, ["--model", VOICE_MODEL, "--output_file", wavOut]);
    let stderr = "";
    proc.stderr.on("data", d => stderr += d.toString());
    proc.stdin.write(text);
    proc.stdin.end();
    proc.on("close", code => code === 0 ? resolve() : reject(new Error(`piper exited ${code}: ${stderr}`)));
    proc.on("error", reject);
  });

  await execAsync(`ffmpeg -y -i "${wavOut}" -codec:a libmp3lame -q:a 2 "${fileName}"`);
  fs.unlinkSync(wavOut);

  const size = fs.statSync(fileName).size;
  console.log(`[Piper] Audio saved to: ${fileName} (${size} bytes)`);
}
