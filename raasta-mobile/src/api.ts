import type { Checkpoint, GeneratedTask, TaskDraft, TaskMessage } from './types'

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const ENV_API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ?? ''

export function getInitialApiBaseUrl(): string {
  return ENV_API_BASE_URL.replace(/\/+$/, '')
}

function endpoint(baseUrl: string, path: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '')
  if (!normalized) {
    throw new ApiError('API_BASE_URL_MISSING', 'Enter your laptop’s LAN address and backend port 3000.')
  }

  let url: URL
  try {
    url = new URL(normalized)
  } catch {
    throw new ApiError('API_BASE_URL_INVALID', 'Enter a valid backend URL, such as http://192.168.1.25:3000.')
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ApiError('API_BASE_URL_INVALID', 'The backend URL must start with http:// or https://.')
  }
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(url.hostname)) {
    throw new ApiError('LAN_ADDRESS_REQUIRED', 'On a phone, use your laptop’s LAN IP address instead of localhost.')
  }
  return `${normalized}${path}`
}

async function postJson<T>(baseUrl: string, path: string, payload: unknown): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25_000)
  try {
    const response = await fetch(endpoint(baseUrl, path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    const body = await response.json().catch(() => null) as Record<string, unknown> | null
    if (!response.ok) {
      const code = typeof body?.code === 'string' ? body.code : `HTTP_${response.status}`
      const message = typeof body?.error === 'string' ? body.error : 'The Raasta service could not complete that request.'
      if (code === 'AI_NOT_CONFIGURED') {
        throw new ApiError(code, 'AI is not configured on the backend. Ask the backend owner to configure its server-side provider key.')
      }
      if (code === 'ORIGIN_NOT_ALLOWED') {
        throw new ApiError(code, 'The backend rejected this app origin. Native Expo Go normally does not require browser CORS; check ALLOWED_ORIGINS if using Expo web.')
      }
      throw new ApiError(code, message)
    }
    if (!body) throw new ApiError('INVALID_RESPONSE', 'The backend returned an unreadable response.')
    return body as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (controller.signal.aborted) {
      throw new ApiError('AI_TIMEOUT', 'The backend request timed out. Check that the backend is running and try again.')
    }
    throw new ApiError('BACKEND_UNAVAILABLE', 'Could not reach the backend. Check the laptop LAN IP, port 3000, Wi-Fi, and firewall.')
  } finally {
    clearTimeout(timeout)
  }
}

const taskCategories = new Set(['banking', 'government_id', 'application', 'licensing', 'other'])

function isTaskDraft(value: unknown): value is TaskDraft {
  if (!value || typeof value !== 'object') return false
  const task = value as Partial<TaskDraft>
  if (task.status === 'clarification') {
    return typeof task.clarification_question === 'string'
      && task.clarification_question.length > 0
      && Array.isArray(task.checkpoints)
      && task.checkpoints.length === 0
  }
  return task.status === 'ready'
    && typeof task.task_title === 'string'
    && typeof task.task_description === 'string'
    && typeof task.original_user_request === 'string'
    && taskCategories.has(String(task.task_category))
    && task.clarification_question === null
    && Array.isArray(task.checkpoints)
    && task.checkpoints.length >= 3
    && task.checkpoints.length <= 8
    && task.checkpoints.every((checkpoint) => checkpoint
      && typeof checkpoint.title === 'string'
      && typeof checkpoint.description === 'string')
}

export async function generateTask(baseUrl: string, message: string, language = 'en-IN'): Promise<TaskDraft> {
  const body = await postJson<{ mode?: string; task?: unknown }>(baseUrl, '/api/tasks/generate', { message, language })
  if (body.mode !== 'ai' || !isTaskDraft(body.task)) {
    throw new ApiError('AI_INVALID_RESPONSE', 'The backend response did not match Raasta’s task-generation format.')
  }
  return body.task
}

function taskId(): string {
  return `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function checkpointId(): string {
  return `checkpoint-${Math.random().toString(36).slice(2, 12)}`
}

export function createTask(draft: TaskDraft): GeneratedTask {
  const now = new Date().toISOString()
  return {
    id: taskId(),
    title: draft.task_title,
    description: draft.task_description,
    category: draft.task_category,
    originalRequest: draft.original_user_request,
    checkpoints: draft.checkpoints.map((checkpoint) => ({
      id: checkpointId(),
      title: checkpoint.title,
      description: checkpoint.description,
      completed: false,
    })),
    createdAt: now,
    updatedAt: now,
  }
}

function referencedCheckpoint(checkpoints: Checkpoint[], message: string): Checkpoint | null {
  const match = /\b(first|1st|one|second|2nd|two|third|3rd|three|fourth|4th|four|fifth|5th|five|sixth|6th|six|seventh|7th|seven|eighth|8th|eight|last|final)\s+(?:checkpoint|step)\b|\b(?:checkpoint|step)\s+(first|1st|one|second|2nd|two|third|3rd|three|fourth|4th|four|fifth|5th|five|sixth|6th|six|seventh|7th|seven|eighth|8th|eight|last|final)\b/i.exec(message)
  const ordinal = match?.[1] ?? match?.[2]
  if (!ordinal) return null
  const ordinalIndex: Record<string, number> = {
    first: 0, '1st': 0, one: 0,
    second: 1, '2nd': 1, two: 1,
    third: 2, '3rd': 2, three: 2,
    fourth: 3, '4th': 3, four: 3,
    fifth: 4, '5th': 4, five: 4,
    sixth: 5, '6th': 5, six: 5,
    seventh: 6, '7th': 6, seven: 6,
    eighth: 7, '8th': 7, eight: 7,
  }
  const index = ['last', 'final'].includes(ordinal.toLowerCase())
    ? checkpoints.length - 1
    : ordinalIndex[ordinal.toLowerCase()]
  return Number.isInteger(index) ? checkpoints[index] ?? null : null
}

export async function askTaskQuestion(
  baseUrl: string,
  task: GeneratedTask,
  recentMessages: TaskMessage[],
  message: string,
  language = 'en-IN',
): Promise<string> {
  const completed = task.checkpoints.filter((checkpoint) => checkpoint.completed).length
  const nextPendingCheckpoint = task.checkpoints.find((checkpoint) => !checkpoint.completed) ?? null
  const body = await postJson<{ mode?: string; response?: unknown }>(baseUrl, '/api/chat', {
    message,
    context: {
      type: 'task',
      taskId: task.id,
      title: task.title,
      description: task.description,
      category: task.category,
      originalUserRequest: task.originalRequest,
      checkpoints: task.checkpoints,
      progress: {
        completed,
        total: task.checkpoints.length,
        percentage: task.checkpoints.length === 0 ? 0 : Math.round((completed / task.checkpoints.length) * 100),
      },
      nextPendingCheckpoint,
      referencedCheckpoint: referencedCheckpoint(task.checkpoints, message),
      recentMessages: recentMessages.filter((item) => item.taskId === task.id).slice(-12),
      language,
      interactionMode: 'typed',
    },
  })
  const response = body.response
  if (body.mode !== 'ai' || !response || typeof response !== 'object') {
    throw new ApiError('AI_INVALID_RESPONSE', 'The backend response did not match Raasta’s task-chat format.')
  }
  const result = response as { message?: unknown; intent?: unknown; actionSuggestion?: unknown }
  if (typeof result.message !== 'string'
    || !['question', 'explanation', 'clarification', 'action_suggestion', 'general'].includes(String(result.intent))
    || result.actionSuggestion !== null) {
    throw new ApiError('AI_INVALID_RESPONSE', 'Raasta returned an invalid task-chat response.')
  }
  return result.message
}

export function describeApiError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Something went wrong. Please try again.'
}
