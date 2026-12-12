# syntax=docker/dockerfile:1
# Stage 1: build the frontend (typecheck + vite build)
FROM node:24-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: FastAPI serves the API and the built UI from ONE process
FROM python:3.12-slim
# curl: the CamDX client shells out to it (token on stdin, never in argv)
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --create-home jomnuy \
    && mkdir /data && chown jomnuy /data
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY --from=web /app/frontend/dist frontend/dist

# Token is NOT baked in: pass CAMDX_TOKEN at runtime (compose reads .env).
ENV CHHAT_MODE=deploy CHHAT_DB=/data/app.db PYTHONUNBUFFERED=1
USER jomnuy
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8000/api/docs -o /dev/null || exit 1
CMD ["python", "-m", "uvicorn", "app.main:app", "--app-dir", "backend", "--host", "0.0.0.0", "--port", "8000"]
