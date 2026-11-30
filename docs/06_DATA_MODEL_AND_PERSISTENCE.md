# Data model and persistence

## Persistence decision

The current curated bank journey uses browser localStorage for history and reopening. Generated task workspaces and their checkpoint completion states are transient in-memory state, separate from the legacy `Journey` model and persistence adapter. They are not written to localStorage or included in legacy journey history. PostgreSQL schema and server-side task persistence are planned for a later phase; do not assume database credentials. The existing frontend demo login is not real authentication and cannot provide user-level data isolation.

## Runtime versus persisted state

Runtime-only state includes voice state, microphone permission status, interim transcript, active response playback, pending confirmation, transient errors, generated-task workspace/checkpoint state, and task-associated conversations. Generated checkpoint completion is changed only by explicit application UI actions and is independent of task conversation state. It must not be written to localStorage. Task conversations are scoped by generated task ID and remain separate from persisted legacy journey conversations.

Persisted state includes journeys, language preference, the selected journey ID, and up to 40 recent conversation messages on each journey so a user can continue that conversation after reopening. Credential and named identity-number messages are excluded, long numeric strings are redacted before storage, and voice runtime state is never persisted. `localStorage` is origin-scoped browser storage, not encrypted storage; do not treat it as a secure vault.

## Type definitions

```ts
type JourneyStatus = 'active' | 'complete'
type StepStatus = 'upcoming' | 'current' | 'complete'

type JourneyStep = {
  id: string
  title: string
  description: string
  status: StepStatus
  evidence?: string
  completedAt?: string
}

type Journey = {
  id: string
  title: string
  description: string
  category: 'bank-address-update'
  language: string
  status: JourneyStatus
  currentStepId: string
  steps: JourneyStep[]
  createdAt: string
  updatedAt: string
  contextSummary?: string
  conversation?: { role: 'user' | 'raasta'; text: string }[]
}

type AppPreferences = {
  language: string
  demoMode: boolean
}

type PersistedState = {
  version: 2
  journeys: Journey[]
  preferences: AppPreferences
  activeJourneyId: string | null
}
```

Version 1 data is migrated on load by adding a description and an empty conversation when absent, then choosing the most recently updated active journey. Unsupported versions and malformed entries are ignored safely.

The persisted legacy journey category remains `bank-address-update` until the later task-persistence phase introduces the new task model. Do not migrate transient task drafts into the legacy journey store or imply that localStorage provides user-level access control.

## Primary journey seed

The address-update journey should be a local, versioned seed containing a small number of progressive steps, for example:

1. Confirm the institution/context needed for guidance.
2. Check which address proof is accepted by the relevant institution.
3. Complete or obtain the address-update form/instructions.
4. Submit the request through the institution’s supported channel.
5. Confirm completion and explain what to verify next.

These are illustrative demo steps, not a universal official bank procedure. The UI must label institution-sensitive details accordingly.

## Store responsibilities

The journey store owns:

- Load and validate persisted state.
- Migrate or reset incompatible versions safely.
- Create/reopen a journey.
- Commit confirmed checklist updates.
- Maintain one-step undo information.
- Update timestamps and current step.
- List history summaries.
- Store and restore a bounded conversation for each journey.
- Track the currently selected journey and persistent language preference.

Components must not write directly to localStorage.

## Safety and privacy

Do not persist bank account numbers, passwords, OTPs, PINs, Aadhaar, PAN, passport numbers, full credentials, or unnecessary personal identifiers. Conversation history is bounded to the latest 40 messages per journey and remains local to the browser. Messages mentioning OTPs, PINs, passwords, passcodes, account numbers, credentials, CVVs, or named identity numbers are not written; long numeric strings are redacted. A corrupt or unavailable localStorage entry should degrade to an empty or in-memory demo state without preventing startup; valid neighboring journeys are recovered when an individual record is malformed. The UI explains when changes cannot persist.
