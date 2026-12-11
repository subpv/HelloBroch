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

FROM node:22-alpine
ARG APP_VERSION=
ENV NODE_ENV=production APP_VERSION=$APP_VERSION HB_DATA_DIR=/data HB_WEB_DIR=/app/web HB_APK_DIR=/app/apk PORT=8080 NODE_NO_WARNINGS=1 TZ=Europe/Berlin
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /src/server/dist/server.mjs server.mjs
COPY --from=build /src/app/dist web
# Release-Builds legen hellobroch.apk + latest.json in apk/ (in normalen Builds ist dort nur .keep)
COPY apk /app/apk
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "server.mjs"]
