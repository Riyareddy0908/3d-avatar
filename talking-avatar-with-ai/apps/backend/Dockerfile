FROM --platform=linux/amd64 node:20-slim

RUN apt-get update && apt-get install -y \
    python3 python3-pip ffmpeg wget unzip \
    && rm -rf /var/lib/apt/lists/*

RUN pip3 install gtts --break-system-packages

WORKDIR /app

RUN wget -q https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.14.0/Rhubarb-Lip-Sync-1.14.0-Linux.zip \
    && unzip -q Rhubarb-Lip-Sync-1.14.0-Linux.zip \
    && cp Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb /app/rhubarb \
    && cp -r Rhubarb-Lip-Sync-1.14.0-Linux/res /app/res \
    && rm -rf Rhubarb-Lip-Sync-1.14.0-Linux* \
    && chmod +x /app/rhubarb

COPY package.json ./
RUN npm install

COPY . .

RUN mkdir -p audios

EXPOSE 3001
CMD ["node", "server.js"]
