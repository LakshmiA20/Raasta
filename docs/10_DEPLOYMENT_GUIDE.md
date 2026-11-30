# Deployment guide

## Local

```bash
npm install
npm run api
```

In another terminal:

```bash
npm run dev
```

The API starts without `OPENAI_API_KEY` and returns a configuration-unavailable response; the frontend then uses its labelled deterministic fallback. To enable AI locally, copy `.env.example` to `.env` and set `OPENAI_API_KEY` in that untracked file.

## Docker Compose

```bash
copy .env.example .env
docker compose up --build
```

Compose starts an Nginx-served frontend and the Express API. Nginx proxies `/api` to the API container. The app shows and works without a key; contextual responses are deterministic and labelled. OpenAI credentials belong only in `.env` or the hosting platform's server-side secret store and must never be committed or exposed as `VITE_*`.

## Separate frontend/backend hosting

A static Vercel frontend can set `VITE_API_BASE_URL` to a separately hosted Node 22 API. Deploy the `server/Dockerfile` (or run `node server/index.mjs`) on a host that supports a long-running Node service/container. Configure `OPENAI_API_KEY`, `OPENAI_MODEL`, and `OPENAI_TIMEOUT_MS` on that backend, and set `ALLOWED_ORIGINS` to the exact frontend origin. No specific backend host is selected or provisioned in this prototype. The browser never receives the provider secret.

## Optional live link

If hosted for judging, use the same build as the repository, require no login, and document the URL separately from secrets.
