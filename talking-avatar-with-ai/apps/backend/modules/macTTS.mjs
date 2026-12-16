import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);
const VOICE = "en-US-AndrewNeural";
const EDGE_TTS = process.platform === "linux"
  ? "edge-tts"
  : "/tmp/kokoro_env/bin/edge-tts";

export async function convertTextToSpeech({ text, fileName }) {
  const safeText = text.replace(/"/g, '\\"');
  await execAsync(`${EDGE_TTS} --voice ${VOICE} --text "${safeText}" --write-media "${fileName}"`);
  console.log(`[EdgeTTS] Audio saved to: ${fileName}`);
}
