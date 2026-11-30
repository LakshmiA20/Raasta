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
export type TaskCategory = 'banking' | 'government_id' | 'application' | 'licensing' | 'other'

export type TaskDraft = {
  task_title: string
  task_description: string
  task_category: TaskCategory
  original_user_request: string
  checkpoints: Array<{ title: string; description: string }>
  clarification_required: boolean
  clarification_question: string | null
}

export type GeneratedCheckpoint = {
  id: string
  title: string
  description: string
  completed: boolean
}

export type GeneratedTask = {
  id: string
  title: string
  description: string
  category: TaskCategory
  originalRequest: string
  checkpoints: GeneratedCheckpoint[]
}

export type TaskConversationMessage = {
  taskId: GeneratedTask['id']
  role: 'user' | 'assistant'
  text: string
}

export type TaskConversationHistory = TaskConversationMessage[]

export type TaskConversationState = {
  taskId: GeneratedTask['id']
  messages: TaskConversationHistory
}

export type TaskConversationContext = {
  type: 'task'
  taskId: GeneratedTask['id']
  title: GeneratedTask['title']
  description: GeneratedTask['description']
  category: GeneratedTask['category']
  originalUserRequest: GeneratedTask['originalRequest']
  checkpoints: GeneratedTask['checkpoints']
  progress: { completed: number; total: number; percentage: number }
  nextPendingCheckpoint: GeneratedTask['checkpoints'][number] | null
  referencedCheckpoint: GeneratedTask['checkpoints'][number] | null
  recentMessages: TaskConversationHistory
  language: string
  interactionMode: 'voice' | 'typed'
}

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
}

export type Journey = {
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
  conversation?: ConversationMessage[]
}

export type AppPreferences = {
  language: string
  demoMode: boolean
}

export type PersistedState = {
  version: 2
  journeys: Journey[]
  preferences: AppPreferences
  activeJourneyId: string | null
}
