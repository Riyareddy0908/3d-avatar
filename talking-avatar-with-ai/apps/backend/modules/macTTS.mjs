import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import os from "os";

const execAsync = promisify(exec);

export async function convertTextToSpeech({ text, fileName }) {
  const tmpScript = path.join(os.tmpdir(), `tts_${Date.now()}.py`);
  const script = `from gtts import gTTS\ntts = gTTS(${JSON.stringify(text)}, lang='en', tld='com')\ntts.save(${JSON.stringify(fileName)})\n`;
  fs.writeFileSync(tmpScript, script);
  try {
    await execAsync(`python3 "${tmpScript}"`);
    console.log(`[gTTS] Audio saved to: ${fileName}`);
  } finally {
    fs.unlinkSync(tmpScript);
  }
}
