FROM node:24-alpine@sha256:a34ab6d7f6f4813f4d0c5469d74685604b962fbdbf5793a7bc7b4998ecb867c8
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --omit=dev --no-audit --no-fund && mkdir -p /data && chown node:node /data
COPY server.js radar.js cube.js ./
COPY web ./web
COPY data ./data
USER node
ENV HOST=0.0.0.0 PORT=3096 DATA_DIR=/data NODE_ENV=production
EXPOSE 3096
VOLUME ["/data"]
HEALTHCHECK --interval=20s --timeout=5s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:3096/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["node","server.js"]
