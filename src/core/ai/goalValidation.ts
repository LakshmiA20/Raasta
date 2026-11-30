import type { GoalUnderstandingResponse } from './AIProvider'
import type { Journey } from '../types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const validArray = (value: unknown, limit: number, length: number) => Array.isArray(value)
  && value.length <= limit
  && value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= length)
const exactKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
const unsupportedGoalClaim = /\b(?:you are eligible|you qualify|you will be approved|guaranteed (?:approval|success|issuance)|always accepted|approved automatically|takes?\s+(?:exactly\s+)?\d+\s+(?:working\s+)?(?:days|weeks|months))\b/i

export function validateGoalResponse(value: unknown): GoalUnderstandingResponse | null {
  if (!isRecord(value) || typeof value.response !== 'string' || !value.response.trim() || value.response.length > 1200) return null
  if (unsupportedGoalClaim.test(value.response)) return null
  if (value.kind === 'answer') {
    return exactKeys(value, ['kind', 'response', 'groundingStatus', 'context'])
      && value.groundingStatus === 'unverified'
      && (value.context === null || typeof value.context === 'string' && value.context.length <= 500)
      && !unsupportedGoalClaim.test(`${value.response} ${value.context ?? ''}`)
      ? value as GoalUnderstandingResponse : null
  }
  if (value.kind === 'clarification') {
    return exactKeys(value, ['kind', 'response', 'clarificationQuestion', 'groundingStatus'])
      && value.groundingStatus === 'unverified'
      && typeof value.clarificationQuestion === 'string' && !!value.clarificationQuestion.trim() && value.clarificationQuestion.length <= 300
      ? value as GoalUnderstandingResponse : null
  }
  if (value.kind === 'unsupported') {
    return exactKeys(value, ['kind', 'response', 'groundingStatus']) && value.groundingStatus === 'unverified'
      ? value as GoalUnderstandingResponse : null
  }
  if (value.kind !== 'journey' || !exactKeys(value, ['kind', 'goal', 'category', 'title', 'description', 'jurisdiction', 'confidence', 'response', 'steps', 'warnings', 'groundingStatus'])
    || typeof value.goal !== 'string' || !value.goal.trim() || value.goal.length > 240
    || typeof value.category !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(value.category)
    || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 120
    || typeof value.description !== 'string' || !value.description.trim() || value.description.length > 500
    || !(value.jurisdiction === null || typeof value.jurisdiction === 'string' && !!value.jurisdiction.trim() && value.jurisdiction.length <= 120)
    || typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1
    || value.groundingStatus !== 'illustrative' || !validArray(value.warnings, 8, 400)
    || !Array.isArray(value.steps) || value.steps.length < 2 || value.steps.length > 8) return null
  const stepsValid = value.steps.every((step) => isRecord(step)
    && exactKeys(step, ['title', 'description', 'instructions', 'documents', 'prerequisites', 'warnings'])
    && typeof step.title === 'string' && step.title.trim().length > 0 && step.title.length <= 120
    && typeof step.description === 'string' && step.description.trim().length > 0 && step.description.length <= 400
    && validArray(step.instructions, 6, 400) && Array.isArray(step.instructions) && step.instructions.length > 0
    && validArray(step.documents, 6, 240) && validArray(step.prerequisites, 5, 240) && validArray(step.warnings, 5, 300))
  if (!stepsValid) return null
  const content = [...value.warnings as string[], ...value.steps.flatMap((step) => [step.description as string, ...(step.instructions as string[]), ...(step.documents as string[]), ...(step.prerequisites as string[]), ...(step.warnings as string[])])].join(' ')
  if (unsupportedGoalClaim.test(content)) return null
  return value as unknown as GoalUnderstandingResponse
}

export function generatedJourneyFromGoal(goal: GoalUnderstandingResponse, language: string): Journey | null {
  if (goal.kind !== 'journey' || goal.confidence < 0.72 || !goal.steps.length) return null
  const now = new Date().toISOString()
  const makeId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const steps = goal.steps.map((step, index) => ({
    id: `step-${String(index + 1).padStart(2, '0')}`,
    title: step.title.trim(),
    description: step.description.trim(),
    instructions: step.instructions.map((line) => line.trim()),
    documents: step.documents.map((line) => line.trim()),
    prerequisites: step.prerequisites.map((line) => line.trim()),
    warnings: step.warnings.map((line) => line.trim()),
    status: index === 0 ? 'current' as const : 'upcoming' as const,
  }))
  const warnings = [
    'AI-generated illustrative guidance. Requirements may vary; verify current details with the relevant official authority.',
    ...goal.warnings.map((warning) => warning.trim()),
  ].slice(0, 8)
  return {
    id: `journey-${makeId()}`,
    title: goal.title!.trim(),
    description: goal.description!.trim(),
    category: goal.category!,
    origin: 'ai-generated',
    groundingStatus: 'ai-illustrative',
    jurisdiction: goal.jurisdiction ?? undefined,
    warnings,
    sources: [],
    language,
    status: 'active',
    currentStepId: steps[0].id,
    steps,
    createdAt: now,
    updatedAt: now,
    contextSummary: goal.goal!.trim(),
    conversation: [],
  }
}
