FROM --platform=linux/amd64 node:20-slim

RUN apt-get update && apt-get install -y \
    python3 python3-pip ffmpeg wget unzip espeak-ng \
    && rm -rf /var/lib/apt/lists/*

RUN pip3 install piper-tts --break-system-packages

# Download Piper male voice model (en_US-ryan-high)
RUN mkdir -p /app/piper_voices \
    && wget -q -O /app/piper_voices/en_US-ryan-high.onnx \
       https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/high/en_US-ryan-high.onnx \
    && wget -q -O /app/piper_voices/en_US-ryan-high.onnx.json \
       https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ryan/high/en_US-ryan-high.onnx.json

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

RUN mkdir -p audios

EXPOSE 3001
CMD ["node", "server.js"]
