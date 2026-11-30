import type { AIResponse, AISuggestedAction } from './AIProvider'
import type { Journey } from '../types'
import type { AIChatContext } from './AIProvider'
import type { JourneyAction } from '../journey/actionRecognizer'
import { containsSensitiveTaskOutput } from '../safety/sensitiveContent.ts'

const intents = new Set(['question', 'explanation', 'clarification', 'action_suggestion', 'general'])
const actionTypes = new Set(['complete_step', 'reopen_step', 'navigate_next', 'navigate_previous', 'navigate_to_step'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseSuggestion(value: unknown): AISuggestedAction | null | undefined {
  if (value === null) return null
  if (!isRecord(value) || !actionTypes.has(String(value.type))) return undefined
  if (value.stepId !== null && typeof value.stepId !== 'string') return undefined
  return { type: value.type as AISuggestedAction['type'], stepId: value.stepId as string | null }
}

/** Validates both the response shape and all action references against the current journey. */
export function validateAIResponse(value: unknown, context: AIChatContext | Pick<Journey, 'currentStepId' | 'steps' | 'status'>): AIResponse | null {
  if (!isRecord(value) || typeof value.message !== 'string' || !value.message.trim() || value.message.length > 1400) return null
  if ('type' in context && context.type === 'task' && containsSensitiveTaskOutput(value.message)) return null
  if (typeof value.intent !== 'string' || !intents.has(value.intent)) return null
  const parsed = parseSuggestion(value.actionSuggestion)
  const taskContext = 'type' in context && context.type === 'task'
  if (taskContext && (value.actionSuggestion !== null || value.intent === 'action_suggestion')) return null
  const journey = 'type' in context
    ? context.type === 'journey' ? context.journey : null
    : context
  const actionSuggestion = journey && value.intent === 'action_suggestion' && parsed
    && actionForSuggestion(parsed, journey) ? parsed : null
  return { message: value.message.trim(), intent: value.intent as AIResponse['intent'], actionSuggestion }
}

export function isJourneySnapshotCurrent(
  expected: Pick<Journey, 'id' | 'updatedAt'>,
  current: Pick<Journey, 'id' | 'updatedAt'> | null,
): boolean {
  return current?.id === expected.id && current.updatedAt === expected.updatedAt
}

/** Maps an AI proposal to existing domain actions. It never mutates journey state. */
export function actionForSuggestion(suggestion: AISuggestedAction, journey: Pick<Journey, 'currentStepId' | 'steps' | 'status'>): JourneyAction | null {
  const currentIndex = journey.steps.findIndex((step) => step.id === journey.currentStepId)
  if (currentIndex < 0) return null

  if (suggestion.type === 'navigate_next') {
    const target = journey.steps.slice(currentIndex + 1).find((step) => step.status !== 'complete')
    return suggestion.stepId === null && target ? { kind: 'navigate', stepId: target.id, confidence: 1 } : null
  }
  if (suggestion.type === 'navigate_previous') {
    const target = journey.steps[currentIndex - 1]
    return suggestion.stepId === null && target ? { kind: 'navigate', stepId: target.id, confidence: 1 } : null
  }

  if (!suggestion.stepId) return null
  const target = journey.steps.find((step) => step.id === suggestion.stepId)
  if (!target) return null
  if (suggestion.type === 'navigate_to_step') return { kind: 'navigate', stepId: target.id, confidence: 1 }
  if (suggestion.type === 'complete_step' && target.status !== 'complete') {
    return { kind: 'complete-step', stepId: target.id, confidence: 1 }
  }
  if (suggestion.type === 'reopen_step' && target.status === 'complete') {
    return { kind: 'reopen-step', stepId: target.id, confidence: 1 }
  }
  return null
}
