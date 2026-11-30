export type TaskCategory = 'banking' | 'government_id' | 'application' | 'licensing' | 'other'

export type Checkpoint = {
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
  checkpoints: Checkpoint[]
  createdAt: string
  updatedAt: string
}

export type TaskMessage = {
  taskId: string
  role: 'user' | 'assistant'
  text: string
}

export type TaskDraft = {
  status: 'ready' | 'clarification'
  task_title: string
  task_description: string
  task_category: TaskCategory
  original_user_request: string
  checkpoints: { title: string; description: string }[]
  clarification_question: string | null
}

export type TaskHistoryItem = GeneratedTask
