# AI API specification

## Runtime and boundary

The optional Express API runs on Node 22. `POST /api/chat` is used only for contextual questions and explanations that were not handled by the existing clear action recognizer. Typed and voice input use the same frontend provider adapter. The API key remains on the server. Without a key, the endpoint returns `503 AI_NOT_CONFIGURED`; the frontend uses and labels the deterministic demo response.

`GET /api/health` reports service health and whether a provider is configured. It reveals no secrets.

The chat route applies a bounded in-memory fixed-window limit of 60 requests per minute per observed client address and returns `429 AI_RATE_LIMITED` with `Retry-After` when exceeded. This protects the small prototype from accidental request bursts; the limit resets on restart and is not shared across API replicas. Behind the bundled Nginx proxy, requests may share the proxy's observed address, so this is not a production billing-abuse control.

## Request

`POST /api/chat` accepts JSON:

```ts
type JourneyStepContext = {
  id: string,
  title: string,
  description: string,
  status: 'upcoming' | 'current' | 'complete',
  instructions: string[],
  preparation?: string[],
  evidence?: string
}

{
  message: string, // 1–1600 characters
  context: {
    journey: {
      id: string,
      title: string,
      description: string,
      status: 'active' | 'complete',
      currentStepId: string,
      currentStep: JourneyStepContext,
      steps: JourneyStepContext[] // 1–12, unique stable IDs
    },
    recentMessages: { role: 'user' | 'raasta'; text: string }[], // <= 12 turns
    language: string,
    interactionMode: 'voice' | 'typed'
  }
}
```

Each step context contains its ID, title, description, status, instructions, and available preparation/evidence notes. The whole request is limited to 24 KiB. Messages containing credential-field terms are blocked from provider transmission; long numeric strings are redacted. The backend revalidates all fields.

## Response

Successful responses are `{ mode: 'ai', response: AIResponse }`:

```ts
type AIResponse = {
  message: string
  intent: 'question' | 'explanation' | 'clarification' | 'action_suggestion' | 'general'
  actionSuggestion: null | {
    type: 'complete_step' | 'reopen_step' | 'navigate_next' | 'navigate_previous' | 'navigate_to_step'
    stepId: string | null
  }
}
```

The backend validates shape, known intent/action values, and step references against the request journey. Invalid suggestions are dropped while a valid assistant message is retained. The frontend repeats validation against its live journey. It asks the user to confirm before invoking `ActionExecutor`; the model cannot write the store or persistence.

Errors return a safe `{ code, error }` body, including `400 INVALID_REQUEST`, `413 REQUEST_TOO_LARGE`, `422 AI_SENSITIVE_INPUT`, `429 AI_RATE_LIMITED`, `502 AI_PROVIDER_ERROR` / `AI_INVALID_RESPONSE`, `503 AI_NOT_CONFIGURED`, and `504 AI_TIMEOUT`. Provider details, raw conversation content and stack traces are not logged or sent to the browser.

## Provider configuration and CORS

- `OPENAI_API_KEY`: server-only secret; never use a `VITE_` prefix.
- `OPENAI_MODEL`: server-side model setting, default `gpt-4o-mini`.
- `OPENAI_TIMEOUT_MS`: bounded server request timeout.
- `ALLOWED_ORIGINS`: comma-separated exact origins; no wildcard. Defaults permit the local Vite and Compose origins.
- `VITE_API_BASE_URL`: public frontend base URL only, empty for same-origin `/api`.

The provider uses [OpenAI's official Node SDK](https://github.com/openai/openai-node) with the [Responses API and structured JSON Schema output](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses), and sets `store: false`. No key is needed for local startup or fallback behavior.
