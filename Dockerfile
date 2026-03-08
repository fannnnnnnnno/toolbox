FROM node:20.19.0-alpine

# Install runtime dependencies
RUN apk add --no-cache ffmpeg python3 curl && \
    curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    -o /usr/local/bin/yt-dlp && \
    chmod 755 /usr/local/bin/yt-dlp && \
    addgroup -g 1001 -S alfbox && \
    adduser  -u 1001 -S alfbox -G alfbox

WORKDIR /app

# Install deps
COPY package.json package-lock.json* ./
RUN npm install --prefer-offline --no-audit --no-fund

# Build (runs as root — OK for build stage)
COPY . .
RUN npm run build && \
    # Fix: chown entire /app to alfbox AFTER build completes
    chown -R alfbox:alfbox /app

# Switch to non-root AFTER chown
USER alfbox

EXPOSE 3000

CMD ["node", "server-prod.js"]
