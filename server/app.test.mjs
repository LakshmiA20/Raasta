import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiApp, handleChatPayload, handleIntentPayload, handleTaskGenerationPayload, makeChatRateLimiter } from './app.mjs'
import { validateAIIntentOutput, validateAIOutput, validateAITaskOutput, validateChatRequest, validateTaskGenerationRequest } from './chatContract.mjs'
import { GroqProvider, TASK_INSTRUCTIONS } from './openAIProvider.mjs'

const makeJourney = () => ({
  id: 'journey-1',
  title: 'Update your bank address',
  description: 'Illustrative guidance.',
  status: 'active',
  currentStepId: 'step-1',
  currentStep: { id: 'step-1', title: 'Check address proof', description: 'Ask the bank.', status: 'current', instructions: [] },
  steps: [
    { id: 'step-1', title: 'Check address proof', description: 'Ask the bank.', status: 'current', instructions: [] },
    { id: 'step-2', title: 'Submit request', description: 'Use a bank channel.', status: 'upcoming', instructions: [] },
  ],
})
const makeRequest = (message = 'What does this step mean?') => ({
  message,
  context: { journey: makeJourney(), recentMessages: [], language: 'en-IN', interactionMode: 'typed' },
})
const makeIntentRequest = (message = 'I recently moved') => ({ message, language: 'en-IN' })
const makeTaskRequest = (message = 'I want to open a savings account in SBI.') => ({ message, language: 'en-IN' })
const makeGeneratedTask = (overrides = {}) => ({
  status: 'ready',
  task_title: 'Opening an SBI Savings Account',
  task_description: 'Prepare to apply and verify current requirements with SBI.',
  task_category: 'banking',
  original_user_request: 'I want to open a savings account in SBI.',
  checkpoints: [
    { title: 'Choose an account type', description: 'Compare the available account options.' },
    { title: 'Check current requirements', description: 'Confirm the latest requirements with SBI.' },
    { title: 'Prepare an application', description: 'Use SBI’s official application channel.' },
  ],
  clarification_question: null,
  ...overrides,
})

test('task generation validates requests and returns safe structured task drafts', async () => {
  let received
  const provider = { generateTask: async (message, language) => { received = { message, language }; return makeGeneratedTask() } }
  const result = await handleTaskGenerationPayload(makeTaskRequest(), { apiKey: 'configured', provider })
  assert.equal(result.status, 200)
  assert.equal(result.body.mode, 'ai')
  assert.equal(result.body.task.task_title, 'Opening an SBI Savings Account')
  assert.equal(result.body.task.original_user_request, makeTaskRequest().message)
  assert.equal(result.body.task.clarification_required, false)
  assert.equal(result.body.task.checkpoints.length, 3)
  assert.deepEqual(received, { message: makeTaskRequest().message, language: 'en-IN' })

  const missingProvider = await handleTaskGenerationPayload(makeTaskRequest(), { apiKey: '', provider: null })
  assert.equal(missingProvider.status, 503)
})

test('task generation asks for clarification and rejects unsafe or malformed requests and output', async () => {
  let called = false
  const provider = { generateTask: async () => { called = true; return makeGeneratedTask() } }
  assert.equal((await handleTaskGenerationPayload(makeTaskRequest('I need help applying.'), {
    apiKey: 'configured',
    provider: { generateTask: async (message) => makeGeneratedTask({
      status: 'clarification',
      task_title: '',
      task_description: '',
      checkpoints: [],
      clarification_question: 'Which application do you mean?',
      original_user_request: message,
    }) },
  })).body.task.clarification_required, true)
  assert.equal((await handleTaskGenerationPayload(makeTaskRequest('Update my Aadhaar address; number 123456789012'), { apiKey: 'configured', provider })).status, 422)
  assert.equal((await handleTaskGenerationPayload(makeTaskRequest(), { apiKey: 'configured', provider: { generateTask: async () => makeGeneratedTask({ task_category: 'invented' }) } })).status, 502)
  assert.equal((await handleTaskGenerationPayload({ ...makeTaskRequest(), language: 'xx' }, { apiKey: 'configured', provider })).status, 400)
  assert.equal(called, false)
})

test('task generation contract rejects mismatched or incomplete checkpoint plans', () => {
  assert.equal(validateAITaskOutput(makeGeneratedTask({ task_category: 'other' })).task_category, 'other')
  assert.equal(validateAITaskOutput(makeGeneratedTask({ checkpoints: [] })), null)
  assert.equal(validateAITaskOutput(makeGeneratedTask({ checkpoints: [{ title: 'One', description: 'Too few.' }] })), null)
  assert.ok(validateTaskGenerationRequest(makeTaskRequest('My password is secret')).sensitive)
  assert.equal(validateTaskGenerationRequest(makeTaskRequest('I want to update my Aadhaar address.')).error, undefined)
})

test('task generation endpoint is exposed through the Express API', async () => {
  const app = createApiApp({
    apiKey: 'configured',
    allowedOrigins: [],
    provider: { generateTask: async (message) => makeGeneratedTask({ original_user_request: message }) },
  })
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/tasks/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeTaskRequest()),
    })
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.equal(body.mode, 'ai')
    assert.equal(body.task.task_title, 'Opening an SBI Savings Account')
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})

test('initial intent endpoint handles missing key, validates supported output, and rejects malformed output', async () => {
  const missing = await handleIntentPayload(makeIntentRequest(), { apiKey: '', provider: null })
  assert.equal(missing.status, 503)
  const valid = await handleIntentPayload(makeIntentRequest(), { apiKey: 'configured', provider: { discoverIntent: async () => ({ intent: 'bank_address_update', matchedJourneyId: 'bank-address-update', confidence: 0.91, requiresClarification: false, clarificationQuestion: null, response: 'I can help.' }) } })
  assert.equal(valid.status, 200)
  assert.equal(valid.body.response.matchedJourneyId, 'bank-address-update')
  const invalid = await handleIntentPayload(makeIntentRequest(), { apiKey: 'configured', provider: { discoverIntent: async () => ({ intent: 'bank_address_update', matchedJourneyId: 'made-up', confidence: 0.99, requiresClarification: false, clarificationQuestion: null, response: 'Start' }) } })
  assert.equal(invalid.status, 502)
})

test('initial intent endpoint rejects empty, invalid language, and sensitive requests before provider call', async () => {
  let called = false
  const options = { apiKey: 'configured', provider: { discoverIntent: async () => { called = true } } }
  assert.equal((await handleIntentPayload(makeIntentRequest(''), options)).status, 400)
  assert.equal((await handleIntentPayload({ ...makeIntentRequest(), language: 'xx' }, options)).status, 400)
  assert.equal((await handleIntentPayload(makeIntentRequest('My PIN is 1234'), options)).status, 422)
  assert.equal(called, false)
})

test('intent output contract rejects mismatched journey IDs', () => {
  assert.equal(validateAIIntentOutput({ intent: 'unsupported', matchedJourneyId: 'bank-address-update', confidence: 1, requiresClarification: false, clarificationQuestion: null, response: 'No.' }), null)
})

test('chat request validation rejects empty, oversized, and invalid context', () => {
  assert.ok(validateChatRequest(makeRequest('')).error)
  assert.ok(validateChatRequest(makeRequest('x'.repeat(1601))).error)
  const badContext = makeRequest()
  badContext.context.journey.currentStepId = 'invented'
  assert.ok(validateChatRequest(badContext).error)
})

test('credential-related messages are blocked before reaching the provider', async () => {
  let providerCalled = false
  const result = await handleChatPayload(makeRequest('My PIN is 1234'), {
    apiKey: 'configured', provider: { interpret: async () => { providerCalled = true } },
  })
  assert.equal(result.status, 422)
  assert.equal(result.body.code, 'AI_SENSITIVE_INPUT')
  assert.equal(providerCalled, false)
})

test('named identity details are blocked before provider transmission', async () => {
  let providerCalled = false
  const result = await handleChatPayload(makeRequest('My Aadhaar number is 123456789012'), {
    apiKey: 'configured', provider: { interpret: async () => { providerCalled = true } },
  })
  assert.equal(result.status, 422)
  assert.equal(providerCalled, false)
})

test('backend keeps a valid response and drops an invented action step', () => {
  const output = validateAIOutput({
    message: 'Ask the bank to confirm its current process.',
    intent: 'action_suggestion',
    actionSuggestion: { type: 'complete_step', stepId: 'invented-step' },
  }, makeJourney())
  assert.equal(output.message, 'Ask the bank to confirm its current process.')
  assert.equal(output.actionSuggestion, null)
})


test('provider uses configurable model, structured output, and Groq chat completions', async () => {
  let request

  const client = {
    chat: {
      completions: {
        create: async (body) => {
          request = body
          return {
            choices: [{
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  message: 'Check with your bank.',
                  intent: 'question',
                  actionSuggestion: null
                })
              }
            }]
          }
        }
      }
    }
  }

  const provider = new GroqProvider({
    apiKey: 'test-only',
    model: 'test-model',
    client
  })

  const result = await provider.interpret(
    'What does this step mean?',
    {
      journey: makeJourney(),
      recentMessages: [],
      language: 'en-IN',
      interactionMode: 'typed'
    }
  )

  assert.equal(result.message, 'Check with your bank.')
  assert.equal(request.model, 'test-model')
  assert.equal(request.response_format.type, 'json_schema')
  assert.equal(request.response_format.json_schema.strict, true)
})



test('initial discovery provider requests strict structured output and rejects malformed JSON', async () => {
  let request

  const validIntent = {
    intent: 'bank_address_update',
    matchedJourneyId: 'bank-address-update',
    confidence: 0.9,
    requiresClarification: false,
    clarificationQuestion: null,
    response: 'I can guide you through that.'
  }

  const provider = new GroqProvider({
    apiKey: 'test-only',
    client: {
      chat: {
        completions: {
          create: async (body) => {
            request = body
            return {
              choices: [{
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(validIntent)
                }
              }]
            }
          }
        }
      }
    }
  })

  const result = await provider.discoverIntent(
    'My bank has my old address',
    'en-IN'
  )

  assert.equal(result.matchedJourneyId, 'bank-address-update')
  assert.equal(
    request.response_format.json_schema.name,
    'raasta_initial_intent'
  )
  assert.equal(request.response_format.json_schema.strict, true)

  provider.client = {
    chat: {
      completions: {
        create: async () => ({
          choices: [{
            finish_reason: 'stop',
            message: { content: '{broken' }
          }]
        })
      }
    }
  }

  await assert.rejects(
    provider.discoverIntent('I moved', 'en-IN'),
    { code: 'AI_INVALID_OUTPUT' }
  )
})

test('Groq generates a strict structured task plan without hardcoded titles', async () => {
  let request
  const taskOutput = makeGeneratedTask()
  const provider = new GroqProvider({
    apiKey: 'test-only',
    client: {
      chat: {
        completions: {
          create: async (body) => {
            request = body
            return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(taskOutput) } }] }
          },
        },
      },
    },
  })

  const result = await provider.generateTask(makeTaskRequest().message, 'en-IN')
  assert.equal(result.task_title, taskOutput.task_title)
  assert.equal(result.original_user_request, makeTaskRequest().message)
  assert.equal(result.checkpoints.length, 3)
  assert.equal(request.response_format.json_schema.name, 'raasta_task_generation')
  assert.equal(request.response_format.json_schema.strict, true)
  assert.match(request.messages[0].content, /do not assume every request is banking-related/i)
  assert.match(request.messages[0].content, /original_user_request exactly/i)
})


test('missing API key returns an explicit fallback response without calling a provider', async () => {
  const result = await handleChatPayload(makeRequest(), { apiKey: '', provider: { interpret: async () => { throw new Error('must not be called') } } })
  assert.equal(result.status, 503)
  assert.equal(result.body.code, 'AI_NOT_CONFIGURED')
})

test('valid API request returns structured AI response', async () => {
  const result = await handleChatPayload(makeRequest(), { apiKey: 'configured', provider: { interpret: async () => ({ message: 'Check with your bank.', intent: 'question', actionSuggestion: null }) } })
  assert.equal(result.status, 200)
  assert.equal(result.body.mode, 'ai')
  assert.equal(result.body.response.message, 'Check with your bank.')
})

test('latest follow-up and bounded conversation context reach the provider together', async () => {
  let received
  const request = makeRequest('What does that mean?')
  request.context.recentMessages = [{ role: 'raasta', text: 'Bring proof accepted by your bank.' }]
  const result = await handleChatPayload(request, {
    apiKey: 'configured', provider: { interpret: async (message, context) => {
      received = { message, context }
      return { message: 'Check which proof your bank accepts.', intent: 'explanation', actionSuggestion: null }
    } },
  })
  assert.equal(result.status, 200)
  assert.equal(received.message, 'What does that mean?')
  assert.equal(received.context.recentMessages[0].text, 'Bring proof accepted by your bank.')
  assert.equal(received.context.journey.currentStepId, 'step-1')
})

test('malformed provider output is rejected without returning provider content', async () => {
  const result = await handleChatPayload(makeRequest(), {
    apiKey: 'configured', provider: { interpret: async () => ({ message: '', intent: 'question', actionSuggestion: null }) },
  })
  assert.equal(result.status, 502)
  assert.equal(result.body.code, 'AI_INVALID_RESPONSE')
  assert.equal(JSON.stringify(result.body).includes('provider'), false)
})

test('provider rate limits and timeouts are returned without internal errors', async () => {
  for (const [providerError, status, code] of [
    [Object.assign(new Error('private provider detail'), { status: 429 }), 429, 'AI_RATE_LIMITED'],
    [Object.assign(new Error('private timeout detail'), { name: 'APIConnectionTimeoutError' }), 504, 'AI_TIMEOUT'],
  ]) {
    const result = await handleChatPayload(makeRequest(), { apiKey: 'configured', provider: { interpret: async () => { throw providerError } } })
    assert.equal(result.status, status)
    assert.equal(result.body.code, code)
    assert.equal(JSON.stringify(result.body).includes('private'), false)
  }
})

test('chat rate limiter rejects repeated requests and recovers after its window', () => {
  let time = 1000
  const middleware = makeChatRateLimiter({ limit: 2, windowMs: 5000, now: () => time })
  const request = { ip: 'test-client' }
  const response = {
    headers: {}, statusCode: 200,
    setHeader(name, value) { this.headers[name] = value },
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
  let accepted = 0
  const next = () => { accepted += 1 }
  middleware(request, response, next)
  middleware(request, response, next)
  middleware(request, response, next)
  assert.equal(accepted, 2)
  assert.equal(response.statusCode, 429)
  assert.equal(response.body.code, 'AI_RATE_LIMITED')
  assert.equal(response.headers['Retry-After'], '5')
  time += 5000
  middleware(request, response, next)
  assert.equal(accepted, 3)
})
