# ─── Stage 1: Builder ─────────────────────────────────────────────────────────
FROM node:20.19.0-alpine AS builder

# Security: install only what's needed for build
RUN apk add --no-cache python3

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --prefer-offline --no-audit --no-fund

COPY . .
RUN npm run build

# Remove devDependencies from final node_modules
RUN npm prune --production

# ─── Stage 2: Runtime (minimal image) ────────────────────────────────────────
FROM node:20.19.0-alpine AS runtime

# Security: install runtime deps only
RUN apk add --no-cache ffmpeg curl && \
    curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    -o /usr/local/bin/yt-dlp && \
    chmod 755 /usr/local/bin/yt-dlp && \
    # Security: create non-root user to run the app
    addgroup -g 1001 -S alfbox && \
    adduser  -u 1001 -S alfbox -G alfbox && \
    # Create writable tmp dir for downloads
    mkdir -p /tmp/alfbox-dl && \
    chown alfbox:alfbox /tmp/alfbox-dl

WORKDIR /app

# Copy only production artifacts from builder
COPY --from=builder --chown=alfbox:alfbox /app/.next/standalone ./
COPY --from=builder --chown=alfbox:alfbox /app/.next/static ./.next/static
COPY --from=builder --chown=alfbox:alfbox /app/public ./public
COPY --from=builder --chown=alfbox:alfbox /app/server-prod.js ./server-prod.js

# Security: run as non-root
USER alfbox

EXPOSE 3000

# Health check — Railway uses this to detect if container is healthy
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -qO- http://localhost:3000/api/geoip || exit 1

CMD ["node", "server-prod.js"]
