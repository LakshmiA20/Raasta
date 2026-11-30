import { createApiApp } from './app.mjs'
import { OpenAIProvider } from './openAIProvider.mjs'

const apiKey = process.env.OPENAI_API_KEY?.trim()
const timeoutMs = Number.parseInt(process.env.OPENAI_TIMEOUT_MS ?? '14000', 10)
const provider = apiKey ? new OpenAIProvider({
  apiKey,
  model: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  timeoutMs: Number.isFinite(timeoutMs) ? Math.min(Math.max(timeoutMs, 2000), 30000) : 14000,
}) : null
const port = Number.parseInt(process.env.PORT ?? '3000', 10)

createApiApp({ provider, apiKey }).listen(port, '0.0.0.0', () => {
  console.log(`Raasta API listening on port ${port}; AI ${provider ? 'configured' : 'using deterministic fallback mode'}.`)
})
