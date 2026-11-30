import type { TaskCategory, TaskDraft } from '../types'
import { containsSensitiveTaskOutput } from '../safety/sensitiveContent.ts'

const taskCategories: ReadonlySet<string> = new Set(['banking', 'government_id', 'application', 'licensing', 'other'])
const sensitiveTaskInput = /\b(otp|one time password|pin|password|passcode|cvv|bank login|account number|credential|aadhaar\s+(?:number|no\.?)|aadhar\s+(?:number|no\.?)|passport\s+(?:number|no\.?)|pan\s+(?:number|no\.?|is))\b/i

export function isSensitiveTaskRequest(message: string): boolean {
  return sensitiveTaskInput.test(message) || /\b\d{8,}\b/.test(message)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTaskCategory(value: unknown): value is TaskCategory {
  return typeof value === 'string' && taskCategories.has(value)
}

function parseCheckpoint(value: unknown): { title: string; description: string } | null {
  if (!isRecord(value)
    || typeof value.title !== 'string'
    || !value.title.trim()
    || value.title.length > 160
    || containsSensitiveTaskOutput(value.title)
    || typeof value.description !== 'string'
    || !value.description.trim()
    || value.description.length > 500
    || containsSensitiveTaskOutput(value.description)) return null
  return { title: value.title.trim(), description: value.description.trim() }
}

export function validateTaskDraft(value: unknown, originalRequest: string): TaskDraft | null {
  if (!isRecord(value)
    || typeof value.task_title !== 'string'
    || typeof value.task_description !== 'string'
    || !isTaskCategory(value.task_category)
    || typeof value.clarification_required !== 'boolean'
    || !(value.clarification_question === null || typeof value.clarification_question === 'string')
    || !Array.isArray(value.checkpoints)) return null

  if (value.clarification_required) {
    if (value.clarification_question === null
      || !value.clarification_question.trim()
      || value.clarification_question.length > 300
      || containsSensitiveTaskOutput(value.clarification_question)
      || value.checkpoints.length !== 0) return null
    return {
      task_title: '',
      task_description: '',
      task_category: value.task_category,
      original_user_request: originalRequest,
      checkpoints: [],
      clarification_required: true,
      clarification_question: value.clarification_question.trim(),
    }
  }

  const checkpoints = value.checkpoints.map(parseCheckpoint)
  if (value.clarification_question !== null
    || value.task_title.trim().length < 3
    || value.task_title.length > 120
    || containsSensitiveTaskOutput(value.task_title)
    || !value.task_description.trim()
    || value.task_description.length > 500
    || containsSensitiveTaskOutput(value.task_description)
    || checkpoints.length < 3
    || checkpoints.length > 8
    || checkpoints.some((checkpoint) => checkpoint === null)) return null

  return {
    task_title: value.task_title.trim(),
    task_description: value.task_description.trim(),
    task_category: value.task_category,
    original_user_request: originalRequest,
    checkpoints: checkpoints.filter((checkpoint): checkpoint is { title: string; description: string } => checkpoint !== null),
    clarification_required: false,
    clarification_question: null,
  }
}
