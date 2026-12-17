import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Groq from "groq-sdk";
import { lipSync } from "./modules/lip-Sync.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });


app.use(express.json({ limit: "50mb" }));
app.use(cors({ origin: "*", methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],}));
const ANIMATION_MAP = {
  happy:     { animation: "TalkingOne",        facialExpression: "smile" },
  excited:   { animation: "TalkingTwo",        facialExpression: "surprised" },
  thoughtful:{ animation: "ThoughtfulHeadShake", facialExpression: "thoughtful" },
  surprised: { animation: "Surprised",         facialExpression: "surprised" },
  dismissive:{ animation: "DismissingGesture", facialExpression: "default" },
  sad:       { animation: "SadIdle",           facialExpression: "sad" },
  angry:     { animation: "Angry",             facialExpression: "angry" },
  curious:   { animation: "ThoughtfulHeadShake", facialExpression: "default" },
  confident: { animation: "TalkingTwo",        facialExpression: "smile" },
  default:   { animation: "TalkingThree",      facialExpression: "default" },
};

const processToAvatar = async (text) => {
  const completion = await groq.chat.completions.create({
    messages: [
      {
        role: "system",
        content: `Your name is Nova. Reply in 1-2 short sentences only. Be direct and friendly.
Also pick ONE animation tag that best matches your response tone and append it on a new line at the very end, exactly like: [ANIM:happy]
Available tags: happy, excited, thoughtful, surprised, dismissive, sad, angry, curious, confident, default`
      },
      { role: "user", content: text }
    ],
    model: "openai/gpt-oss-20b",
    // gpt-oss reasons before answering and that reasoning bills against
    // max_tokens. At 140 it routinely spent the entire budget thinking and
    // returned empty content, leaving the avatar silent.
    reasoning_effort: "low",
    max_tokens: 512,
  });

  let aiText = completion.choices[0].message.content?.trim();
  if (!aiText) {
    console.warn(`[LLM] Empty content (finish_reason: ${completion.choices[0].finish_reason})`);
    aiText = "Sorry, I didn't catch that — could you say it again?";
  }

  // Extract animation tag
  const animMatch = aiText.match(/\[ANIM:(\w+)\]/);
  const animKey = animMatch ? animMatch[1] : "default";
  aiText = aiText.replace(/\[ANIM:\w+\]/, "").trim();

  const { animation, facialExpression } = ANIMATION_MAP[animKey] || ANIMATION_MAP.default;
  console.log(`[Anim] ${animKey} → ${animation}`);

  return await lipSync({ messages: [{ text: aiText, facialExpression, animation }] });
};

app.post("/sts", async (req, res) => {
  const { audio } = req.body;
  const tempWebm = path.resolve(__dirname, "audios", `in_${Date.now()}.webm`);
  const tempWav = path.resolve(__dirname, "audios", `in_${Date.now()}.wav`);

  try {
    fs.writeFileSync(tempWebm, Buffer.from(audio, "base64"));
    const { execSync } = await import("child_process");
    execSync(`ffmpeg -i "${tempWebm}" -ar 16000 -ac 1 -c:a pcm_s16le "${tempWav}" -y`, { stdio: 'ignore' });

    const transcription = await groq.audio.transcriptions.create({
      file: fs.createReadStream(tempWav),
      model: "whisper-large-v3",
    });

    const messages = await processToAvatar(transcription.text);
    res.send({ messages });
  } catch (err) {
    res.status(500).send("Error");
  } finally {
    if (fs.existsSync(tempWebm)) fs.unlinkSync(tempWebm);
    if (fs.existsSync(tempWav)) fs.unlinkSync(tempWav);
  }
});

app.post("/tts", async (req, res) => {
  console.log("[TTS] Received message:", req.body.message);
  const messages = await processToAvatar(req.body.message);
  res.send({ messages });
});
app.get("/", (req, res) => {
  res.send("Fast Avatar Server is running.");
});
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`🚀 Fast Avatar Server: http://localhost:${PORT}`));