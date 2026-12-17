FROM node:22-bookworm-slim

WORKDIR /app

# better-sqlite3 uses a prebuilt binary when available; the toolchain is a fallback.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ espeak-ng \
 && rm -rf /var/lib/apt/lists/*

COPY package.json ./
# The official node image ships its headers; pointing node-gyp at them avoids a download if the prebuilt binary is missing.
ENV npm_config_nodedir=/usr/local
RUN npm install --omit=dev

COPY . .

RUN mkdir -p /app/data

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/app/data/patoghbot.db

EXPOSE 8080

CMD ["node", "server/index.js"]
