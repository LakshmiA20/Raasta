import express from 'express'
import { MAX_CONTEXT_BYTES, validateAIIntentOutput, validateAIOutput, validateAITaskOutput, validateChatRequest, validateIntentRequest, validateTaskGenerationRequest } from './chatContract.mjs'

const DEFAULT_ORIGINS = ['http://localhost:4173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://127.0.0.1:5173']

function makeCorsMiddleware(allowedOrigins) {
  const allowed = new Set(allowedOrigins)
  return (req, res, next) => {
    const origin = req.headers.origin
    if (origin) {
      if (!allowed.has(origin)) return res.status(403).json({ code: 'ORIGIN_NOT_ALLOWED', error: 'This app origin is not allowed.' })
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      res.setHeader('Access-Control-Max-Age', '600')
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  }
}

export function makeChatRateLimiter({ limit = 60, windowMs = 60_000, now = Date.now, maxClients = 2000 } = {}) {
  const clients = new Map()
  return (req, res, next) => {
    const time = now()
    const key = req.ip || req.socket?.remoteAddress || 'unknown'
    let entry = clients.get(key)
    if (!entry || entry.resetAt <= time) entry = { count: 0, resetAt: time + windowMs }
    if (entry.count >= limit) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - time) / 1000))))
      return res.status(429).json({ code: 'AI_RATE_LIMITED', error: 'Raasta AI is busy right now. Please try again shortly.' })
    }
    entry.count += 1
    clients.set(key, entry)
    if (clients.size > maxClients) {
      for (const [client, state] of clients) if (state.resetAt <= time) clients.delete(client)
      if (clients.size > maxClients) clients.delete(clients.keys().next().value)
    }
    return next()
  }
}

function safeProviderError(error) {
  if (error?.status === 429) return { status: 429, code: 'AI_RATE_LIMITED', error: 'Raasta AI is busy right now. Please try again shortly.' }
  if (error?.name?.toLowerCase().includes('timeout') || error?.code === 'ETIMEDOUT' || error?.code === 'AI_TIMEOUT') {
    return { status: 504, code: 'AI_TIMEOUT', error: 'Raasta AI took too long to respond.' }
  }
  if (error?.code?.startsWith('AI_INVALID') || error?.code === 'AI_OUTPUT_TRUNCATED' || error?.code === 'AI_EMPTY_OUTPUT') {
    return { status: 502, code: 'AI_INVALID_RESPONSE', error: 'Raasta AI returned a response that could not be safely used.' }
  }
  return { status: 502, code: 'AI_PROVIDER_ERROR', error: 'Raasta AI is temporarily unavailable.' }
}

export async function handleChatPayload(body, { provider = null, apiKey = process.env.GROQ_API_KEY } = {}) {
  const parsed = validateChatRequest(body)
  if (parsed.error) return { status: parsed.sensitive ? 422 : 400, body: { code: parsed.sensitive ? 'AI_SENSITIVE_INPUT' : 'INVALID_REQUEST', error: parsed.error } }
  if (!apiKey || !provider) {
    return { status: 503, body: { code: 'AI_NOT_CONFIGURED', error: 'AI is not configured. Use the labelled demo guidance fallback.' } }
  }

  try {
    const response = await provider.interpret(parsed.value.message, parsed.value.context)
    const validated = validateAIOutput(response, parsed.value.context.journey)
    if (!validated) return { status: 502, body: { code: 'AI_INVALID_RESPONSE', error: 'Raasta AI returned a response that could not be safely used.' } }
    return { status: 200, body: { mode: 'ai', response: validated } }
    } catch (error) {
    console.error('[Raasta AI] Chat provider failure:', {
  name: error?.name,
  code: error?.code,
  status: error?.status,
  message: error?.message,
  errorBodyKeys:
    error?.error && typeof error.error === 'object'
      ? Object.keys(error.error)
      : [],
  providerCode: error?.error?.code,
  providerType: error?.error?.type,
  failedGenerationPresent:
    typeof error?.error?.failed_generation === 'string',
  failedGenerationLength:
    typeof error?.error?.failed_generation === 'string'
      ? error.error.failed_generation.length
      : undefined,
  requestId: error?.request_id,
  failedGeneration:
    error?.error?.failed_generation
})
    const failure = safeProviderError(error)

    return {
      status: failure.status,
      body: {
        code: failure.code,
        error: failure.error
      }
    }
  }
}

export async function handleIntentPayload(body, { provider = null, apiKey = process.env.GROQ_API_KEY

} = {}) {
  const parsed = validateIntentRequest(body)
  if (parsed.error) return { status: parsed.sensitive ? 422 : 400, body: { code: parsed.sensitive ? 'AI_SENSITIVE_INPUT' : 'INVALID_REQUEST', error: parsed.error } }
  if (!apiKey || !provider) return { status: 503, body: { code: 'AI_NOT_CONFIGURED', error: 'AI is not configured. Using local intent clarification.' } }
  try {
    const output = validateAIIntentOutput(await provider.discoverIntent(parsed.value.message, parsed.value.language))
    if (!output) return { status: 502, body: { code: 'AI_INVALID_RESPONSE', error: 'Raasta AI returned an intent that could not be safely used.' } }
    return { status: 200, body: { mode: 'ai', response: output } }
  } catch (error) {
    const failure = safeProviderError(error)
    return { status: failure.status, body: { code: failure.code, error: failure.error } }
  }
}

export async function handleTaskGenerationPayload(body, { provider = null, apiKey = process.env.GROQ_API_KEY } = {}) {
  const parsed = validateTaskGenerationRequest(body)
  if (parsed.error) return { status: parsed.sensitive ? 422 : 400, body: { code: parsed.sensitive ? 'AI_SENSITIVE_INPUT' : 'INVALID_REQUEST', error: parsed.error } }
  if (!apiKey || !provider) return { status: 503, body: { code: 'AI_NOT_CONFIGURED', error: 'Task generation is unavailable right now. Try the supported bank address guide or try again later.' } }

  try {
    const output = validateAITaskOutput(await provider.generateTask(parsed.value.message, parsed.value.language))
    if (!output) return { status: 502, body: { code: 'AI_INVALID_RESPONSE', error: 'Raasta could not safely use the generated task plan. Please rephrase and try again.' } }
    return {
      status: 200,
      body: {
        mode: 'ai',
        task: {
          ...output,
          original_user_request: parsed.value.message,
          clarification_required: output.status === 'clarification',
        },
      },
    }
  } catch (error) {
    const failure = safeProviderError(error)
    return { status: failure.status, body: { code: failure.code, error: failure.error } }
  }
}

export function createApiApp({ provider = null, apiKey = process.env.GROQ_API_KEY, allowedOrigins = process.env.ALLOWED_ORIGINS } = {}) {
  const app = express()
  const originList = Array.isArray(allowedOrigins)
    ? allowedOrigins
    : typeof allowedOrigins === 'string' && allowedOrigins.trim()
      ? allowedOrigins.split(',').map((origin) => origin.trim()).filter(Boolean)
      : DEFAULT_ORIGINS

  app.disable('x-powered-by')
  app.use(makeCorsMiddleware(originList))
  app.use(express.json({ limit: `${MAX_CONTEXT_BYTES}b`, strict: true }))

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', aiConfigured: Boolean(apiKey && provider) }))

  const rateLimit = makeChatRateLimiter()
  app.post('/api/chat', rateLimit, async (req, res) => {
    const result = await handleChatPayload(req.body, { provider, apiKey })
    return res.status(result.status).json(result.body)
  })
  app.post('/api/intent', rateLimit, async (req, res) => {
    const result = await handleIntentPayload(req.body, { provider, apiKey })
    return res.status(result.status).json(result.body)
  })
  app.post('/api/tasks/generate', rateLimit, async (req, res) => {
    const result = await handleTaskGenerationPayload(req.body, { provider, apiKey })
    return res.status(result.status).json(result.body)
  })

  app.use((error, _req, res, _next) => {
    const status = error?.type === 'entity.too.large' ? 413 : 400
    const code = status === 413 ? 'REQUEST_TOO_LARGE' : 'INVALID_JSON'
    return res.status(status).json({ code, error: status === 413 ? 'Request context is too large.' : 'Request body must be valid JSON.' })
  })

  return app
}

export { safeProviderError }
