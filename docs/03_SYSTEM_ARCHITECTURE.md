# System architecture

## Status and authority

This document records the approved implementation architecture. The PRD remains authoritative for product behavior; this document must not narrow or contradict its functional requirements.

## Architecture goals

1. Make voice the genuine primary interaction when the browser supports it.
2. Keep the critical demo meaningful with no external AI key.
3. Keep voice state separate from journey state.
4. Make institutional/provider integrations replaceable.
5. Minimize services, dependencies, and operational risk.
6. Support a mobile-first interface and Docker Compose startup early.

## High-level design

```mermaid
flowchart TD
  Browser[Browser] --> App[React + TypeScript + Vite app]
  App --> UI[Progressive disclosure UI]
  App --> Voice[Voice adapter]
  App --> Conversation[Unified voice / typed conversation handler]
  App --> JourneyStore[Journey store]
  JourneyStore --> LocalStorage[(localStorage)]
  Voice --> SpeechRecognition[Browser SpeechRecognition]
  Voice --> SpeechSynthesis[Browser SpeechSynthesis]
  Voice -. unsupported .-> Fallback[Typed/demo fallback]
  Conversation --> Actions[Existing action recognizer and executor]
  Conversation -->|question / explanation| ClientProvider[HTTP AIProvider adapter]
  ClientProvider -->|POST /api/chat| API[Minimal Express API]
  API --> Validation[Request / response validation]
  Validation --> Groq[Groq structured chat completions]
  Conversation -. unavailable / no key .-> Rules[Deterministic illustrative response engine]
  Actions --> JourneyStore
```

## Component responsibilities

### App shell and UI

Owns routing between dashboard, workspace, roadmap overlay, and history. Renders accessible controls and visible state. It must not contain provider-specific logic.

### Voice adapter

Provides a stable interface for start, stop, cancel, transcript events, speech synthesis, capability detection, and error normalization. The implementation prefers browser speech APIs. Fallback mode is explicit and visible.

### Conversation handler and AIProvider boundary

The same application handler accepts typed and final voice transcripts. Clear checklist/navigation commands remain on the existing local recognizer and executor path. Other journey questions use the frontend `AIProvider` HTTP adapter, which sends only a bounded journey context and the latest message to `/api/chat`. The frontend owns fallback decisions and never sends a proposal directly to the store.

### Deterministic rules

Own the no-key critical path:

- Match the bank address/KYC intent.
- Match common contextual questions to curated answers.
- Match spoken progress to checklist steps.
- Produce confidence and confirmation requirements.

### AI API and provider

The Express API validates and bounds input, holds `GROQ_API_KEY` server-side, calls a replaceable provider adapter, and validates structured responses for task generation and chat. The Groq adapter uses the OpenAI-compatible Node SDK. Missing configuration, timeout, rate limit, malformed output, and provider failure return safe errors; the client retains the deterministic bank address guide as a fallback. Startup and the existing bank demo do not require a key.

### Journey store

Owns journey creation, updates, undo snapshots, history queries, and localStorage serialization. It is the only layer allowed to commit journey mutations.

## Voice and journey state boundary

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> listening: start capture
  listening --> processing: final transcript
  listening --> idle: cancel/stop without transcript
  processing --> clarification: missing context or ambiguous action
  processing --> responding: safe answer or confirmed creation
  processing --> error: failure
  responding --> idle: response complete
  responding --> listening: continue conversation
  clarification --> listening: ask user
  clarification --> responding: user confirms/answers
  error --> fallback: recoverable capability/provider failure
  error --> idle: retry/cancel
  fallback --> listening: fallback input submitted
```

Voice state describes capture and response. Journey state describes the product task and checklist. A proposed checklist update is a pending action until confirmed or confidence is high enough under the defined policy. No voice event may mutate journey state directly.

## Runtime and deployment

The frontend remains a static Vite build served by Nginx. Docker Compose runs that frontend and the small Node API as two containers; Nginx proxies `/api` to the API service. The API also runs separately in local development. For a Vercel frontend deployment, configure `VITE_API_BASE_URL` to a separately hosted Node API and set that API's exact `ALLOWED_ORIGINS`; a persistent Node API is not assumed to run inside the Vercel static frontend deployment. No backend host is selected in this prototype.

## Explicit non-decisions

- No database: localStorage is sufficient for the prototype.
- No production authentication: explicitly outside scope. A frontend-only demo login gate may be used for demonstrations, but it is not a security boundary and must not collect or persist credentials.
- No live bank/government integrations: explicitly outside scope.
- No multi-agent orchestration: unnecessary for one curated procedure.
- Groq is used behind the replaceable `AIProvider` boundary. No external voice vendor is selected; browser speech APIs remain the voice implementation.
