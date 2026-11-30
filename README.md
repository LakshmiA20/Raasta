# Raasta

Raasta is a voice-first procedural navigator for banking and government paperwork. It helps people describe what they need in their own words, understand a progressive journey, ask contextual questions, and update progress through speech.

The existing bank address/KYC journey remains Raasta's curated end-to-end flow. The application is also beginning an incremental expansion to Groq-generated task plans for other supported procedures; generated checkpoint previews are illustrative, not live institutional guidance.

## Product and competition sources

- [`docs/01_PRD.md`](docs/01_PRD.md) is the product source of truth.
- [`docs/02_HACKATHON_BRIEF.md`](docs/02_HACKATHON_BRIEF.md) records the screenshot-derived competition and submission constraints.
- [`docs/00_PROJECT_OVERVIEW.md`](docs/00_PROJECT_OVERVIEW.md) explains scope and document authority.
- The remaining documents define the approved technical and delivery approach.

## Current implementation status

The prototype includes the mobile-first dashboard, browser voice input/output, deterministic address-update fallback guidance, a journey workspace with checklist actions and undo, and local journey persistence with History/reopen. Contextual questions and new task-plan generation use the optional server-side Groq integration when configured. AI keys are not required to start or use the existing bank address demo. Generated task plans are illustrative and do not connect to an institution.

## Architecture at a glance

```mermaid
flowchart LR
  UI[React + Vite] --> Voice[Browser voice adapter]
  UI --> Actions[Local journey actions]
  UI -->|/api/chat| API[Express API]
  API --> Provider[Groq API via OpenAI-compatible Node SDK]
  Actions --> Store[Journey store]
  Store --> Local[(localStorage)]
  UI -. no key / failure .-> Rules[Deterministic demo answers]
```

The critical demo path does not require an external AI provider. Browser speech recognition and synthesis are preferred when supported; typed input, deterministic intent matching, and curated answers provide explicit fallbacks. Without AI configuration or when the provider fails, contextual replies are clearly labelled illustrative demo guidance.

Journeys, checklist state, the selected journey, language preference, and a bounded conversation history are stored in browser `localStorage`. If browser storage is blocked or full, Raasta continues in memory and explains that this session's progress will not persist. Credential and named identity-number messages are excluded from saved conversation, and long numeric strings are redacted. Browser storage is not encrypted.

## Try the prototype

1. Start Raasta with Vite or Docker Compose.
2. Sign in with the frontend-only demo credentials: `demo@raasta.com` / `raasta123`. This mock login does not send or persist the password; the demo session lasts for the current browser tab.
3. Speak a task request, or choose **Type your request instead**. With Groq configured, Raasta creates a task title, description, category, and illustrative checkpoints; vague requests can receive a clarification question.
4. If task generation is unavailable, clearly recognized bank address requests still open the existing local guide.
5. The existing bank address workspace retains its chatbot, checklist actions, undo, and History/reopen.

Sign Up is a non-functional “Coming soon” option. This login is only a demonstration gate, not authentication or a security control.

The curated steps and answers are illustrative. Confirm bank-specific document and submission requirements through the bank's official channels.

## Local development

Requirements:

- Node.js 22 or compatible current LTS
- npm
- Docker Desktop for the Compose path

For local development, run the backend and frontend in separate terminals:

```bash
npm install
npm run api
```

```bash
npm run dev
```

Open the local Vite URL shown in the terminal.

Copy `.env.example` to `.env` to configure the API. Leave `GROQ_API_KEY` blank to use fallback mode; add a key only to the untracked local `.env` to enable Groq responses and task-plan generation. `GROQ_API_KEY` is read only by the Node API. For direct cross-origin hosting, configure `ALLOWED_ORIGINS` with the exact frontend origin and set the public `VITE_API_BASE_URL` for the frontend build.

Useful checks:

```bash
npm run check
npm run build
npm test
```

The Phase 8 scenario-by-scenario evidence and gaps are recorded in [`docs/TESTING_MATRIX.md`](docs/TESTING_MATRIX.md). Before informal testing, use [`docs/USER_TESTING_PLAN.md`](docs/USER_TESTING_PLAN.md); current verification limits and known issues are in [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md).

## Docker Compose

The frontend and API run as two Compose services. Nginx proxies `/api` to the backend. The application starts without a real API key and uses the labelled deterministic fallback.

```bash
copy .env.example .env
docker compose up --build
```

Open http://localhost:4173.

`docker compose config` succeeds without `.env`; the API starts in no-key fallback mode. Never commit `.env`.

## Safety boundaries

Raasta must not request or store OTPs, PINs, passwords, full account credentials, Aadhaar, passport, PAN, or unnecessary personal identifiers. Credential and named identity-number messages are kept out of provider requests and excluded from local conversation storage; task generation rejects identifying numbers. Other task requests and contextual messages may be sent to Groq when a server key is configured. Local storage is not encrypted. Raasta must distinguish illustrative guidance from verified local requirements and must not guarantee eligibility, approval, timing, or official outcomes.

## Hackathon handoff

The target demo is no more than three minutes: speak the task, see the journey, ask a contextual question, speak a checklist update, confirm the update, and show the next step. The repository, README, `.env.example`, Docker startup, demo video, and pitch deck requirements are tracked in [`docs/02_HACKATHON_BRIEF.md`](docs/02_HACKATHON_BRIEF.md).
