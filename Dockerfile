# Images for `docker compose up`: --target backend | web | ai-bot
FROM node:24-slim AS node
WORKDIR /app
RUN npm install -g pnpm@12.15.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY contracts/midnight/package.json contracts/midnight/
COPY scripts/package.json scripts/

FROM node AS backend
RUN pnpm install --frozen-lockfile --filter @jobsafe/backend
COPY backend backend
COPY contracts/aiken/plutus.json contracts/aiken/
COPY scripts/seed-data.json scripts/
WORKDIR /app/backend
USER node
EXPOSE 4000
# Without SLBFE_PKH there is nothing to read on-chain: start with sample data instead of an empty server.
CMD ["sh", "-c", "if [ -n \"$SLBFE_PKH\" ]; then exec node --import tsx src/server.ts; else exec node --import tsx src/demo.ts; fi"]

FROM node AS web-build
RUN pnpm install --frozen-lockfile --filter @jobsafe/frontend --filter @jobsafe/midnight
COPY contracts/midnight/src contracts/midnight/src
COPY backend/src/verdict.ts backend/src/
COPY frontend frontend
# Address in the QR posters. Empty = wherever the app is opened.
ARG VITE_FRONTEND_URL
RUN pnpm --filter @jobsafe/frontend build

FROM nginx:1.29-alpine AS web
COPY frontend/security-headers.conf /etc/nginx/
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/frontend/dist /usr/share/nginx/html

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS ai-bot
WORKDIR /app
COPY ai-bot/pyproject.toml ai-bot/uv.lock ai-bot/.python-version ./
RUN uv sync --locked --no-dev
COPY ai-bot/app app
COPY ai-bot/prompts prompts
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER nobody
EXPOSE 8000
# With a bot token: the Telegram bot. Without: only the HTTP service, to try it at http://localhost:8000/docs
CMD ["sh", "-c", "if [ -n \"$TELEGRAM_BOT_TOKEN\" ]; then exec python -m app.bot; else exec uvicorn app.api:app --host 0.0.0.0 --port 8000; fi"]
