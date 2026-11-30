# AI API specification

## Runtime and boundary

The optional Express API runs on Node 22. `POST /api/chat` is used only for contextual questions and explanations that were not handled by the existing clear action recognizer. Typed and voice input use the same frontend provider adapter. The API key remains on the server. Without a key, the endpoint returns `503 AI_NOT_CONFIGURED`; the frontend uses and labels the deterministic demo response.

`GET /api/health` reports service health and whether a provider is configured. It reveals no secrets.

The chat route applies a bounded in-memory fixed-window limit of 60 requests per minute per observed client address and returns `429 AI_RATE_LIMITED` with `Retry-After` when exceeded. This protects the small prototype from accidental request bursts; the limit resets on restart and is not shared across API replicas. Behind the bundled Nginx proxy, requests may share the proxy's observed address, so this is not a production billing-abuse control.

## Goal understanding

`POST /api/goal` accepts `{ message, language, context? }`. Messages are limited to 1–1600 characters, language is `en-IN` or `hi-IN`, credential/identity phrases are rejected, and optional active journey context is validated using the chat contract. The same API rate limit applies.

The Groq provider returns a discriminated response with one of `answer`, `journey`, `clarification`, or `unsupported`. Informational answers carry only response text, an unverified grounding status, and optional context; they do not require journey fields. Journey drafts carry goal, title, description, category slug, optional jurisdiction, confidence, grounding status, warnings, and 2–8 bounded steps. Clarification and unsupported results carry only their relevant response fields. The provider uses a root object with a nested `result` union keyed by `responseType` because Groq strict Structured Outputs requires an object at the schema root and disjoint `anyOf` branches. The API adapter flattens that envelope, then server and browser validate the same discriminated public contract. No model-provided IDs or source links are accepted. Generated journeys are marked `ai-illustrative`, receive app-owned IDs, and include an official-verification warning. Informational or uncertain results cannot create a journey.

## Chat request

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

- `GROQ_API_KEY`: server-only secret; never use a `VITE_` prefix.
- `GROQ_MODEL`: server-side model setting, default `openai/gpt-oss-20b`.
- `GROQ_TIMEOUT_MS`: bounded server request timeout.
- `GROQ_GOAL_MAX_COMPLETION_TOKENS`: server-only output budget for goal understanding; defaults to 5000 and is bounded to 1024–6000. A detected truncation, provider structured-generation error, or rejected goal contract may receive one retry with up to 1000 additional tokens, never above 6000.
- `ALLOWED_ORIGINS`: comma-separated exact origins; no wildcard. Defaults permit the local Vite and Compose origins.
- `VITE_API_BASE_URL`: public frontend base URL only, empty for same-origin `/api`.

The provider uses the OpenAI-compatible Node SDK client configured for Groq's Chat Completions API. It sets `max_completion_tokens` and strict JSON Schema output for `openai/gpt-oss-20b`; verify the current [Groq model list](https://console.groq.com/docs/models), [Chat Completions API reference](https://console.groq.com/docs/api-reference), and [Structured Outputs support](https://console.groq.com/docs/structured-outputs) when changing the model. Goal responses use discriminated schemas for informational answers, procedural journeys, clarifications and unsupported requests. Truncated or rejected output is never returned or used to create a journey; at most one bounded retry is allowed. No key is needed for local startup or the deterministic primary journey.
