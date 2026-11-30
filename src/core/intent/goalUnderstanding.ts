import type { AIConversationContext, AIProvider, GoalUnderstandingResponse } from '../ai/AIProvider'
import { containsSensitiveMessage } from '../ai/contextBuilder.ts'
import { generatedJourneyFromGoal, validateGoalResponse } from '../ai/goalValidation.ts'
import type { Journey } from '../types'
import { recognizeIntent } from './intentRecognizer.ts'

export type GoalDecision =
  | { kind: 'predefined'; response: string; source: 'local' }
  | { kind: 'journey'; journey: Journey; response: string; source: 'ai' }
  | { kind: 'answer' | 'clarification' | 'unsupported'; response: string; question?: string; source: 'ai' | 'local' }
  | { kind: 'fallback'; response: string; source: 'fallback' }

export async function understandGoal(
  message: string,
  language: string,
  provider: Pick<AIProvider, 'understandGoal'>,
  currentJourney?: AIConversationContext,
): Promise<GoalDecision> {
  const local = recognizeIntent(message)
  if (local.kind === 'recognized') return {
    kind: 'predefined', source: 'local',
    response: 'I understand. You want to update the address linked to your bank account. I’ll open the existing bank address guide.',
  }
  if (containsSensitiveMessage(message)) return {
    kind: 'clarification', source: 'local',
    response: 'Please do not share identity numbers, credentials, or private document details. Describe only the procedure you need help with.',
  }
  try {
    const output = validateGoalResponse(await provider.understandGoal(message, language, currentJourney))
    if (!output) throw new Error('Invalid goal response')
    if (output.kind === 'journey') {
      const journey = generatedJourneyFromGoal(output, language)
      if (!journey) return {
        kind: 'clarification', source: 'ai',
        response: 'I’m not certain enough to create a useful guide. Could you add a little more detail?',
      }
      return { kind: 'journey', journey, response: output.response, source: 'ai' }
    }
    return {
      kind: output.kind, source: 'ai', response: output.response,
      question: output.kind === 'clarification' ? output.clarificationQuestion : undefined,
    }
  } catch {
    return {
      kind: 'fallback', source: 'fallback',
      response: 'I can guide the bank address update journey without AI. For other procedures I need the optional AI service, which is unavailable right now. Please try again later or tell me if you need help updating your bank address.',
    }
  }
}

export type { GoalUnderstandingResponse }
