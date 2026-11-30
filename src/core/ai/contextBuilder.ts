import type { AIConversationContext } from './AIProvider'
import type {
  ConversationMessage,
  GeneratedTask,
  Journey,
  JourneyStep,
  TaskConversationContext,
  TaskConversationMessage,
} from '../types'
import { containsSensitiveContent, containsSensitiveTaskContent } from '../safety/sensitiveContent.ts'
import { getGeneratedTaskProgress, getNextPendingCheckpoint, getReferencedCheckpoint } from '../tasks/generatedTask.ts'

const LONG_NUMBER_PATTERN = /\b\d{8,}\b/g

export function containsSensitiveMessage(text: string): boolean {
  return containsSensitiveContent(text)
}

function toStepContext(step: JourneyStep) {
  return {
    id: step.id,
    title: step.title,
    description: step.description,
    status: step.status,
    instructions: step.instructions.slice(0, 8).map((instruction) => instruction.slice(0, 400)),
    preparation: step.preparation?.slice(0, 8).map((item) => item.slice(0, 400)),
    evidence: step.evidence?.slice(0, 500),
  }
}

function sanitizeMessage(message: ConversationMessage): ConversationMessage {
  return { role: message.role, text: redactIdentifiers(message.text).slice(0, 1200) }
}

function sanitizeTaskMessage(message: TaskConversationMessage): TaskConversationMessage {
  return { taskId: message.taskId, role: message.role, text: redactIdentifiers(message.text).slice(0, 1200) }
}

export function redactIdentifiers(text: string): string {
  return text.replace(LONG_NUMBER_PATTERN, '[redacted number]')
}

export function buildAIConversationContext(
  journey: Journey,
  messages: ConversationMessage[],
  language: string,
  interactionMode: 'voice' | 'typed',
): AIConversationContext {
  const steps = journey.steps.map(toStepContext)
  const currentStep = steps.find((step) => step.id === journey.currentStepId) ?? steps[0]
  if (!currentStep) throw new Error('An AI conversation requires a journey with at least one step.')
  return {
    type: 'journey',
    journey: {
      id: journey.id,
      title: journey.title,
      description: journey.description,
      status: journey.status,
      currentStepId: journey.currentStepId,
      currentStep,
      steps,
    },
    recentMessages: messages.filter((message) => !containsSensitiveMessage(message.text)).slice(-12).map(sanitizeMessage),
    language,
    interactionMode,
  }
}

export function buildAITaskConversationContext(
  task: GeneratedTask,
  messages: TaskConversationMessage[],
  language: string,
  interactionMode: 'voice' | 'typed',
  latestUserMessage = '',
): TaskConversationContext {
  const progress = getGeneratedTaskProgress(task)
  return {
    type: 'task',
    taskId: task.id,
    title: task.title,
    description: task.description,
    category: task.category,
    originalUserRequest: task.originalRequest,
    checkpoints: task.checkpoints.map((checkpoint) => ({
      id: checkpoint.id,
      title: checkpoint.title,
      description: checkpoint.description,
      completed: checkpoint.completed,
    })),
    progress,
    nextPendingCheckpoint: getNextPendingCheckpoint(task),
    referencedCheckpoint: getReferencedCheckpoint(task.checkpoints, latestUserMessage),
    recentMessages: messages
      .filter((message) => message.taskId === task.id && !containsSensitiveTaskContent(message.text))
      .slice(-12)
      .map(sanitizeTaskMessage),
    language,
    interactionMode,
  }
}
