# Voice and AI specification

## Product requirement

Voice is the primary interaction method. When browser speech recognition and synthesis are available and permission is granted, the user should be able to complete the core interaction without typing. Typed input and simulated transcripts are fallback modes.

## Continuous interaction loop

```mermaid
sequenceDiagram
  participant U as User
  participant V as Voice adapter
  participant O as Interaction orchestrator
  participant J as Journey store

  U->>V: Speak
  V->>O: Final transcript + context
  O->>O: Understand intent/question/update
  O->>J: Commit only safe or confirmed action
  O->>V: Response text + optional speech
  V->>U: Respond
  U->>V: Continue with follow-up
```

## Voice states

Voice state is transient interaction state, not persisted journey state.

- `idle`: no capture or playback active.
- `listening`: recognition session is active; interim text may be shown.
- `processing`: final transcript is being interpreted.
- `responding`: response text is visible and synthesis may be playing.
- `clarification`: the system needs one focused answer before acting.
- `error`: the current voice operation failed.
- `fallback`: browser capability, permission, or provider is unavailable.

Every state must have a visible representation, an accessible status announcement, and a safe exit. The UI must prevent two simultaneous capture sessions and must ignore stale callbacks from a cancelled session.

## Journey state boundary

The orchestrator returns typed outcomes, for example:

```ts
type InteractionResult =
  | { kind: 'answer'; text: string; speak: boolean }
  | { kind: 'clarification'; question: string; reason: string }
  | { kind: 'journey-created'; journeyId: string; response: string }
  | { kind: 'proposed-update'; stepId: string; confidence: number; response: string }
  | { kind: 'safe-error'; message: string }
```

Only the journey store commits `journey-created` or an accepted `proposed-update`. Low-confidence or consequential changes require confirmation. Undo is available immediately after a committed checklist update.

## Understanding strategy

The deterministic path remains the no-key and failure fallback for the core demo. It uses local rules and curated content:

The current initial flow first applies local cues for the curated bank address journey. Other non-sensitive requests may use `POST /api/goal`, which distinguishes an informational response, a new procedure, clarification, or unsupported request. The earlier `/api/intent` single-journey contract remains available for compatibility and focused Phase 8.1 tests; the application entry uses the broader goal contract. Voice and typed entry share `processTranscript` and the same goal service.

Universal goal understanding uses `POST /api/goal` through the same provider boundary. It distinguishes an informational answer, a procedural journey, a clarification, and an unsupported request. A procedural response contains bounded step drafts; the browser independently validates it, applies a confidence threshold, creates app-owned journey and step IDs, and asks `JourneyStore` to activate/persist the resulting journey. AI output cannot set checklist state or execute an action. When a user clearly changes goals during a journey, the goal analyzer receives the current journey and recent conversation; a generated replacement is added to history and activated without overwriting the prior journey. Existing action recognition still runs before this route.

The only no-key procedural guide is the curated bank-address-update journey. If AI is unavailable for other goals, Raasta says this explicitly and does not claim to understand or generate an unverified journey. AI-generated journeys are always labelled illustrative and include a reminder to confirm current details with the official authority. No web retrieval or source verification is performed in this prototype; the model does not supply source URLs as verified references.

- Address/KYC intent phrases such as “update my address in my bank account”.
- Questions about address proof, form fields, submission, and next steps.
- Progress phrases such as “I submitted my address proof”.

The local action recognizer and executor continue to handle clear journey commands first. Other questions use the optional server-backed AI provider when available. The AI receives the active journey, current step, all bounded step summaries and up to 12 recent non-credential conversation messages. Both voice and typed inputs pass through the same conversation handler. Provider absence/failure uses the deterministic response engine and visibly labels that answer as illustrative demo guidance; it is never described as AI-generated.

AI responses use a validated structure containing a concise message, intent, and optional step-referenced action suggestion. The backend and frontend independently validate it. Suggestions cannot mutate state by themselves: the UI asks the user to confirm, then invokes the existing `ActionExecutor`. Invalid or stale suggestions are ignored. Direct, clearly recognized actions retain their existing deterministic behavior.

## Speech recognition and synthesis

The adapter should:

- Detect browser support before presenting voice as available.
- Request microphone permission only after a user action.
- Provide start, stop, cancel, interim transcript, final transcript, and error events.
- Avoid starting synthesis while recognition is still capturing unless explicitly designed for that browser.
- Allow the user to continue after a response rather than ending the journey.
- Expose browser/provider errors as recoverable UI states.

## Fallback behavior

Fallback is explicit and meaningful:

- Typed text input for the same orchestrator path.
- Demo transcript examples for a deterministic presentation.
- Text responses when speech synthesis is unavailable.
- Clear indication that the app is in fallback/demo mode.

Fallback must not make the primary voice path fake when voice support exists.

## Safety

Never collect OTPs, PINs, passwords, full account credentials, Aadhaar, PAN, passport numbers, or unnecessary personal identifiers. Do not guarantee eligibility, approval, processing time, or official outcome. Label illustrative guidance and recommend confirming institution- or location-specific requirements when uncertain.

When configured, a user's non-sensitive journey question is sent to the server-side AI provider. Credential and named identity-number messages are handled locally by the deterministic safety response and are not sent to that provider. Long numeric strings are redacted. The API request sets `store: false`; conversation history remains bounded in browser storage according to the persistence specification, with sensitive-content filtering. Browser `localStorage` is not encrypted.
