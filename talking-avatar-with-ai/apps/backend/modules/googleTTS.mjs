import googleTTS from "google-tts-api";
import fs from "fs";
import https from "https";

export async function convertTextToSpeech({ text, fileName }) {
  const url = googleTTS.getAudioUrl(text, { lang: "en", slow: false, host: "https://translate.google.com" });

  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(fileName);
    https.get(url, (response) => {
      response.pipe(file);
      file.on("finish", () => {
        file.close();
        console.log(`[GoogleTTS] Audio saved to: ${fileName}`);
        resolve();
      });
    }).on("error", (err) => {
      fs.unlink(fileName, () => {});
      reject(err);
    });
  });
}
