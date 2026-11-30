import type { Journey, JourneyStep, PersistedState } from '../types'
import type { PersistenceAdapter } from './PersistenceAdapter'
import { containsSensitiveContent } from '../safety/sensitiveContent.ts'

const STORAGE_KEY = 'raasta.persisted-state'
const STEP_STATUSES = new Set(['upcoming', 'current', 'complete'])
const LONG_NUMBER_PATTERN = /\b\d{8,}\b/g

function sanitizeConversation(messages: Journey['conversation'] = []): NonNullable<Journey['conversation']> {
  return messages
    .filter((message) => !containsSensitiveContent(message.text))
    .slice(-40)
    .map((message) => ({ ...message, text: message.text.replace(LONG_NUMBER_PATTERN, '[redacted number]') }))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStep(value: unknown): value is JourneyStep {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.description === 'string'
    && Array.isArray(value.instructions)
    && value.instructions.every((item) => typeof item === 'string')
    && (value.documents === undefined || Array.isArray(value.documents) && value.documents.length <= 6 && value.documents.every((item) => typeof item === 'string' && item.length <= 240))
    && (value.prerequisites === undefined || Array.isArray(value.prerequisites) && value.prerequisites.length <= 8 && value.prerequisites.every((item) => typeof item === 'string' && item.length <= 300))
    && (value.warnings === undefined || Array.isArray(value.warnings) && value.warnings.length <= 8 && value.warnings.every((item) => typeof item === 'string' && item.length <= 300))
    && STEP_STATUSES.has(String(value.status))
}

type StoredJourney = Omit<Journey, 'description'> & { description?: string }

function isJourney(value: unknown): value is StoredJourney {
  if (!isRecord(value) || !Array.isArray(value.steps) || !value.steps.every(isStep)) return false
  const steps = value.steps as JourneyStep[]
  if (new Set(steps.map((step) => step.id)).size !== steps.length) return false
  const currentStep = steps.find((step) => step.id === value.currentStepId)
  return typeof value.id === 'string'
    && typeof value.title === 'string'
    && (value.description === undefined || typeof value.description === 'string')
    && typeof value.category === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value.category)
    && (value.origin === undefined || value.origin === 'predefined' || value.origin === 'ai-generated')
    && (value.groundingStatus === undefined || ['curated-illustrative', 'ai-illustrative', 'verified'].includes(String(value.groundingStatus)))
    && (value.jurisdiction === undefined || typeof value.jurisdiction === 'string' && value.jurisdiction.length <= 120)
    && (value.warnings === undefined || Array.isArray(value.warnings) && value.warnings.length <= 8 && value.warnings.every((item) => typeof item === 'string' && item.length <= 400))
    && (value.sources === undefined || Array.isArray(value.sources) && value.sources.length <= 5 && value.sources.every((item) => isRecord(item) && typeof item.label === 'string' && item.label.length <= 120 && typeof item.url === 'string' && item.url.startsWith('https://')))
    && typeof value.language === 'string'
    && (value.status === 'active' || value.status === 'complete')
    && typeof value.currentStepId === 'string'
    && value.steps.some((step) => step.id === value.currentStepId)
    && (value.status === 'complete'
      ? steps.every((step) => step.status === 'complete')
      : currentStep?.status === 'complete'
        ? steps.every((step) => step.status !== 'current')
        : steps.filter((step) => step.status === 'current').length === 1)
    && typeof value.createdAt === 'string'
    && Number.isFinite(Date.parse(value.createdAt))
    && typeof value.updatedAt === 'string'
    && Number.isFinite(Date.parse(value.updatedAt))
    && (value.conversation === undefined || (Array.isArray(value.conversation)
      && value.conversation.every((message) => isRecord(message)
        && (message.role === 'user' || message.role === 'raasta')
        && typeof message.text === 'string')))
}

function isPreferences(value: unknown): boolean {
  return isRecord(value)
    && typeof value.language === 'string'
    && typeof value.demoMode === 'boolean'
}

function migrateAndValidate(value: unknown): PersistedState | null {
  if (!isRecord(value) || ![1, 2, 3].includes(Number(value.version)) || !Array.isArray(value.journeys)) return null
  const journeys = value.journeys.filter(isJourney)
  if (new Set(journeys.map((journey) => journey.id)).size !== journeys.length) return null
  const safeJourneys = journeys.map((journey) => ({
    ...journey,
    description: journey.description ?? 'A simple guide to help you prepare for an address update.',
    origin: journey.origin ?? 'predefined',
    groundingStatus: journey.groundingStatus ?? 'curated-illustrative',
    conversation: sanitizeConversation(journey.conversation),
  }))
  const preferences = isPreferences(value.preferences)
    ? value.preferences as PersistedState['preferences']
    : { language: 'en-IN', demoMode: true }
  const activeJourneyId = typeof value.activeJourneyId === 'string' && safeJourneys.some((journey) => journey.id === value.activeJourneyId)
    ? value.activeJourneyId
    : safeJourneys.filter((journey) => journey.status === 'active').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.id ?? null

  return { version: 3, journeys: safeJourneys, preferences, activeJourneyId }
}

/** All browser storage access is isolated here and failures leave the demo usable in memory. */
export class LocalStoragePersistenceAdapter implements PersistenceAdapter {
  private available = true

  get isAvailable(): boolean {
    return this.available
  }

  load(): PersistedState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw === null) return null
      const state = migrateAndValidate(JSON.parse(raw) as unknown)
      if (!state) return null
      if (this.wasLegacyVersion(raw)) this.save(state)
      return state
    } catch {
      this.available = false
      return null
    }
  }

  save(state: PersistedState): boolean {
    try {
      const safeState: PersistedState = {
        ...state,
        version: 3,
        journeys: state.journeys.map((journey) => ({
          ...journey,
          conversation: sanitizeConversation(journey.conversation),
        })),
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safeState))
      this.available = true
      return true
    } catch {
      this.available = false
      return false
    }
  }

  clear(): boolean {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
      this.available = true
      return true
    } catch {
      this.available = false
      return false
    }
  }

  private wasLegacyVersion(raw: string): boolean {
    try {
      return JSON.parse(raw)?.version !== 3
    } catch {
      return false
    }
  }
}
