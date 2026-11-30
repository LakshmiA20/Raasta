# Implementation plan and phase gates

## Working method

Implement one phase at a time. Before each phase, state its scope and gate. After implementation, run automated checks and manual smoke checks, report files changed/issues/gate status, and wait for approval before continuing. A failed gate blocks the next phase.

## Phase 1 — Foundation and startup

### Scope

- React/TypeScript/Vite shell.
- Mobile-first dashboard and visual tokens.
- Primary microphone affordance and History entry point.
- Accessibility baseline and reduced-motion support.
- Docker Compose path that starts without a local `.env` or real keys.
- `.env.example`, README, and foundational documentation.

### Verification gate

- `npm run check` passes.
- `npm run build` passes.
- `docker compose config` passes without `.env`.
- `docker compose up --build` serves the dashboard.
- Dashboard is usable at a mobile viewport and desktop viewport.
- No Phase 2 voice or journey behavior is falsely presented as complete.

## Phase 2 — Genuine voice entry

### Scope

- Browser speech recognition adapter.
- Browser speech synthesis adapter.
- Explicit voice state machine.
- Permission, cancellation, stale-event, and error handling.
- Typed and demo transcript fallback.
- Address-update intent recognition and focused clarification.

### Verification gate

- In a supported browser, a user can speak the primary request and receive a response without typing.
- Speech synthesis responds where supported, with visible text always available.
- Unsupported/denied capability enters labelled fallback mode.
- Cancellation does not create or modify a journey.
- Existing dashboard and Compose checks still pass.

## Phase 3 — Journey workspace and roadmap

### Scope

- Create/reopen primary journey.
- Current-step workspace.
- Checklist and progress display.
- Roadmap overlay with completed/current/upcoming steps.
- Persistent “Ask Raasta anything” control.

### Verification gate

- Spoken intent creates or reopens the primary journey.
- Only the current step is prominent by default.
- Roadmap opens and closes without losing workspace state.
- The journey is usable through a meaningful next step.
- Voice and dashboard regression checks pass.

## Phase 4 — Contextual assistance

### Scope

- Context-aware question routing.
- Concise answer structure: what, why, next.
- Curated deterministic answers for the core demo.
- Uncertainty and illustrative-content labels.
- Continuous voice continuation after responses.

### Verification gate

- A follow-up question retains journey and current-step context.
- An out-of-roadmap question receives a patient safe response.
- No unsupported requirement is asserted as verified.
- External API absence does not break the flow.

## Phase 5 — Voice-driven progress updates

### Scope

- Map spoken updates to checklist steps.
- Confidence thresholds.
- Clarification/confirmation for ambiguity.
- Immediate undo.
- Next-step response.

### Verification gate

- A clear statement such as “I submitted my address proof” updates the correct item.
- An ambiguous statement asks for confirmation instead of mutating state.
- Undo restores the prior state.
- Stale or cancelled voice events cannot update the journey.

## Phase 6 — Persistence and history

### Scope

- Versioned localStorage store.
- History page.
- Reopen flow.
- Reload/navigation resilience.
- Language preference persistence.
- Per-journey bounded conversation restoration.

### Verification gate

- Progress survives reload.
- History shows task, status, and progress.
- Reopening restores current step and checklist state.
- Corrupt or unavailable storage fails gracefully.
- New journeys do not overwrite existing history; history sorts by last update.

## Approved Phase 6 extension — AI conversational intelligence

The persistence/history Phase 6 gate above has already passed. The user has separately approved this incremental AI integration under the same phase label; it extends the existing application and does not repeat or replace persistence work.

### Scope

- Minimal Express API and server-side Groq provider using the existing provider boundary.
- One shared typed/voice contextual conversation handler.
- Bounded, validated journey and conversation context with credential filtering/redaction.
- Structured assistant responses and step-validated action suggestions.
- Explicit user confirmation before an AI-suggested checklist or navigation action reaches the existing executor/store.
- Deterministic, clearly labelled no-key and provider-failure fallback.
- Compose frontend/API path and deployment/environment documentation.

### Verification gate

- TypeScript check, production build, API validation/provider tests, and Compose config pass.
- No-key API startup returns explicit fallback status and the frontend continues to work.
- AI outputs are schema-validated by the server and independently checked against the live journey by the client.
- AI proposals cannot mutate a journey before user confirmation; existing clear local actions and undo continue to use `ActionExecutor`.
- Typed and voice-originated follow-ups enter the same handler; browser voice is only reported tested if a real supported browser capture is exercised.
- API keys are absent from browser assets and git; provider failures never appear as AI-generated answers.

## Phase 7 — Submission hardening

### Scope

- Accessibility and responsive polish.
- Reduced-motion verification.
- Clean Docker verification from a fresh environment.
- README/demo/fallback documentation.
- Three-minute demo recording and pitch-deck support.
- Submission checklist review.

### Verification gate

- Full automated and manual smoke suite passes.
- `docker compose up` works without real keys.
- The three-minute demo shows task completion, not only conversation.
- Repository and README are evaluator-ready.

## Phase 8 — End-to-end reliability and product validation readiness

This user-approved phase audits and hardens the existing primary journey. It does not add journeys or production infrastructure.

### Scope

- Build a scenario matrix from actual app behavior and distinguish automated, browser, and unrun checks.
- Fix P0/P1 reliability, privacy, action-safety, and accessibility findings; fix suitable P2 defects without broad redesign.
- Add focused tests using the current Node test setup.
- Record a 3–5 person user-testing protocol and evidence-based known-issues list.

### Verification gate

- TypeScript check, production build, automated tests, Compose configuration, and diff checks pass.
- API startup without a key and meaningful no-key fallback are verified.
- Privacy, journey switching, stale actions, persistence recovery, and core voice adapter behavior have focused automated coverage.
- Browser voice, Docker runtime, live AI, responsive viewports, and participant testing are reported separately; unverified checks remain named readiness blockers.
- Do not claim production readiness based only on automated checks.

### Phase 8.1 — Natural-language journey discovery correction

**Root cause:** initial no-journey input used a narrow deterministic keyword conjunction; contextual AI was only invoked once a journey existed. Natural paraphrases often fell into the same generic clarification.

**Scope:** semantic local cues; optional server-side structured initial-intent classification using the existing provider; strict supported-ID and confidence validation; labelled local/AI/fallback outcomes; no-key safety; shared voice/typed orchestration; automated positive, ambiguous, unsupported, malformed, and provider-failure coverage.

**Gate:** all targeted intent examples must classify safely; unsupported and ambiguous inputs never create a journey; invalid/low-confidence AI output is rejected; no-key typed/voice-shared path remains usable; existing tests/build and Compose configuration pass. Live AI and browser voice results are reported separately.

## Approved incremental dynamic-task expansion

The user-approved expansion preserves the existing demo login, Groq provider, voice adapter, bank address workspace, chatbot, and local fallback. Complete one phase and its verification gate before starting the next.

### Phase 2 — Dynamic task entry and generation (current)

- Keep the demo login and present the task-entry landing page after login.
- Accept voice and typed task requests through the same flow.
- Add a strict Groq task-generation endpoint returning a dynamic title, description, category, original request, and checkpoint draft, or a clarification question.
- Show a task-plan preview; do not persist a generated plan or imply it is a complete workspace.
- Preserve the local bank address journey when task generation is unavailable and the request clearly matches it.

**Gate:** focused API/provider and client-validation tests, full existing tests, TypeScript check, production build, Compose configuration, and browser smoke checks for generated preview, clarification/error, and the legacy bank fallback.

### Later phases

4. Pass current-task and checkpoint context to the existing chatbot while retaining its safe action/confirmation path.
5. Add separate task history and task-specific navigation.
6. Prepare the PostgreSQL schema and server persistence integration without assuming credentials. Enforce per-user data access only after proper backend authentication is introduced; the current demo login is not sufficient.
7. Run complete regression and end-to-end verification.

### Phase 3A — Reusable dynamic task workspace

- Open a valid generated task directly in a reusable workspace without an extra confirmation or preview screen.
- Keep generated task and checkpoint state in memory, separate from the legacy bank `Journey` model and persistence.
- Assign stable unique IDs to checkpoints, support completing and reopening each independently, and show calculated progress.
- Let the user return to the landing page to describe another task.
- Preserve the bank-address journey, including its chatbot, persistence, and checkpoint actions.

**Verification gate:** task generation opens the workspace directly; checkpoint completion and reopening work; progress reflects completed checkpoints; generated tasks remain isolated from one another; the legacy bank-address flow remains unchanged; `npm test`, `npm run check`, and `npm run build` pass.

### Phase 4B1 — Task conversation and context foundation

- Define task-specific conversation message, history, state, and task context types without reusing legacy journey conversation state.
- Add an in-memory conversation store scoped by generated task ID.
- Add a separate task context builder that includes the original request and checkpoint completion state, filters cross-task messages, and applies existing sensitive-content filtering and redaction.
- Keep the legacy journey context builder and bank chatbot path unchanged; do not add UI, persistence, or API contract changes in this phase.

**Verification gate:** focused tests cover per-task append/read/clear isolation, task context fields and completion state, bounded recent messages, cross-task exclusion, and sensitive-content filtering; full tests, TypeScript check, and production build pass.

Live institutional integrations, universal process coverage, guaranteed outcomes, and production infrastructure remain out of scope. The income-certificate journey remains deferred until the primary product flow is complete and verified.
