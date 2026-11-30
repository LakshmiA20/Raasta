import type { AppPreferences, ConversationMessage, Journey } from '../types'

/** Journey mutations are introduced in later phases behind this boundary. */
export interface JourneyStore {
  createPrimaryJourney(): Journey
  createJourney(journey: Journey): Journey
  getCurrent(): Journey | null
  getActiveId(): string | null
  getById(id: string): Journey | undefined
  listJourneys(): Journey[]
  activateJourney(id: string): Journey | null
  appendConversation(messages: ConversationMessage[]): ConversationMessage[]
  getPreferences(): AppPreferences
  setLanguage(language: string): void
  getProgress(journeyId?: string): { completed: number; total: number; percentage: number }
  setCurrentStep(stepId: string): Journey
  setStepStatus(stepId: string, status: 'complete' | 'current' | 'upcoming'): Journey
  undoLastMutation(): Journey | null
}
