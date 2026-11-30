import type { AppPreferences, ConversationMessage, Journey, JourneyStep, PersistedState } from '../types'
import { LocalStoragePersistenceAdapter } from '../persistence/LocalStoragePersistenceAdapter.ts'
import type { PersistenceAdapter } from '../persistence/PersistenceAdapter'
import type { JourneyStore } from './JourneyStore'

const primarySteps: JourneyStep[] = [
  {
    id: 'confirm-channel',
    title: 'Choose how to contact your bank',
    description: 'Start by finding a channel your bank supports for address updates.',
    instructions: [
      'Use your bank’s official website, app, branch, or customer support contact.',
      'Ask which address update process applies to your account type.',
    ],
    status: 'current',
    preparation: ['Keep your bank’s official contact details handy.'],
  },
  {
    id: 'check-proof',
    title: 'Check accepted address proof',
    description: 'Confirm which documents your bank accepts before preparing anything.',
    instructions: [
      'Ask the bank for its current accepted proof list.',
      'Check whether the document must be recent, original, or self-attested.',
    ],
    status: 'upcoming',
    preparation: ['Do not share document images or account details with Raasta.'],
  },
  {
    id: 'get-form',
    title: 'Get the correct request form or instructions',
    description: 'Follow the form or digital process provided by your bank.',
    instructions: [
      'Use the bank’s official channel to obtain the current form or online instructions.',
      'If a field is unclear, ask the bank before submitting.',
    ],
    status: 'upcoming',
  },
  {
    id: 'submit-request',
    title: 'Submit your request through the bank',
    description: 'Send the request and proof only through a channel confirmed by your bank.',
    instructions: [
      'Follow the submission steps provided by your bank.',
      'Keep any acknowledgement or reference safely for your own records.',
    ],
    status: 'upcoming',
  },
  {
    id: 'confirm-update',
    title: 'Confirm the update with your bank',
    description: 'Check with the bank that its records reflect the change.',
    instructions: [
      'Use an official bank channel to check the request status.',
      'Ask the bank what to do if the record has not changed.',
    ],
    status: 'upcoming',
  },
]

const clone = <T,>(value: T): T => structuredClone(value)

export class InMemoryJourneyStore implements JourneyStore {
  private readonly persistence: PersistenceAdapter
  private currentId: string | null = null
  private readonly journeys = new Map<string, Journey>()
  private undoSnapshot: Journey | null = null
  private preferences: AppPreferences = { language: 'en-IN', demoMode: true }

  constructor(persistence: PersistenceAdapter = new LocalStoragePersistenceAdapter()) {
    this.persistence = persistence
    const saved = persistence.load()
    if (!saved) return
    for (const journey of saved.journeys) this.journeys.set(journey.id, clone(journey))
    this.currentId = saved.activeJourneyId
    this.preferences = { ...saved.preferences }
  }

  createPrimaryJourney(): Journey {
    const now = new Date().toISOString()
    const id = `journey-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`
    const journey: Journey = {
      id,
      title: 'Update your bank address',
      description: 'A simple guide to help you prepare for an address update.',
      category: 'bank-address-update',
      origin: 'predefined',
      groundingStatus: 'curated-illustrative',
      language: this.preferences.language,
      status: 'active',
      currentStepId: primarySteps[0].id,
      steps: clone(primarySteps),
      createdAt: now,
      updatedAt: now,
      contextSummary: 'Illustrative bank address update guidance.',
      conversation: [],
    }
    this.journeys.set(journey.id, journey)
    this.currentId = journey.id
    this.undoSnapshot = null
    this.persist()
    return journey
  }

  createJourney(journey: Journey): Journey {
    if (!journey.id || !journey.title || journey.steps.length < 1 || this.journeys.has(journey.id)) {
      throw new Error('The journey is invalid or already exists.')
    }
    const copy = clone(journey)
    this.journeys.set(copy.id, copy)
    this.currentId = copy.id
    this.undoSnapshot = null
    this.persist()
    return copy
  }

  getCurrent(): Journey | null {
    return this.currentId ? this.getById(this.currentId) ?? null : null
  }

  getActiveId(): string | null {
    return this.currentId
  }

  getById(id: string): Journey | undefined {
    return this.journeys.get(id)
  }

  listJourneys(): Journey[] {
    return [...this.journeys.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  activateJourney(id: string): Journey | null {
    const journey = this.journeys.get(id)
    if (!journey) return null
    this.currentId = id
    this.undoSnapshot = null
    this.persist()
    return journey
  }

  appendConversation(messages: ConversationMessage[]): ConversationMessage[] {
    const journey = this.requireJourney()
    journey.conversation = [...(journey.conversation ?? []), ...messages].slice(-40)
    journey.updatedAt = new Date().toISOString()
    this.persist()
    return journey.conversation
  }

  getPreferences(): AppPreferences {
    return { ...this.preferences }
  }

  setLanguage(language: string): void {
    this.preferences = { ...this.preferences, language }
    const journey = this.getCurrent()
    if (journey) {
      journey.language = language
      journey.updatedAt = new Date().toISOString()
    }
    this.persist()
  }

  getProgress(journeyId?: string): { completed: number; total: number; percentage: number } {
    const journey = journeyId ? this.journeys.get(journeyId) : this.requireJourney()
    if (!journey) return { completed: 0, total: 0, percentage: 0 }
    const completed = journey.steps.filter((step) => step.status === 'complete').length
    const total = journey.steps.length
    return { completed, total, percentage: total === 0 ? 0 : Math.round((completed / total) * 100) }
  }

  setCurrentStep(stepId: string): Journey {
    const journey = this.requireJourney()
    const targetIndex = journey.steps.findIndex((step) => step.id === stepId)
    if (targetIndex < 0) return journey

    journey.steps = journey.steps.map((step, index) => ({
      ...step,
      status: step.status === 'complete' ? 'complete' : index === targetIndex ? 'current' : 'upcoming',
    }))
    journey.currentStepId = stepId
    journey.status = journey.steps.every((step) => step.status === 'complete') ? 'complete' : 'active'
    journey.updatedAt = new Date().toISOString()
    this.persist()
    return journey
  }

  setStepStatus(stepId: string, status: 'complete' | 'current' | 'upcoming'): Journey {
    const journey = this.requireJourney()
    const stepIndex = journey.steps.findIndex((step) => step.id === stepId)
    if (stepIndex < 0) return journey
    const step = journey.steps[stepIndex]

    this.undoSnapshot = clone(journey)

    if (status === 'complete') {
      journey.steps[stepIndex] = { ...step, status: 'complete', completedAt: new Date().toISOString() }
      const next = journey.steps.slice(stepIndex + 1).find((candidate) => candidate.status !== 'complete')
      if (next) this.setCurrentStep(next.id)
      else {
        const firstIncomplete = journey.steps.find((candidate) => candidate.status !== 'complete')
        if (firstIncomplete) this.setCurrentStep(firstIncomplete.id)
        else {
          journey.status = 'complete'
          journey.updatedAt = new Date().toISOString()
          this.persist()
        }
      }
      return journey
    }

    if (status === 'current') {
      journey.steps[stepIndex] = { ...step, status: 'upcoming', completedAt: undefined }
      return this.setCurrentStep(stepId)
    }
    journey.steps[stepIndex] = { ...step, status: 'upcoming', completedAt: undefined }
    journey.status = 'active'
    if (journey.currentStepId === stepId) {
      const replacement = journey.steps.find((candidate) => candidate.status !== 'complete' && candidate.id !== stepId)
      if (replacement) return this.setCurrentStep(replacement.id)
      journey.steps[stepIndex] = { ...journey.steps[stepIndex], status: 'current' }
    }
    journey.updatedAt = new Date().toISOString()
    this.persist()
    return journey
  }

  undoLastMutation(): Journey | null {
    if (!this.undoSnapshot) return null
    const latest = this.journeys.get(this.undoSnapshot.id)
    const restored = { ...this.undoSnapshot, conversation: latest?.conversation ?? this.undoSnapshot.conversation, updatedAt: new Date().toISOString() }
    this.journeys.set(restored.id, restored)
    this.currentId = restored.id
    this.undoSnapshot = null
    this.persist()
    return restored
  }

  private persist(): void {
    const state: PersistedState = {
      version: 3,
      journeys: [...this.journeys.values()],
      preferences: this.preferences,
      activeJourneyId: this.currentId,
    }
    this.persistence.save(state)
  }

  private requireJourney(): Journey {
    const journey = this.getCurrent()
    if (!journey) throw new Error('No active journey exists.')
    return journey
  }
}
