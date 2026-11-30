
import { createApiApp } from './app.mjs'
import { GroqProvider } from './openAIProvider.mjs'

const apiKey = process.env.GROQ_API_KEY?.trim()

const timeoutMs = Number.parseInt(
  process.env.GROQ_TIMEOUT_MS ?? '14000',
  10
)

const provider = apiKey
  ? new GroqProvider({
      apiKey,
      model: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b',
      timeoutMs: Number.isFinite(timeoutMs)
        ? Math.min(Math.max(timeoutMs, 2000), 30000)
        : 14000,
      goalMaxCompletionTokens: process.env.GROQ_GOAL_MAX_COMPLETION_TOKENS,
    })
  : null

const port = Number.parseInt(process.env.PORT ?? '3000', 10)

createApiApp({ provider, apiKey }).listen(port, '0.0.0.0', () => {
  console.log(
    `Raasta API listening on port ${port}; AI ${
      provider ? 'configured with Groq' : 'using deterministic fallback mode'
    }.`
  )
})
