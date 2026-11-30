export type VoiceState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'responding'
  | 'clarification'
  | 'error'
  | 'fallback'

export type JourneyStatus = 'active' | 'complete'
export type StepStatus = 'upcoming' | 'current' | 'complete'
export type ConversationMessage = { role: 'user' | 'raasta'; text: string }

export type JourneyStep = {
  id: string
  title: string
  description: string
  instructions: string[]
  status: StepStatus
  evidence?: string
  completedAt?: string
  preparation?: string[]
  source?: { label: string; url?: string; verifiedAt?: string }
  documents?: string[]
  prerequisites?: string[]
  warnings?: string[]
}

export type Journey = {
  id: string
  title: string
  description: string
  category: string
  origin?: 'predefined' | 'ai-generated'
  groundingStatus?: 'curated-illustrative' | 'ai-illustrative' | 'verified'
  jurisdiction?: string
  warnings?: string[]
  sources?: Array<{ label: string; url: string }>
  language: string
  status: JourneyStatus
  currentStepId: string
  steps: JourneyStep[]
  createdAt: string
  updatedAt: string
  contextSummary?: string
  conversation?: ConversationMessage[]
}

export type AppPreferences = {
  language: string
  demoMode: boolean
}

export type PersistedState = {
  version: 3
  journeys: Journey[]
  preferences: AppPreferences
  activeJourneyId: string | null
}
