# Product requirements

This document distills `Raasta_PRD_Round2.docx`, which is the product source of truth.

## Product goals

- Begin a procedure through spoken intent.
- Allow users to describe a supported real-world procedure in their own words and generate a task-specific title, description, category, and actionable checkpoint draft.
- Ask for clarification rather than guessing when a task is too vague.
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

The product is expanding to recognize other supported procedures, including banking, government identity/document tasks, applications, and licensing. Generated plans must be labeled illustrative; they are not verified official instructions. The bank address journey remains the deterministic fallback and must stay functional.

## Required product areas

Voice-first task entry and typed fallback, generated task workspace, listening states, curated journey workspace, roadmap overlay, contextual assistance, history, persistence, language preference, safety messaging, responsive accessibility, and demo mode.

## Non-goals

No live bank/government integration, sensitive credential handling, universal process coverage, guaranteed outcomes, or production-grade authentication and infrastructure. AI-generated task drafts are not persisted until the later task-persistence phase.
