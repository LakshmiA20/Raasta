import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createApiApp, handleChatPayload, handleGoalPayload, handleIntentPayload, makeChatRateLimiter } from './app.mjs'
import { validateAIGoalOutput, validateAIIntentOutput, validateAIOutput, validateChatRequest } from './chatContract.mjs'
import { GroqProvider, normalizeGoalCompletionTokens } from './openAIProvider.mjs'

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
const makeGoalRequest = (message = 'I want to apply for a passport') => ({ message, language: 'en-IN' })
const makePassportPlan = () => ({
  kind: 'journey', goal: 'Apply for a passport', category: 'passport-application', title: 'Passport application',
  description: 'An illustrative guide to prepare for the application.', jurisdiction: null, confidence: 0.9,
  response: 'Here is an illustrative plan. Verify current requirements with the official authority.', groundingStatus: 'illustrative',
  warnings: [], steps: [
    { title: 'Check current process', description: 'Review the authority instructions.', instructions: ['Use the official authority website.'], documents: [], prerequisites: [], warnings: [] },
    { title: 'Prepare the application', description: 'Follow the verified instructions.', instructions: ['Confirm the current accepted items before applying.'], documents: [], prerequisites: [], warnings: [] },
  ],
})
const wrapGoalResult = (value) => {
  const { kind: responseType, ...payload } = value
  return { result: { ...payload, responseType } }
}

test('goal endpoint validates generated journeys and provides explicit no-key fallback', async () => {
  const missing = await handleGoalPayload(makeGoalRequest(), { apiKey: '', provider: null })
  assert.equal(missing.status, 503)
  const valid = await handleGoalPayload(makeGoalRequest(), { apiKey: 'configured', provider: { understandGoal: async () => makePassportPlan() } })
  assert.equal(valid.status, 200)
  assert.equal(valid.body.response.kind, 'journey')
  assert.equal((await handleGoalPayload(makeGoalRequest(), { apiKey: 'configured', provider: { understandGoal: async () => ({ ...makePassportPlan(), steps: [] }) } })).status, 502)
})

test('goal endpoint rejects credential content and malformed requests before provider call', async () => {
  let called = false
  const options = { apiKey: 'configured', provider: { understandGoal: async () => { called = true; return makePassportPlan() } } }
  assert.equal((await handleGoalPayload(makeGoalRequest(''), options)).status, 400)
  assert.equal((await handleGoalPayload(makeGoalRequest('My PIN is 1234'), options)).status, 422)
  assert.equal((await handleGoalPayload({ ...makeGoalRequest(), language: 'xx' }, options)).status, 400)
  assert.equal(called, false)
})

test('goal contract requires a non-empty actionable bounded plan', () => {
  assert.ok(validateAIGoalOutput(makePassportPlan()))
  assert.equal(validateAIGoalOutput({ ...makePassportPlan(), steps: Array(9).fill(makePassportPlan().steps[0]) }), null)
  assert.equal(validateAIGoalOutput({ ...makePassportPlan(), steps: [{ ...makePassportPlan().steps[0], instructions: [] }, makePassportPlan().steps[1]] }), null)
  assert.equal(validateAIGoalOutput({ ...makePassportPlan(), confidence: 1.1 }), null)
  const injectedIds = makePassportPlan()
  injectedIds.steps[0].id = 'model-made-id'
  assert.equal(validateAIGoalOutput(injectedIds), null)
  assert.equal(validateAIGoalOutput({ ...makePassportPlan(), sources: [{ label: 'fake source', url: 'https://example.test' }] }), null)
  const falseClaim = makePassportPlan()
  falseClaim.response = 'You are eligible and guaranteed approval.'
  assert.equal(validateAIGoalOutput(falseClaim), null)
})

test('informational, clarification, and unsupported contracts omit journey-only fields', async () => {
  const cases = [
    { kind: 'answer', response: 'Address proof supports where you live; identity proof supports who you are.', groundingStatus: 'unverified', context: null },
    { kind: 'clarification', response: 'Which authority do you mean?', clarificationQuestion: 'Which authority do you mean?', groundingStatus: 'unverified' },
    { kind: 'unsupported', response: 'I can only guide administrative procedures.', groundingStatus: 'unverified' },
  ]
  for (const response of cases) {
    assert.deepEqual(validateAIGoalOutput(response), response)
    const result = await handleGoalPayload(makeGoalRequest(), { apiKey: 'configured', provider: { understandGoal: async () => response } })
    assert.equal(result.status, 200)
    assert.deepEqual(result.body.response, response)
  }
  assert.equal(validateAIGoalOutput({ kind: 'answer', response: 'x', groundingStatus: 'unverified', context: null, steps: [] }), null)
})

test('HTTP integration serves health, chat, goal, invalid request, and provider failure responses', async (t) => {
  const app = createApiApp({
    apiKey: 'test-only',
    allowedOrigins: [],
    provider: {
      interpret: async (message) => {
        if (message === 'provider-failure') throw new Error('private detail')
        return { message: 'Confirm the accepted proof with your bank.', intent: 'question', actionSuggestion: null }
      },
      understandGoal: async () => ({ kind: 'answer', response: 'Address proof indicates where someone lives.', groundingStatus: 'unverified', context: null }),
    },
  })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())))
  const base = `http://127.0.0.1:${server.address().port}`

  const health = await fetch(`${base}/api/health`)
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { status: 'ok', aiConfigured: true })

  const chat = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(makeRequest()) })
  assert.equal(chat.status, 200)
  assert.equal((await chat.json()).response.message, 'Confirm the accepted proof with your bank.')

  const goal = await fetch(`${base}/api/goal`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'What is address proof?', language: 'en-IN' }) })
  assert.equal(goal.status, 200)
  assert.equal((await goal.json()).response.kind, 'answer')

  const invalid = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(makeRequest('')) })
  assert.equal(invalid.status, 400)
  assert.equal((await invalid.json()).code, 'INVALID_REQUEST')

  const failed = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(makeRequest('provider-failure')) })
  assert.equal(failed.status, 502)
  assert.equal((await failed.json()).code, 'AI_PROVIDER_ERROR')
})

test('HTTP app starts and reports unavailable AI without a key', async (t) => {
  const server = createApiApp({ apiKey: '', provider: null, allowedOrigins: [] }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())))
  const base = `http://127.0.0.1:${server.address().port}`
  const health = await fetch(`${base}/api/health`)
  assert.deepEqual(await health.json(), { status: 'ok', aiConfigured: false })
  const chat = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(makeRequest()) })
  assert.equal(chat.status, 503)
  assert.equal((await chat.json()).code, 'AI_NOT_CONFIGURED')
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

test('Groq goal understanding requests strict bounded output and validates it', async () => {
  let request
  const provider = new GroqProvider({
    apiKey: 'test-only',
    client: { chat: { completions: { create: async (body) => {
      request = body
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(wrapGoalResult(makePassportPlan())) } }] }
    } } } },
  })
  const result = await provider.understandGoal('I want a passport', 'en-IN')
  assert.equal(result.kind, 'journey')
  assert.equal(request.response_format.json_schema.name, 'raasta_goal_understanding')
  assert.equal(request.response_format.json_schema.strict, true)
  assert.equal(request.max_completion_tokens, 5000)
  assert.equal(request.response_format.json_schema.schema.type, 'object')
  assert.equal(request.response_format.json_schema.schema.properties.result.anyOf.length, 4)
})

test('goal completion token budget is bounded and truncation retries once with a larger budget', async () => {
  const requests = []
  let attempts = 0
  const provider = new GroqProvider({
    apiKey: 'test-only',
    goalMaxCompletionTokens: 4000,
    client: { chat: { completions: { create: async (body) => {
      requests.push(body)
      attempts += 1
      if (attempts === 1) throw Object.assign(new Error('max completion tokens reached before generating a valid document; output was truncated'), { status: 400, code: 'json_validate_failed' })
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(wrapGoalResult(makePassportPlan())) } }] }
    } } } },
  })
  const result = await provider.understandGoal('I want to apply for a passport', 'en-IN')
  assert.equal(result.kind, 'journey')
  assert.deepEqual(requests.map((request) => request.max_completion_tokens), [4000, 5000])
  assert.equal(attempts, 2)

  let jsonFailureCalls = 0
  const structuredFailureProvider = new GroqProvider({
    apiKey: 'test-only', goalMaxCompletionTokens: 4000,
    client: { chat: { completions: { create: async () => {
      jsonFailureCalls += 1
      if (jsonFailureCalls === 1) throw Object.assign(new Error('Failed to generate JSON. Please adjust your prompt.'), { status: 400, code: 'json_validate_failed' })
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(wrapGoalResult(makePassportPlan())) } }] }
    } } } },
  })
  assert.equal((await structuredFailureProvider.understandGoal('I want a passport', 'en-IN')).kind, 'journey')
  assert.equal(jsonFailureCalls, 2)

  const finishReasons = []
  let lengthCalls = 0
  const finishReasonProvider = new GroqProvider({
    apiKey: 'test-only', goalMaxCompletionTokens: 4000,
    client: { chat: { completions: { create: async (body) => {
      finishReasons.push(body.max_completion_tokens)
      lengthCalls += 1
      return lengthCalls === 1
        ? { choices: [{ finish_reason: 'length', message: { content: '{"truncated":' } }] }
        : { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(wrapGoalResult(makePassportPlan())) } }] }
    } } } },
  })
  assert.equal((await finishReasonProvider.understandGoal('I want a passport', 'en-IN')).kind, 'journey')
  assert.deepEqual(finishReasons, [4000, 5000])

  let invalidOutputCalls = 0
  const invalidOutputProvider = new GroqProvider({
    apiKey: 'test-only', goalMaxCompletionTokens: 4000,
    client: { chat: { completions: { create: async () => {
      invalidOutputCalls += 1
      const plan = makePassportPlan()
      if (invalidOutputCalls === 1) plan.steps[0].instructions = []
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(wrapGoalResult(plan)) } }] }
    } } } },
  })
  assert.equal((await invalidOutputProvider.understandGoal('I want a passport', 'en-IN')).kind, 'journey')
  assert.equal(invalidOutputCalls, 2)

  const retryFailure = new GroqProvider({
    apiKey: 'test-only', goalMaxCompletionTokens: 4000,
    client: { chat: { completions: { create: async () => { throw Object.assign(new Error('max completion tokens reached; response truncated'), { status: 400, code: 'json_validate_failed' }) } } } },
  })
  await assert.rejects(retryFailure.understandGoal('I want a passport', 'en-IN'), { code: 'AI_OUTPUT_TRUNCATED' })
  assert.equal(normalizeGoalCompletionTokens(undefined), 5000)
  assert.equal(normalizeGoalCompletionTokens('bad'), 5000)
  assert.equal(normalizeGoalCompletionTokens(300), 1024)
  assert.equal(normalizeGoalCompletionTokens(9000), 6000)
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
