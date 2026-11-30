import type { AIConversationContext, AIJourneyIntentResponse, AIProvider, AIResponse, GoalUnderstandingResponse } from './AIProvider'
import { validateAIResponse } from './responseValidation'
import { validateGoalResponse } from './goalValidation'

export class AIProviderError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'AIProviderError'
  }
}

const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export class HttpAIProvider implements AIProvider {
  async understandGoal(message: string, language: string, currentJourney?: AIConversationContext): Promise<GoalUnderstandingResponse> {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 20_000)
    try {
      const response = await fetch(`${apiBase}/api/goal`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, language, context: currentJourney }), signal: controller.signal,
      })
      const body = await response.json().catch(() => null) as { mode?: string; response?: unknown; code?: string; error?: string } | null
      if (!response.ok || body?.mode !== 'ai') throw new AIProviderError(body?.code ?? 'AI_UNAVAILABLE', typeof body?.error === 'string' ? body.error.slice(0, 180) : 'AI service is unavailable.')
      const parsed = validateGoalResponse(body.response)
      if (!parsed) throw new AIProviderError('AI_INVALID_RESPONSE', 'AI returned a goal response Raasta could not use.')
      return parsed
    } catch (error) {
      if (error instanceof AIProviderError) throw error
      if (controller.signal.aborted) throw new AIProviderError('AI_TIMEOUT', 'AI took too long to understand the goal.')
      throw new AIProviderError('AI_UNAVAILABLE', 'AI could not be reached.')
    } finally { window.clearTimeout(timer) }
  }

  async discoverIntent(message: string, language: string): Promise<AIJourneyIntentResponse> {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 16_000)
    try {
      const response = await fetch(`${apiBase}/api/intent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, language }), signal: controller.signal })
      const body = await response.json().catch(() => null) as { mode?: string; response?: unknown; code?: string; error?: string } | null
      if (!response.ok || body?.mode !== 'ai') throw new AIProviderError(body?.code ?? 'AI_UNAVAILABLE', typeof body?.error === 'string' ? body.error.slice(0, 180) : 'AI service is unavailable.')
      const item = body.response as Record<string, unknown> | null
      if (!item || !['bank_address_update', 'unsupported', 'unclear'].includes(String(item.intent))
        || !(item.matchedJourneyId === null || item.matchedJourneyId === 'bank-address-update')
        || typeof item.confidence !== 'number' || item.confidence < 0 || item.confidence > 1
        || typeof item.requiresClarification !== 'boolean'
        || !(item.clarificationQuestion === null || (typeof item.clarificationQuestion === 'string' && item.clarificationQuestion.length <= 300))
        || typeof item.response !== 'string' || item.response.length < 1 || item.response.length > 500) throw new AIProviderError('AI_INVALID_RESPONSE', 'AI returned an invalid intent response.')
      return item as unknown as AIJourneyIntentResponse
    } catch (error) {
      if (error instanceof AIProviderError) throw error
      if (controller.signal.aborted) throw new AIProviderError('AI_TIMEOUT', 'AI took too long to respond.')
      throw new AIProviderError('AI_UNAVAILABLE', 'AI could not be reached.')
    } finally { window.clearTimeout(timer) }
  }

  async interpret(message: string, context: AIConversationContext): Promise<AIResponse> {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 16_000)
    try {
      const response = await fetch(`${apiBase}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, context }),
        signal: controller.signal,
      })
      const body = await response.json().catch(() => null) as { mode?: string; response?: unknown; code?: string; error?: string } | null
      if (!response.ok || body?.mode !== 'ai') {
        const message = typeof body?.error === 'string' ? body.error.slice(0, 180) : 'AI service is unavailable.'
        throw new AIProviderError(body?.code ?? 'AI_UNAVAILABLE', message)
      }
      const parsed = validateAIResponse(body.response, context.journey)
      if (!parsed) throw new AIProviderError('AI_INVALID_RESPONSE', 'AI returned a response Raasta could not use.')
      return parsed
    } catch (error) {
      if (error instanceof AIProviderError) throw error
      if (controller.signal.aborted) throw new AIProviderError('AI_TIMEOUT', 'AI took too long to respond.')
      throw new AIProviderError('AI_UNAVAILABLE', 'AI could not be reached.')
    } finally {
      window.clearTimeout(timer)
    }
  }
}
