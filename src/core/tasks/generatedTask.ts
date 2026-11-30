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

export function toggleGeneratedCheckpoint(task: GeneratedTask, checkpointId: string): GeneratedTask {
  if (!task.checkpoints.some((checkpoint) => checkpoint.id === checkpointId)) return task
  return {
    ...task,
    checkpoints: task.checkpoints.map((checkpoint) => checkpoint.id === checkpointId
      ? { ...checkpoint, completed: !checkpoint.completed }
      : checkpoint),
  }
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
