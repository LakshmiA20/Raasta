import type { ConversationMessage, Journey, JourneyStep, TaskDraft } from '../types'

export type AIIntent = 'question' | 'explanation' | 'clarification' | 'action_suggestion' | 'general'
export type SuggestedActionType = 'complete_step' | 'reopen_step' | 'navigate_next' | 'navigate_previous' | 'navigate_to_step'

export type AISuggestedAction = {
  type: SuggestedActionType
  stepId: string | null
}

export type AIResponse = {
  message: string
  intent: AIIntent
  actionSuggestion: AISuggestedAction | null
}

export type AIJourneyIntentResponse = {
  intent: 'bank_address_update' | 'unsupported' | 'unclear'
  matchedJourneyId: 'bank-address-update' | null
  confidence: number
  requiresClarification: boolean
  clarificationQuestion: string | null
  response: string
}

export type AIJourneyContext = {
  id: string
  title: string
  description: string
  status: Journey['status']
  currentStepId: string
  currentStep: Pick<JourneyStep, 'id' | 'title' | 'description' | 'status' | 'instructions' | 'preparation' | 'evidence'>
  steps: Array<Pick<JourneyStep, 'id' | 'title' | 'description' | 'status' | 'instructions' | 'preparation' | 'evidence'>>
}

export type AIConversationContext = {
  journey: AIJourneyContext
  recentMessages: ConversationMessage[]
  language: string
  interactionMode: 'voice' | 'typed'
}

/** Optional remote conversational provider; deterministic guidance remains the no-key path. */
export interface AIProvider {
  interpret(message: string, context: AIConversationContext): Promise<AIResponse>
  discoverIntent(message: string, language: string): Promise<AIJourneyIntentResponse>
  generateTask(message: string, language: string): Promise<TaskDraft>
}
