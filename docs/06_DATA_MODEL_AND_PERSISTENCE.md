# Data model and persistence

## Persistence decision

Use browser localStorage for the prototype. This satisfies journey history and reopening without introducing a database, authentication, server state, or deployment dependency. Persist only non-sensitive demo data.

## Runtime versus persisted state

Runtime-only state includes voice state, microphone permission status, interim transcript, active response playback, pending confirmation, and transient errors. It must not be written to localStorage.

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
  instructions: string[]
  preparation?: string[]
  documents?: string[]
  prerequisites?: string[]
  warnings?: string[]
  source?: { label: string; url?: string; verifiedAt?: string }
}

type Journey = {
  id: string
  title: string
  description: string
  category: string // bounded lowercase slug, e.g. bank-address-update or passport-application
  origin?: 'predefined' | 'ai-generated'
  groundingStatus?: 'curated-illustrative' | 'ai-illustrative' | 'verified'
  jurisdiction?: string
  warnings?: string[]
  sources?: { label: string; url: string }[]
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
  version: 3
  journeys: Journey[]
  preferences: AppPreferences
  activeJourneyId: string | null
}
```

Versions 1 and 2 migrate on load to version 3, adding missing metadata defaults and retaining valid journey progress and conversation. Version 3 accepts bounded category slugs and generated journey metadata. Unsupported versions and malformed entries are ignored safely.

Categories are short slugs supplied by validated goal understanding, not an app-side procedure catalog or phrase whitelist. Generated journey IDs are minted by the application; model output never supplies journey or step IDs. Progress remains derived from step status.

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
