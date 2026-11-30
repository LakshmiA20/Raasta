import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiApp, handleChatPayload, handleIntentPayload, handleTaskGenerationPayload, makeChatRateLimiter } from './app.mjs'
import { validateAIIntentOutput, validateAIOutput, validateAITaskChatOutput, validateAITaskOutput, validateChatRequest, validateTaskGenerationRequest } from './chatContract.mjs'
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
const makeTaskChatRequest = (message = 'What documents do I need?') => ({
  message,
  context: {
    type: 'task',
    taskId: 'task-1',
    title: 'Open an SBI savings account',
    description: 'Prepare an application and verify current requirements with SBI.',
    category: 'banking',
    originalUserRequest: 'Help me open an SBI savings account.',
    checkpoints: [
      { id: 'check-1', title: 'Understand eligibility', description: 'Confirm the current criteria.', completed: true },
      { id: 'check-2', title: 'Gather required documents', description: 'Check the current accepted documents.', completed: false },
      { id: 'check-3', title: 'Complete the application', description: 'Use SBI’s official application channel.', completed: false },
    ],
    recentMessages: [{ taskId: 'task-1', role: 'assistant', text: 'The first checkpoint is complete.' }],
    language: 'en-IN',
    interactionMode: 'typed',
  },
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

test('task generation rejects sensitive values in all user-visible generated plan fields', async () => {
  const unsafePlans = [
    makeGeneratedTask({ task_title: 'My password is unsafe-secret' }),
    makeGeneratedTask({ task_description: 'The account number is 123456789012.' }),
    makeGeneratedTask({
      checkpoints: [{ title: 'My Aadhaar number is 123456789012', description: 'Check the official source.' }, ...makeGeneratedTask().checkpoints.slice(1)],
    }),
    makeGeneratedTask({
      checkpoints: [{ ...makeGeneratedTask().checkpoints[0], description: 'Your OTP: 123456' }, ...makeGeneratedTask().checkpoints.slice(1)],
    }),
    makeGeneratedTask({
      checkpoints: [{ ...makeGeneratedTask().checkpoints[0], title: 'Reference 123456789012' }, ...makeGeneratedTask().checkpoints.slice(1)],
    }),
  ]

  for (const plan of unsafePlans) assert.equal(validateAITaskOutput(plan), null)

  const rejected = await handleTaskGenerationPayload(makeTaskRequest(), {
    apiKey: 'configured',
    provider: { generateTask: async () => unsafePlans[0] },
  })
  assert.equal(rejected.status, 502)
  assert.equal(rejected.body.code, 'AI_INVALID_RESPONSE')
  assert.doesNotMatch(rejected.body.error, /unsafe-secret/)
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

test('task chat validation requires a distinct task context and consistent checkpoint/message IDs', () => {
  const request = makeTaskChatRequest()
  const parsed = validateChatRequest(request)
  assert.equal(parsed.error, undefined)
  assert.equal(parsed.value.context.type, 'task')
  assert.equal(parsed.value.context.originalUserRequest, request.context.originalUserRequest)

  const mismatchedMessage = makeTaskChatRequest()
  mismatchedMessage.context.recentMessages[0].taskId = 'another-task'
  assert.ok(validateChatRequest(mismatchedMessage).error)

  const invalidCheckpoint = makeTaskChatRequest()
  invalidCheckpoint.context.checkpoints[1].completed = 'pending'
  assert.ok(validateChatRequest(invalidCheckpoint).error)
})

test('task chat forwards request, checkpoint state, and only safe bounded task history', async () => {
  let received
  const request = makeTaskChatRequest('I am stuck on the second step.')
  request.context.recentMessages.push(
    { taskId: 'task-1', role: 'user', text: 'My password is secret.' },
    { taskId: 'task-1', role: 'user', text: 'Reference 12345678' },
  )
  const result = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: {
      interpret: async (message, context) => {
        received = { message, context }
        return { message: 'The second checkpoint is to gather the documents accepted by SBI.', intent: 'explanation', actionSuggestion: null }
      },
    },
  })

  assert.equal(result.status, 200)
  assert.equal(received.message, 'I am stuck on the second step.')
  assert.equal(received.context.type, 'task')
  assert.equal(received.context.originalUserRequest, request.context.originalUserRequest)
  assert.equal(received.context.checkpoints[0].completed, true)
  assert.equal(received.context.checkpoints[1].completed, false)
  assert.deepEqual(received.context.progress, { completed: 1, total: 3, percentage: 33 })
  assert.equal(received.context.nextPendingCheckpoint.id, 'check-2')
  assert.equal(received.context.referencedCheckpoint.id, 'check-2')
  assert.equal(received.context.recentMessages.length, 2)
  assert.equal(received.context.recentMessages.some(({ text }) => /password|secret/i.test(text)), false)
  assert.match(received.context.recentMessages[1].text, /\[redacted number\]/)
})

test('task chat rejects sensitive current/context data and action mutations', async () => {
  let called = false
  const provider = { interpret: async () => { called = true; return { message: 'Answer', intent: 'question', actionSuggestion: null } } }
  const sensitiveMessage = await handleChatPayload(makeTaskChatRequest('My PAN is ABCDE1234F.'), { apiKey: 'configured', provider })
  assert.equal(sensitiveMessage.status, 422)
  const sensitiveContext = makeTaskChatRequest()
  sensitiveContext.context.originalUserRequest = 'My PAN is ABCDE1234F.'
  assert.equal((await handleChatPayload(sensitiveContext, { apiKey: 'configured', provider })).status, 422)
  assert.equal(called, false)

  const actionResult = await handleChatPayload(makeTaskChatRequest(), {
    apiKey: 'configured',
    provider: { interpret: async () => ({ message: 'I marked it complete.', intent: 'action_suggestion', actionSuggestion: { type: 'complete_step', stepId: 'check-2' } }) },
  })
  assert.equal(actionResult.status, 502)
  assert.equal(actionResult.body.code, 'AI_INVALID_RESPONSE')
})

test('task chat filters disclosed history and rejects sensitive task context before provider use', async () => {
  let received
  const request = makeTaskChatRequest()
  request.context.recentMessages = [
    { taskId: 'task-1', role: 'user', text: 'My OTP is 123456.' },
    { taskId: 'task-1', role: 'user', text: 'My password is unsafe-secret.' },
    { taskId: 'task-1', role: 'user', text: 'My Aadhaar number is 123456789012.' },
    { taskId: 'task-1', role: 'user', text: 'My PAN is ABCDE1234F.' },
    { taskId: 'task-1', role: 'user', text: 'Can I use my PAN card for this?' },
  ]
  const result = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: { interpret: async (_message, context) => {
      received = context
      return { message: 'A PAN card may be relevant; verify requirements through the official source.', intent: 'explanation', actionSuggestion: null }
    } },
  })

  assert.equal(result.status, 200)
  assert.deepEqual(received.recentMessages.map(({ text }) => text), ['Can I use my PAN card for this?'])

  for (const [field, value] of [
    ['title', 'My password is unsafe-secret.'],
    ['description', 'My OTP is 123456.'],
    ['originalUserRequest', 'My Aadhaar number is 123456789012.'],
    ['checkpoint-title', 'My PAN is ABCDE1234F.'],
  ]) {
    const unsafe = makeTaskChatRequest()
    if (field === 'checkpoint-title') unsafe.context.checkpoints[0].title = value
    else unsafe.context[field] = value
    let called = false
    const blocked = await handleChatPayload(unsafe, {
      apiKey: 'configured',
      provider: { interpret: async () => { called = true; return { message: 'No.', intent: 'general', actionSuggestion: null } } },
    })
    assert.equal(blocked.status, 422, field)
    assert.equal(called, false, field)
  }
})

test('task chat redacts long numbers in the message, task context, and retained history before provider use', async () => {
  let received
  const request = makeTaskChatRequest('The reference is 123456789012.')
  request.context.description = 'Reference 987654321098.'
  request.context.originalUserRequest = 'Please help with reference 112233445566.'
  request.context.checkpoints[0].title = 'Reference 998877665544'
  request.context.recentMessages = [
    { taskId: 'task-1', role: 'user', text: 'Earlier reference 887766554433.' },
  ]
  const result = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: { interpret: async (message, context) => {
      received = { message, context }
      return { message: 'Check the official source.', intent: 'explanation', actionSuggestion: null }
    } },
  })

  assert.equal(result.status, 200)
  assert.equal(received.message, 'The reference is [redacted number].')
  assert.equal(received.context.description, 'Reference [redacted number].')
  assert.equal(received.context.originalUserRequest, 'Please help with reference [redacted number].')
  assert.equal(received.context.checkpoints[0].title, 'Reference [redacted number]')
  assert.equal(received.context.recentMessages[0].text, 'Earlier reference [redacted number].')
  assert.doesNotMatch(JSON.stringify(received), /\d{8,}/)
})

test('task chat rejects sensitive generated responses and permits legitimate identity-topic questions', async () => {
  for (const message of [
    'Your OTP is 123456.',
    'Your password is unsafe-secret.',
    'Your credentials: unsafe-secret.',
    'Your Aadhaar number is 123456789012.',
    'Your PAN is ABCDE1234F.',
    'ABCDE1234F is the PAN identifier.',
    'The reference is 123456789012.',
  ]) {
    const rejected = await handleChatPayload(makeTaskChatRequest(), {
      apiKey: 'configured',
      provider: { interpret: async () => ({ message, intent: 'explanation', actionSuggestion: null }) },
    })
    assert.equal(rejected.status, 502, message)
    assert.equal(rejected.body.code, 'AI_INVALID_RESPONSE', message)
    assert.equal(JSON.stringify(rejected.body).includes(message), false)
  }

  const questions = [
    'How do I update an Aadhaar address?',
    'Can I use a PAN card for this task?',
    'Where should I enter an OTP?',
    'What if I forgot my password?',
    'How can I protect my PIN and credentials?',
  ]
  for (const message of questions) {
    let received
    const result = await handleChatPayload(makeTaskChatRequest(message), {
      apiKey: 'configured',
      provider: { interpret: async (input) => {
        received = input
        return { message: 'Confirm identity-document requirements through the official source.', intent: 'explanation', actionSuggestion: null }
      } },
    })
    assert.equal(result.status, 200, message)
    assert.equal(received, message)
  }
})

test('Groq task chat uses task-scoped context and a non-mutating structured response', async () => {
  let request
  const provider = new GroqProvider({
    apiKey: 'test-only',
    client: {
      chat: {
        completions: {
          create: async (body) => {
            request = body
            return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({
              message: 'Start with the documents listed in the second checkpoint, then confirm current requirements with SBI.',
              intent: 'explanation',
              actionSuggestion: null,
            }) } }] }
          },
        },
      },
    },
  })
  const context = makeTaskChatRequest().context
  context.progress = { completed: 1, total: 3, percentage: 33 }
  context.nextPendingCheckpoint = context.checkpoints[1]
  context.referencedCheckpoint = null
  const result = await provider.interpret('What should I do next?', context)
  const promptInput = JSON.parse(request.messages[1].content)

  assert.equal(result.actionSuggestion, null)
  assert.equal(request.response_format.json_schema.name, 'raasta_task_conversation')
  assert.equal(request.response_format.json_schema.strict, true)
  assert.match(request.messages[0].content, /do not treat it as a new task-generation request/i)
  assert.equal(promptInput.task.originalUserRequest, context.originalUserRequest)
  assert.equal(promptInput.task.checkpoints[0].completed, true)
  assert.equal(promptInput.task.checkpoints[1].completed, false)
  assert.deepEqual(promptInput.task.progress, context.progress)
  assert.equal(promptInput.task.nextPendingCheckpoint.id, 'check-2')
  assert.match(request.messages[0].content, /first pending checkpoint/i)
  assert.equal(promptInput.latestUserMessage, 'What should I do next?')
})

test('task chat recomputes current next-step and ordinal guidance from the submitted checkpoint snapshot', async () => {
  const request = makeTaskChatRequest('What does the last step mean?')
  request.context.checkpoints[0].completed = true
  request.context.checkpoints[1].completed = true
  request.context.progress = { completed: 0, total: 3, percentage: 0 }
  request.context.nextPendingCheckpoint = request.context.checkpoints[0]
  request.context.referencedCheckpoint = request.context.checkpoints[0]
  let received
  const result = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: { interpret: async (_message, context) => {
      received = context
      return { message: 'The last checkpoint is to use the official application channel.', intent: 'explanation', actionSuggestion: null }
    } },
  })

  assert.equal(result.status, 200)
  assert.deepEqual(received.progress, { completed: 2, total: 3, percentage: 67 })
  assert.equal(received.nextPendingCheckpoint.id, 'check-3')
  assert.equal(received.referencedCheckpoint.id, 'check-3')

  const allCompleteRequest = makeTaskChatRequest('What should I do next?')
  allCompleteRequest.context.checkpoints.forEach((checkpoint) => { checkpoint.completed = true })
  const allComplete = await handleChatPayload(allCompleteRequest, {
    apiKey: 'configured',
    provider: { interpret: async (_message, context) => {
      assert.deepEqual(context.progress, { completed: 3, total: 3, percentage: 100 })
      assert.equal(context.nextPendingCheckpoint, null)
      return { message: 'Your task plan is complete. There are no pending checkpoints.', intent: 'explanation', actionSuggestion: null }
    } },
  })
  assert.equal(allComplete.status, 200)
  assert.match(allComplete.body.response.message, /plan is complete/i)
})

test('task conversation completion claims remain advisory and task histories stay isolated', async () => {
  const request = makeTaskChatRequest('I completed the second checkpoint.')
  request.context.checkpoints[0].completed = true
  request.context.checkpoints[1].completed = false
  request.context.recentMessages = [
    { taskId: 'task-1', role: 'user', text: 'I completed the first checkpoint.' },
  ]
  let received
  const result = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: { interpret: async (_message, context) => {
      received = context
      return { message: 'Nice progress. You can mark that checkpoint complete in the workspace.', intent: 'explanation', actionSuggestion: null }
    } },
  })

  assert.equal(result.status, 200)
  assert.equal(received.checkpoints[1].completed, false)
  assert.equal(received.progress.completed, 1)
  assert.deepEqual(received.recentMessages.map(({ text }) => text), ['I completed the first checkpoint.'])
  assert.equal(received.recentMessages.every(({ taskId }) => taskId === 'task-1'), true)
  assert.equal(request.context.checkpoints[1].completed, false)
  assert.match(result.body.response.message, /workspace/)
})

test('task chat receives a reopened checkpoint as pending on the next request', async () => {
  const request = makeTaskChatRequest('What should I do next?')
  request.context.checkpoints[0].completed = false
  request.context.checkpoints[1].completed = true
  let received

  const result = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: { interpret: async (_message, context) => {
      received = context
      return { message: 'Continue with the second checkpoint.', intent: 'explanation', actionSuggestion: null }
    } },
  })

  assert.equal(result.status, 200)
  assert.equal(received.checkpoints[0].completed, false)
  assert.equal(received.checkpoints[1].completed, true)
  assert.deepEqual(received.progress, { completed: 1, total: 3, percentage: 33 })
  assert.equal(received.nextPendingCheckpoint.id, 'check-1')

  request.context.checkpoints[1].completed = false
  const reopened = await handleChatPayload(request, {
    apiKey: 'configured',
    provider: { interpret: async (_message, context) => {
      received = context
      return { message: 'The second checkpoint is pending again.', intent: 'explanation', actionSuggestion: null }
    } },
  })

  assert.equal(reopened.status, 200)
  assert.equal(received.checkpoints[1].completed, false)
  assert.deepEqual(received.progress, { completed: 0, total: 3, percentage: 0 })
  assert.equal(received.nextPendingCheckpoint.id, 'check-1')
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
