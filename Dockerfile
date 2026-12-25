FROM node:22-bookworm-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ .
RUN npm run build
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY ai-backend/requirements.txt /srv/ai/
RUN python3 -m venv /opt/py && /opt/py/bin/pip install --no-cache-dir -r /srv/ai/requirements.txt
COPY ai-backend/*.py /srv/ai/
COPY backend/src ./src
COPY backend/app.js backend/cloud.mjs ./
RUN mkdir -p public/temp && chown -R node:node public
COPY --from=web /web/dist /srv/web
USER node
ENV NODE_ENV=production
CMD ["node","--env-file=/secrets/app/config","cloud.mjs"]
