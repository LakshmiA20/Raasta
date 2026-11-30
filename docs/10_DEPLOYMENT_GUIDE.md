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

The API starts without `GROQ_API_KEY` and returns a configuration-unavailable response; the frontend then uses its labelled deterministic fallback. To enable AI locally, create the ignored root `.env` file and set `GROQ_API_KEY` there. Optional server variables include `GROQ_MODEL`, `GROQ_TIMEOUT_MS`, and `GROQ_GOAL_MAX_COMPLETION_TOKENS` (default 5000; capped at 6000).

## Docker Compose

```bash
docker compose up --build
```

Compose also works without `.env` or a key. To enable Groq in Compose, create the ignored root `.env` and set `GROQ_API_KEY` there.

Compose starts an Nginx-served frontend and the Express API. Nginx proxies `/api` to the API container. The app works without a key; the curated bank journey remains deterministic. Groq credentials belong only in `.env` or the hosting platform's server-side secret store and must never be committed or exposed as `VITE_*`.

## Separate frontend/backend hosting

A static Vercel frontend can set `VITE_API_BASE_URL` to a separately hosted Node 22 API. Deploy the `server/Dockerfile` (or run `node server/index.mjs`) on a host that supports a long-running Node service/container. Configure `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_TIMEOUT_MS`, and optionally `GROQ_GOAL_MAX_COMPLETION_TOKENS` on that backend; the last setting defaults to 5000 and is capped at 6000. Set `ALLOWED_ORIGINS` to the exact frontend origin. No specific backend host is selected or provisioned in this prototype. The browser never receives the provider secret.

## Optional live link

If hosted for judging, use the same build as the repository, require no login, and document the URL separately from secrets.
