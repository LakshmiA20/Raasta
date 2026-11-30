# Known issues and validation gaps

This is the Phase 8 audit record. Findings distinguish code defects from checks that remain unverified. No real-user feedback is claimed.

## P0 — critical

No P0 issue was found in the inspected code or executed tests. This is not a security certification or a production-readiness claim.

## Phase 8.1 discovery finding

The prior initial-entry path used a strict local keyword conjunction and had no AI intent call until after a journey was active. Natural formulations without each expected keyword therefore fell into a generic clarification. Initial discovery now combines broad local semantic cues with an optional structured AI classification for ambiguous requests. Only the stable `bank-address-update` ID can start the primary journey, and ambiguous/low-confidence results cannot create one. Local/no-key operation remains available. Live model accuracy remains unverified without credentials and must be checked in a supported browser before treating provider classification quality as established.

## P1 — resolve or verify before public deployment

- **Docker runtime not verified:** `docker compose config -q` passes, but `docker compose up --build -d` could not connect to the Docker Desktop Linux engine because it was not running. The frontend/API container launch path remains unverified in this environment.
- **Real browser voice not tested:** speech recognition, microphone permission flows, response synthesis, interruption, and device/browser behavior need a supported-browser smoke test. The audit did not request microphone access.
- **Groq reliability is not established:** a non-sensitive task plan and task-aware response were smoke-tested successfully against the configured provider. This does not establish model accuracy, quota, latency, or sustained availability.
- **Default development proxy not verified in this environment:** port 3000 was occupied by a pre-existing API instance whose task-generation route returned 404. The current source was verified on isolated ports using an explicit API base URL; no existing process was changed.
- **No participant sessions yet:** complete 3–5 informal tests using `USER_TESTING_PLAN.md` before claiming usability validation.

## P2 — known prototype limitations

- **In-memory rate limiting:** API requests are limited to 60/minute per observed client address, but counters reset at restart and are not shared between replicas. Behind the bundled Nginx, users may share an address. Use a hosting-level limit or trusted proxy configuration before a public, cost-bearing AI deployment.
- **Browser storage privacy/retention:** localStorage is not encrypted and is accessible to scripts running on the same origin. Journey history has no in-app delete control or expiry. Do not store confidential records or identity documents.
- **Sensitive-content detection is phrase-based:** known credential and identity-number terms are filtered and long numeric strings redacted, but no text classifier can identify every sensitive value. Users should not enter personal or banking data.
- **Voice API variability:** browser speech recognition availability, language support, permission prompts, and network dependence vary by browser/device. Typed interaction and displayed responses are the fallback.
- **AI knowledge and consistency:** AI guidance depends on the supplied illustrative journey and provider output. It is not a source of official bank policy; confirm institution-specific requirements with the bank.
- **Browser and accessibility coverage is partial:** the Playwright suite now exercises login, generated-task workspace/chat flows, checkpoint progress, task isolation, generation failures, and the bank chatbot/fallback using stubbed API responses. It does not verify live Groq behavior, real microphone hardware or speech APIs, comprehensive responsive layouts, keyboard-only flows, or screen-reader behavior.
- **History deletion is not implemented:** users can open and continue saved journeys, but cannot delete one inside the app. This was outside the approved persistence/history feature set and remains a retention UX gap.
- **Git history unavailable for secret audit:** project files are untracked in the current workspace, so this audit could scan the current build/configuration but could not inspect prior commits. No key-shaped value was found in the production bundle.

## P3 — polish

- Run a broader contrast and touch-target audit with real device viewports and assistive technology; source inspection alone cannot establish conformance.

## Recommended next steps

1. Start Docker Desktop and verify a fresh Compose build and no-key UI/API request.
2. In Chrome or another browser that exposes Web Speech APIs, verify microphone permission, continuous follow-up, synthesis, cancel, and unsupported-language fallback.
3. If enabling Groq, use a server-only key and run a non-sensitive smoke conversation and task-generation request; confirm provider response, timeout, and rate-limit behavior.
4. Run 3–5 participant sessions and record anonymized findings using `USER_TESTING_PLAN.md`.
5. Address any P0/P1 findings before public deployment; do not describe the prototype as production-ready solely on the basis of automated checks.
