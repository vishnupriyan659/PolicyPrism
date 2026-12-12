# Optional TrueFoundry Service / Docker Deployment Image for PolicyPrism Backend
FROM node:20-alpine

WORKDIR /app

COPY package.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm install --omit=dev

COPY server ./server
COPY scripts ./scripts

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1

CMD ["node", "server/src/server.js"]
