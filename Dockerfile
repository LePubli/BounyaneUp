FROM node:22-bookworm-slim

# poppler : permet à Claude de lire les PDF page par page (notes scannées ou manuscrites)
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils && rm -rf /var/lib/apt/lists/*

# Claude Code (CLI) : fait l'analyse avec ton abonnement Claude
RUN npm install -g @anthropic-ai/claude-code && npm cache clean --force

WORKDIR /srv
COPY server/ ./server/
COPY public/ ./public/

# HOME dans le volume : garde la connexion Claude entre les redémarrages
ENV NODE_ENV=production DATA_DIR=/data HOME=/data/home PORT=8000
RUN mkdir -p /data/home && chown -R node:node /data
USER node
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/server.js"]
