# Product requirements

This document distills `Raasta_PRD_Round2.docx`, which is the product source of truth.

## Product goals

- Begin a procedure through spoken intent.
- Guide one procedure at a time with clear progressive steps.
- Preserve context while users ask questions.
- Update checklist progress through speech with confirmation or undo safeguards.
- Deliver one credible end-to-end flow within hackathon constraints.
- Remain usable when API keys or external services are unavailable.

## Primary journey

Bank address/KYC update:

1. User says they need to update their bank address.
2. Raasta identifies the intent and asks only necessary clarification.
3. Raasta creates or reopens a guidance journey.
4. User sees one current step, checklist progress, and a roadmap.
5. User asks a contextual question by voice.
6. User speaks a progress update.
7. Raasta confirms or safely updates the checklist and explains the next step.

## Required product areas

Dashboard, listening states, journey workspace, roadmap overlay, contextual assistance, history, persistence, language preference, safety messaging, responsive accessibility, and demo mode.

## Non-goals

No live bank/government integration, sensitive credential handling, universal process coverage, guaranteed outcomes, or production-grade authentication and infrastructure.
