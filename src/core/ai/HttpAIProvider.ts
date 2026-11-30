import type { AIConversationContext, AIJourneyIntentResponse, AIProvider, AIResponse } from './AIProvider'
import { validateAIResponse } from './responseValidation'
import { validateTaskDraft } from './taskGeneration'

export class AIProviderError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'AIProviderError'
  }
}

const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export class HttpAIProvider implements AIProvider {
  async generateTask(message: string, language: string) {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 24_000)
    try {
      const response = await fetch(`${apiBase}/api/tasks/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, language }),
        signal: controller.signal,
      })
      const body = await response.json().catch(() => null) as { mode?: string; task?: unknown; code?: string; error?: string } | null
      if (!response.ok || body?.mode !== 'ai') {
        throw new AIProviderError(body?.code ?? 'AI_UNAVAILABLE', typeof body?.error === 'string' ? body.error.slice(0, 180) : 'AI service is unavailable.')
      }
      const task = validateTaskDraft(body.task, message)
      if (!task) throw new AIProviderError('AI_INVALID_RESPONSE', 'AI returned a task plan that Raasta could not safely use.')
      return task
    } catch (error) {
      if (error instanceof AIProviderError) throw error
      if (controller.signal.aborted) throw new AIProviderError('AI_TIMEOUT', 'AI took too long to prepare this task.')
      throw new AIProviderError('AI_UNAVAILABLE', 'AI could not be reached.')
    } finally {
      window.clearTimeout(timer)
    }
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
