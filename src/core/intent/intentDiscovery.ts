import type { AIJourneyIntentResponse, AIProvider } from '../ai/AIProvider'
import { recognizeIntent, type IntentResult } from './intentRecognizer.ts'

export type DiscoverySource = 'local' | 'ai' | 'fallback'
export type IntentDiscoveryResult = { result: IntentResult; source: DiscoverySource }

export function validateDiscoveredIntent(value: AIJourneyIntentResponse): IntentResult | null {
  if (!value || typeof value !== 'object' || !['bank_address_update', 'unsupported', 'unclear'].includes(value.intent)
    || !(value.matchedJourneyId === null || value.matchedJourneyId === 'bank-address-update')
    || typeof value.confidence !== 'number' || value.confidence < 0 || value.confidence > 1
    || typeof value.requiresClarification !== 'boolean' || typeof value.response !== 'string' || !value.response.trim() || value.response.length > 500
    || !(value.clarificationQuestion === null || (typeof value.clarificationQuestion === 'string' && value.clarificationQuestion.length <= 300))) return null
  if (value.intent === 'bank_address_update') {
    if (value.matchedJourneyId !== 'bank-address-update') return null
    if (value.requiresClarification || value.confidence < 0.78) return { kind: 'clarification', question: value.clarificationQuestion || 'Do you mean updating the address linked to your bank account?', reason: 'AI confidence was below the safe journey-start threshold.' }
    return { kind: 'recognized', intent: 'bank-address-update', confidence: value.confidence, response: value.response.trim() }
  }
  if (value.matchedJourneyId !== null) return null
  if (value.intent === 'unsupported' && !value.requiresClarification) return { kind: 'unsupported', response: value.response, reason: 'AI identified a task outside the supported journey.' }
  return { kind: 'clarification', question: value.clarificationQuestion || value.response, reason: 'The request needs clarification.' }
}

export async function discoverInitialIntent(message: string, language: string, provider: Pick<AIProvider, 'discoverIntent'>): Promise<IntentDiscoveryResult> {
  const local = recognizeIntent(message)
  if (local.kind !== 'clarification') return { result: local, source: 'local' }
  try {
    const response = await provider.discoverIntent(message, language)
    const result = validateDiscoveredIntent(response)
    if (result) return { result, source: 'ai' }
  } catch { /* The deterministic clarification is the no-key and outage fallback. */ }
  return { result: local, source: 'fallback' }
}
