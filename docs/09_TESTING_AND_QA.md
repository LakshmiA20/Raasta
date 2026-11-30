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

The Phase 8 audit matrix, user-testing protocol, and current limitations are maintained in `TESTING_MATRIX.md`, `USER_TESTING_PLAN.md`, and `KNOWN_ISSUES.md`. Record actual voice/browser and Docker runs separately from unit tests; do not infer them from build success.

No phase may begin until the previous gate passes or an explicit blocker is reported.
