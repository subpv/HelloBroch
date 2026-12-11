# HelloBroch: Server + Weboberfläche (+ Android-APK bei Release-Builds) in einem Image.
# Bauen im Repo-Ordner:  docker build -t hellobroch .
FROM node:22-alpine AS build
WORKDIR /src
COPY app/package*.json app/
RUN cd app && npm ci --legacy-peer-deps
COPY server/package*.json server/
RUN cd server && npm ci
COPY app app
COPY server server
ARG APP_VERSION=
ENV APP_VERSION=$APP_VERSION
RUN cd app && npx tsc --noEmit && npx vite build
RUN cd server && npm test && npm run build

# Laufzeit auf Debian (nicht Alpine), weil das Claude-Code-Programm dort sicher läuft
FROM node:22-slim
ARG APP_VERSION=
ENV NODE_ENV=production APP_VERSION=$APP_VERSION HB_DATA_DIR=/data HB_WEB_DIR=/app/web HB_APK_DIR=/app/apk PORT=8080 NODE_NO_WARNINGS=1 TZ=Europe/Berlin \
    HOME=/data/home DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
RUN apt-get update && apt-get install -y --no-install-recommends tzdata ca-certificates && rm -rf /var/lib/apt/lists/*
# Claude Code: plant die Woche und schätzt Nährwerte, angemeldet mit deinem Claude-Abo
# (CLAUDE_CODE_OAUTH_TOKEN, einmal am PC mit `claude setup-token` erzeugen). Kein API-Schlüssel nötig. Ohne Token ist Claude aus.
RUN npm install -g @anthropic-ai/claude-code && npm cache clean --force
WORKDIR /app
COPY --from=build /src/server/dist/server.mjs server.mjs
COPY --from=build /src/app/dist web
# Release-Builds legen hellobroch.apk + latest.json in apk/ (in normalen Builds ist dort nur .keep)
COPY apk /app/apk
RUN mkdir -p /data/home
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
