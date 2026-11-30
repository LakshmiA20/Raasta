import type { Journey } from '../types'

export type JourneyAction =
  | { kind: 'complete-step'; stepId: string; confidence: number }
  | { kind: 'reopen-step'; stepId: string; confidence: number }
  | { kind: 'navigate'; stepId: string; confidence: number }
  | { kind: 'undo'; confidence: number }
  | { kind: 'clarify'; message: string }
  | { kind: 'not-action' }

const clean = (text: string) => text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()

export function recognizeJourneyAction(input: string, journey: Journey): JourneyAction {
  const text = clean(input)
  if (/^(please\s+)?(undo( that| the last (step|update|action))?|take that back|reverse that)$/.test(text)) return { kind: 'undo', confidence: 0.99 }

  const stepMatches = journey.steps.filter((step) => {
    const title = clean(step.title)
    return title.length > 4 && (text.includes(title) || title.split(' ').filter((word) => word.length > 4).some((word) => text.includes(word)))
  })
  if (stepMatches.length > 1) return { kind: 'clarify', message: 'I found more than one possible step. Which step do you mean?' }

  if (/\b(next step|go next|move on)\b/.test(text)) {
    const currentIndex = journey.steps.findIndex((step) => step.id === journey.currentStepId)
    const target = journey.steps.slice(currentIndex + 1).find((step) => step.status !== 'complete')
    return target ? { kind: 'navigate', stepId: target.id, confidence: 0.99 } : { kind: 'clarify', message: 'You are already at the last step in this guide.' }
  }
  if (/\b(previous step|go back|go to previous)\b/.test(text)) {
    const currentIndex = journey.steps.findIndex((step) => step.id === journey.currentStepId)
    const target = journey.steps[currentIndex - 1]
    return target ? { kind: 'navigate', stepId: target.id, confidence: 0.99 } : { kind: 'clarify', message: 'You are already at the first step.' }
  }
  if (/\b(first step|start from beginning)\b/.test(text)) return { kind: 'navigate', stepId: journey.steps[0].id, confidence: 0.98 }

  const isQuestion = /\?\s*$/.test(input.trim()) || /^(can i|can you|should i|what if|did i|have i|am i|is it|how do i)\b/.test(text)
  if (isQuestion) return { kind: 'not-action' }

  const reopen = /\b(not done|have not done|haven.t done|have not completed|haven.t completed|did not finish|didn.t finish|reopen|undo completion)\b/.test(text)
  const complete = /\b(mark|complete|completed|finished|done|finish)\b/.test(text)
  if (reopen || complete) {
    const step = stepMatches[0] ?? journey.steps.find((item) => item.id === journey.currentStepId)
    if (!step) return { kind: 'clarify', message: 'Which step would you like to update?' }
    if (reopen) return { kind: 'reopen-step', stepId: step.id, confidence: stepMatches.length ? 0.95 : 0.9 }
    if (/\b(that|this|it)\b/.test(text) || step.id === journey.currentStepId) return { kind: 'complete-step', stepId: step.id, confidence: 0.92 }
    return { kind: 'complete-step', stepId: step.id, confidence: 0.86 }
  }

  return { kind: 'not-action' }
}
