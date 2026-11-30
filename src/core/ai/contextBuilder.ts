import type { AIConversationContext } from './AIProvider'
import type { ConversationMessage, Journey, JourneyStep } from '../types'
import { containsSensitiveContent } from '../safety/sensitiveContent.ts'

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
    documents: step.documents?.slice(0, 6).map((item) => item.slice(0, 240)),
    prerequisites: step.prerequisites?.slice(0, 5).map((item) => item.slice(0, 240)),
    warnings: step.warnings?.slice(0, 5).map((item) => item.slice(0, 300)),
    evidence: step.evidence?.slice(0, 500),
  }
}

function sanitizeMessage(message: ConversationMessage): ConversationMessage {
  return { role: message.role, text: redactIdentifiers(message.text).slice(0, 1200) }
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
