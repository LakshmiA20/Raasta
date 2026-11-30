# Raasta project overview

## Purpose

Raasta is a voice-first procedural navigator for people in India who need help understanding real-world procedures. Users can describe a supported task in their own words; Raasta can generate an illustrative task plan, while the existing bank address journey remains the curated, deterministic fallback.

## Scope for this prototype

The prototype includes a complete, curated bank address journey and a transient dynamic-task workspace:

> “I need to update my address in my bank account.”

The user can start by speaking, receive a bank address/KYC guidance journey, ask a follow-up question, update progress by voice, and return to the saved journey. A valid Groq-generated plan opens directly in a separate in-memory task workspace with independent, reversible checkpoint completion. Generated tasks are illustrative and are not persisted or connected to legacy journey history.

## Source authority

| Source | Authority | Use |
| --- | --- | --- |
| `docs/01_PRD.md` | Product authority | UX, functional requirements, safety, acceptance criteria, scope |
| `docs/02_HACKATHON_BRIEF.md` | Competition reference | Voice-first submission constraints, Docker/no-key expectations, demo and pitch deliverables |
| `docs/03`–`docs/08` | Implementation specifications | Approved technical decisions and execution gates |

The brief is screenshot-derived and should be checked against the live competition portal before submission. It must not be used to invent scoring criteria or unrecorded rules.

## Confirmed product requirements

- Spoken intent is the primary way to begin a procedure.
- Users can describe a supported procedure in natural language and receive an AI-generated title, description, category, and suggested checkpoints.
- Ambiguous requests need clarification; generated guidance must not be presented as verified institution-specific requirements.
- Users can ask contextual questions without losing their journey.
- Spoken progress updates can modify checklist state with confirmation or undo safeguards.
- The workspace shows one current step, checklist progress, and a roadmap overlay.
- History and reopening restore saved state.
- The app is usable without real API keys.
- The prototype avoids sensitive credentials and live institutional integrations.

## Approved implementation decisions

- React + TypeScript + Vite for the frontend.
- Browser speech recognition and speech synthesis through replaceable adapters.
- Deterministic local rules and curated procedure content for the critical demo path.
- localStorage for prototype persistence.
- Docker Compose from the beginning, with a frontend-first container path.
- The current login remains a frontend-only demo gate and is not a security boundary. Production authentication and PostgreSQL task persistence are planned separately; no database or authentication service is introduced by the current task-generation phase.

## Repository map

```text
Raasta/
├── AGENTS.md
├── README.md
├── .env.example
├── docker-compose.yml
├── docs/
│   ├── 00_PROJECT_OVERVIEW.md
│   ├── 01_PRD.md
│   ├── 02_HACKATHON_BRIEF.md
│   ├── 03_SYSTEM_ARCHITECTURE.md
│   ├── 04_UI_UX_SPECIFICATION.md
│   ├── 05_VOICE_AI_SPECIFICATION.md
│   ├── 06_DATA_MODEL_AND_PERSISTENCE.md
│   ├── 07_API_SPECIFICATION.md
│   ├── 08_IMPLEMENTATION_PLAN.md
│   ├── 09_TESTING_AND_QA.md
│   ├── 10_DEPLOYMENT_GUIDE.md
│   └── 11_DEMO_AND_PITCH.md
└── src/
```

## Definition of done

The primary journey can be started by voice, completed through a meaningful next step, questioned contextually, updated by voice with safeguards, saved, reopened, and demonstrated in under three minutes with Docker and no real keys.
