# Testing and QA

Each phase must end with a concise completion report covering files changed, verification performed, issues found, and gate status.

## Core checks

- TypeScript check and production build
- Responsive mobile and desktop smoke test
- Keyboard focus and reduced-motion review
- Browser speech support and fallback behavior
- Voice-state transition safety
- Journey-state mutation confirmation/undo
- localStorage persistence and reload behavior
- Docker Compose startup without external keys

## Browser end-to-end checks

Run `npm run test:e2e` for the Playwright Chromium suite. Install the browser once with `npx playwright install chromium`. Tests start an isolated Vite server and stub task-generation and chat APIs; they do not call Groq or require microphone access.

The current browser suite verifies demo login, task generation into the dynamic workspace, checkpoint progress and reversible completion, task-aware request context and isolation, task-generation error handling, and the bank address chatbot/fallback path. A delayed-response regression also verifies that completing or reopening a checkpoint prevents an outdated task-chat answer from appearing. These stubs verify frontend behavior and request shape, not live provider quality.

The Phase 8 audit matrix, user-testing protocol, and current limitations are maintained in `TESTING_MATRIX.md`, `USER_TESTING_PLAN.md`, and `KNOWN_ISSUES.md`. Record actual voice/browser and Docker runs separately from unit tests; do not infer them from build success.

No phase may begin until the previous gate passes or an explicit blocker is reported.
