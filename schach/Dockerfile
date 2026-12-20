FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY scripts ./scripts
COPY server ./server
COPY client ./client

RUN npm run build && mkdir -p /app/data && chown -R node:node /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3050
ENV DATA_DIR=/app/data
ENV MAX_ROOMS=100

EXPOSE 3050

USER node

HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3050/api/health').then(async r => { const d = await r.json(); process.exit(r.ok && d.dbOk === true ? 0 : 1); }).catch(() => process.exit(1))"

CMD ["node", "server/main.js"]
