# AI API specification

## Runtime and boundary

The optional Express API runs on Node 22. `POST /api/chat` is used only for contextual questions and explanations that were not handled by the existing clear action recognizer. Typed and voice input use the same frontend provider adapter. The API key remains on the server. Without a key, the endpoint returns `503 AI_NOT_CONFIGURED`; the frontend uses and labels the deterministic demo response.

`GET /api/health` reports service health and whether a provider is configured. It reveals no secrets.

`POST /api/tasks/generate` accepts `{ message, language }` for a new task request. The server validates and bounds the request, rejects credential/identity-number content, asks the configured Groq provider for a strict structured result, and validates it before returning. A successful response is `{ mode: 'ai', task }`; `task` includes `status` (`ready` or `clarification`), `task_title`, `task_description`, `task_category` (`banking`, `government_id`, `application`, `licensing`, or `other`), `original_user_request`, `checkpoints` (3–8 title/description pairs for a ready plan), and `clarification_question`. The server preserves the exact submitted text as `original_user_request`; clarification results have no task plan. Generated checkpoint guidance is illustrative, not verified official procedure. This endpoint does not persist tasks.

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
    type: 'journey',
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

For dynamic task conversations, `/api/chat` accepts the same message envelope with an explicitly task-discriminated context:

```ts
type TaskCheckpointContext = { id: string, title: string, description: string, completed: boolean }

{
  message: string,
  context: {
    type: 'task',
    taskId: string,
    title: string,
    description: string,
    category: 'banking' | 'government_id' | 'application' | 'licensing' | 'other',
    originalUserRequest: string,
    checkpoints: TaskCheckpointContext[], // 1–12, unique IDs
    progress: { completed: number, total: number, percentage: number },
    nextPendingCheckpoint: TaskCheckpointContext | null,
    referencedCheckpoint: TaskCheckpointContext | null,
    recentMessages: { taskId: string, role: 'user' | 'assistant', text: string }[], // <= 12, same task only
    language: 'en-IN' | 'hi-IN',
    interactionMode: 'voice' | 'typed'
  }
}
```

The backend validates the task shape, bounded strings, checkpoint IDs/statuses, language, and task-scoped conversation history before provider use. It recomputes progress, the first pending checkpoint, and a first/second/last checkpoint reference from the submitted latest checkpoint snapshot and message; client-supplied derived fields are not authoritative. Disclosed credential or identity values in the latest message or task definition are rejected; matching prior messages are excluded. General questions about Aadhaar, PAN, OTPs, PINs, passwords, or credentials are allowed when they do not disclose a value. Long numeric strings are redacted from the latest message, task metadata, checkpoints, and retained history before provider use. The task prompt receives the current original request, task metadata, every checkpoint’s completed/pending state, derived progress/next-step/reference information, and recent conversation. When asked what to do next, it guides from the first pending checkpoint or acknowledges completion if none remains. Completion claims in conversation are acknowledged but never change checkpoint state. Task responses use the shared `AIResponse` shape, but `actionSuggestion` must be `null`; task chat cannot mutate checkpoints. Responses containing credential or identity values, or long numeric strings, are rejected rather than rewritten before returning to the frontend. The task conversation remains in-memory and is never added to legacy journey history or persistence. For compatibility, the previous untagged journey request is still accepted and interpreted as `type: 'journey'`.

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

The backend validates shape, known intent/action values, and step references against a journey request. Invalid journey suggestions are dropped while a valid assistant message is retained. The frontend repeats validation against its live journey and asks the user to confirm before invoking `ActionExecutor`; the model cannot write the store or persistence. Task chat does not allow action suggestions.

Errors return a safe `{ code, error }` body, including `400 INVALID_REQUEST`, `413 REQUEST_TOO_LARGE`, `422 AI_SENSITIVE_INPUT`, `429 AI_RATE_LIMITED`, `502 AI_PROVIDER_ERROR` / `AI_INVALID_RESPONSE`, `503 AI_NOT_CONFIGURED`, and `504 AI_TIMEOUT`. Provider details, raw conversation content and stack traces are not logged or sent to the browser.

## Provider configuration and CORS

- `GROQ_API_KEY`: server-only secret; never use a `VITE_` prefix.
- `GROQ_MODEL`: server-side model setting, default `openai/gpt-oss-20b`.
- `GROQ_TIMEOUT_MS`: bounded server request timeout.
- `ALLOWED_ORIGINS`: comma-separated exact origins; no wildcard. Defaults permit the local Vite and Compose origins.
- `VITE_API_BASE_URL`: public frontend base URL only, empty for same-origin `/api`.

The provider uses the [OpenAI Node SDK](https://github.com/openai/openai-node) with Groq's OpenAI-compatible API and strict JSON Schema output. The browser never receives the Groq key. No key is needed for local startup or the existing bank address fallback.
