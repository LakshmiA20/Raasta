import type { GeneratedTask, TaskDraft } from '../types'

type IdFactory = () => string

function createId(): string {
  return globalThis.crypto.randomUUID()
}

export function createGeneratedTask(draft: TaskDraft, idFactory: IdFactory = createId): GeneratedTask {
  const taskId = idFactory()
  return {
    id: taskId,
    title: draft.task_title,
    description: draft.task_description,
    category: draft.task_category,
    originalRequest: draft.original_user_request,
    checkpoints: draft.checkpoints.map((checkpoint) => ({
      id: idFactory(),
      title: checkpoint.title,
      description: checkpoint.description,
      completed: false,
    })),
  }
}

export function setGeneratedCheckpointCompleted(
  task: GeneratedTask,
  checkpointId: string,
  completed: boolean,
): GeneratedTask {
  const matches = task.checkpoints.filter((checkpoint) => checkpoint.id === checkpointId)
  if (matches.length !== 1 || matches[0].completed === completed) return task
  return {
    ...task,
    checkpoints: task.checkpoints.map((checkpoint) => checkpoint.id === checkpointId
      ? { ...checkpoint, completed }
      : checkpoint),
  }
}

export function getNextPendingCheckpoint(task: GeneratedTask): GeneratedTask['checkpoints'][number] | null {
  return task.checkpoints.find((checkpoint) => !checkpoint.completed) ?? null
}

export function getReferencedCheckpoint(
  checkpoints: GeneratedTask['checkpoints'],
  message: string,
): GeneratedTask['checkpoints'][number] | null {
  const ordinalIndexes: Record<string, number> = {
    first: 0, '1st': 0, one: 0,
    second: 1, '2nd': 1, two: 1,
    third: 2, '3rd': 2, three: 2,
    fourth: 3, '4th': 3, four: 3,
    fifth: 4, '5th': 4, five: 4,
    sixth: 5, '6th': 5, six: 5,
    seventh: 6, '7th': 6, seven: 6,
    eighth: 7, '8th': 7, eight: 7,
  }
  const reference = /\b(first|1st|one|second|2nd|two|third|3rd|three|fourth|4th|four|fifth|5th|five|sixth|6th|six|seventh|7th|seven|eighth|8th|eight|last|final)\s+(?:checkpoint|step)\b|\b(?:checkpoint|step)\s+(first|1st|one|second|2nd|two|third|3rd|three|fourth|4th|four|fifth|5th|five|sixth|6th|six|seventh|7th|seven|eighth|8th|eight|last|final)\b/i.exec(message)
  const ordinal = reference?.[1] ?? reference?.[2]
  if (!ordinal) return null
  const index = ordinal === 'last' || ordinal === 'final'
    ? checkpoints.length - 1
    : ordinalIndexes[ordinal.toLowerCase()]
  return Number.isInteger(index) && index >= 0 ? checkpoints[index] ?? null : null
}

export function getGeneratedTaskProgress(task: GeneratedTask): { completed: number; total: number; percentage: number } {
  const total = task.checkpoints.length
  const completed = task.checkpoints.filter((checkpoint) => checkpoint.completed).length
  return {
    completed,
    total,
    percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
  }
}
