FROM node:18-alpine

# Install yt-dlp + ffmpeg
RUN apk add --no-cache ffmpeg python3 curl && \
    curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    -o /usr/local/bin/yt-dlp && \
    chmod a+rx /usr/local/bin/yt-dlp

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Build Next.js
COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]
