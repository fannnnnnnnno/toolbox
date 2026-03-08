FROM node:20.19.0-alpine

RUN apk add --no-cache ffmpeg python3 curl && \
    curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    -o /usr/local/bin/yt-dlp && \
    chmod a+rx /usr/local/bin/yt-dlp

WORKDIR /app

# package-lock.json* = copy jika ada, tidak error jika tidak ada
COPY package.json package-lock.json* ./

# npm install = buat lock baru jika tidak ada, lebih robust dari npm ci
RUN npm install --prefer-offline --no-audit

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]
