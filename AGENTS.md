# Raasta Codex instructions

These instructions apply to all work in this repository.

## Read before changing anything

Before modifying code or documentation, read the relevant project documents in this order:

1. `docs/00_PROJECT_OVERVIEW.md`
2. `docs/01_PRD.md` — product source of truth
3. `docs/02_HACKATHON_BRIEF.md` — competition and submission constraints
4. The relevant technical specification, especially `03_SYSTEM_ARCHITECTURE.md`, `04_UI_UX_SPECIFICATION.md`, `05_VOICE_AI_SPECIFICATION.md`, and `06_DATA_MODEL_AND_PERSISTENCE.md`
5. `docs/08_IMPLEMENTATION_PLAN.md` for the current phase and gate

If a technical document conflicts with the PRD, preserve the PRD behavior and update the technical document. If the brief conflicts with the PRD, treat the PRD as the product authority and the brief as the submission constraint reference.

## Product priorities

- The primary journey is bank address/KYC update guidance.
- Voice is the genuine primary interaction where browser speech APIs are available.
- The interaction loop is continuous: Speak → Understand → Act → Respond → Continue.
- Typed input and simulated transcripts are explicit fallback modes, not the default replacement for working voice.
- The income-certificate journey must not be started until the primary journey is complete, tested, and polished.

## Architecture rules

- Keep the architecture lean: React + TypeScript + Vite, browser voice adapters, deterministic domain logic, and localStorage persistence.
- Do not add a backend, database, authentication, agent framework, UI framework, or service unless a concrete prototype requirement justifies it.
- Any external AI provider must be optional and hidden behind a replaceable adapter.
- The deterministic API-key-free path must complete a meaningful demo flow.
- Keep voice state separate from journey state. An unconfirmed utterance must never mutate a checklist or journey.
- Preserve mobile-first progressive disclosure and accessible interaction states.

## Safety and scope

- Never request or store OTPs, PINs, passwords, full account credentials, or unnecessary identifiers.
- Do not claim eligibility, approval, processing time, or official outcomes.
- Label illustrative guidance and explain location/institution uncertainty.
- Do not add live banking, government, or submission-portal integrations.

## Working method

- Work incrementally and only within the approved phase.
- Before starting a phase, state the phase tasks and its verification gate.
- Avoid unrelated refactoring, speculative abstractions, and broad dependency changes.
- Preserve existing user changes; inspect the working tree before editing.
- Use the smallest change that satisfies the requirement.
- Test the changed behavior and run relevant regression checks before advancing.
- After each phase, report files changed, verification performed, issues found, and whether the gate passed.
- Do not begin the next phase automatically after reporting a gate.
