# Known issues and validation gaps

This is the Phase 8 audit record. Findings distinguish code defects from checks that remain unverified. No real-user feedback is claimed.

## P0 — critical

No P0 issue was found in the inspected code or executed tests. This is not a security certification or a production-readiness claim.

## Phase 8.1 discovery finding

The prior initial-entry path used a strict local keyword conjunction and had no AI intent call until after a journey was active. Natural formulations without each expected keyword therefore fell into a generic clarification. Initial discovery now combines broad local semantic cues with an optional structured AI classification for ambiguous requests. Only the stable `bank-address-update` ID can start the primary journey, and ambiguous/low-confidence results cannot create one. Local/no-key operation remains available. Live model accuracy remains unverified without credentials and must be checked in a supported browser before treating provider classification quality as established.

## Phase 8.2 goal/journey limitations

Goal understanding remains behind the existing provider/store boundaries. Generated procedures remain illustrative because there is no retrieval or official-source verification; source URLs are not generated or presented as verified. Jurisdiction-specific processes must be checked with the official authority. With no provider, only the curated bank address journey is available as procedural guidance.

## Phase 8.2A Groq reliability verification

The ignored local `.env` contains a configured Groq key; its value was never printed or logged. The live `openai/gpt-oss-20b` Chat Completions integration was exercised through the actual Vite `/api` proxy: health, informational response, a four-step illustrative bank-address draft, and a contextual follow-up all returned valid HTTP 200 responses. The existing app path still resolves a clear bank-address request locally without calling AI. Invalid API input returned 400. A simulated provider failure returned a controlled safe error; automated tests confirm the deterministic fallback remains available. These were API-level checks, not a manual browser rendering or microphone session.

The initial direct local HTTP probes failed because the default command sandbox could not connect to loopback listeners. Running the HTTP integration in an approved elevated test process succeeded, and a Vite proxy smoke test confirmed the configured target `http://127.0.0.1:3000`. No port, bind-address, or Vite proxy defect was reproduced.

## P1 — resolve or verify before public deployment

- **Docker runtime not verified:** `docker compose config -q` passes, but `docker compose up --build -d` could not connect to the Docker Desktop Linux engine because it was not running. The frontend/API container launch path remains unverified in this environment.
- **Real browser voice not tested:** speech recognition, microphone permission flows, response synthesis, interruption, and device/browser behavior need a supported-browser smoke test. The audit did not request microphone access.
- **Live AI breadth remains limited:** the configured model, informational schema, bank-address procedural schema, contextual chat schema, and Vite proxy passed live smoke requests. This does not establish general accuracy, quota, sustained latency, or correctness for every prompt.
- **Browser rendering not manually checked:** live API responses passed through Vite, but no manual browser session verified the rendered conversation, responsive layout, or speech behavior in this phase.
- **No participant sessions yet:** complete 3–5 informal tests using `USER_TESTING_PLAN.md` before claiming usability validation.

## P2 — known prototype limitations

- **In-memory rate limiting:** API requests are limited to 60/minute per observed client address, but counters reset at restart and are not shared between replicas. Behind the bundled Nginx, users may share an address. Use a hosting-level limit or trusted proxy configuration before a public, cost-bearing AI deployment.
- **Browser storage privacy/retention:** localStorage is not encrypted and is accessible to scripts running on the same origin. Journey history has no in-app delete control or expiry. Do not store confidential records or identity documents.
- **Sensitive-content detection is phrase-based:** known credential and identity-number terms are filtered and long numeric strings redacted, but no text classifier can identify every sensitive value. Users should not enter personal or banking data.
- **Voice API variability:** browser speech recognition availability, language support, permission prompts, and network dependence vary by browser/device. Typed interaction and displayed responses are the fallback.
- **AI knowledge and consistency:** AI guidance depends on the supplied illustrative journey and provider output. It is not a source of official bank policy; confirm institution-specific requirements with the bank.
- **Limited automated UI coverage:** current tests exercise domain, provider-contract, and persistence boundaries. They do not mount React components or automate full browser journeys, responsive viewports, keyboard focus, or screen-reader behavior.
- **History deletion is not implemented:** users can open and continue saved journeys, but cannot delete one inside the app. This was outside the approved persistence/history feature set and remains a retention UX gap.
- **Git history unavailable for secret audit:** project files are untracked in the current workspace, so this audit could scan the current build/configuration but could not inspect prior commits. No key-shaped value was found in the production bundle.

## P3 — polish

- Run a broader contrast and touch-target audit with real device viewports and assistive technology; source inspection alone cannot establish conformance.

## Recommended next steps

1. Start Docker Desktop and verify a fresh Compose build and no-key UI/API request.
2. In Chrome or another browser that exposes Web Speech APIs, verify microphone permission, continuous follow-up, synthesis, cancel, and unsupported-language fallback.
3. If enabling Groq, use a server-only key and run a non-sensitive smoke conversation and generated-journey request; confirm provider response, timeout, rate-limit and schema behavior.
4. Run 3–5 participant sessions and record anonymized findings using `USER_TESTING_PLAN.md`.
5. Address any P0/P1 findings before public deployment; do not describe the prototype as production-ready solely on the basis of automated checks.
