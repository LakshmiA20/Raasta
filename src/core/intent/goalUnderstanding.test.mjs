import test from 'node:test'
import assert from 'node:assert/strict'
import { understandGoal } from './goalUnderstanding.ts'

const plan = {
  kind: 'journey', goal: 'Apply for a passport', category: 'passport-application', title: 'Passport application',
  description: 'An illustrative preparation guide.', jurisdiction: null, confidence: 0.9,
  response: 'Here is an illustrative guide.', warnings: [], groundingStatus: 'illustrative',
  steps: [
    { title: 'Check authority', description: 'Find current official instructions.', instructions: ['Use the official site.'], documents: [], prerequisites: [], warnings: [] },
    { title: 'Prepare request', description: 'Follow confirmed steps.', instructions: ['Confirm what is required.'], documents: [], prerequisites: [], warnings: [] },
  ],
}

test('known bank procedure keeps the deterministic primary journey', async () => {
  let calls = 0
  const result = await understandGoal('I need to update my bank address', 'en-IN', { understandGoal: async () => { calls++; return plan } })
  assert.equal(result.kind, 'predefined')
  assert.equal(calls, 0)
})

test('unknown reasonable goal becomes a validated dynamic journey', async () => {
  const result = await understandGoal('I want to apply for a passport', 'en-IN', { understandGoal: async () => plan })
  assert.equal(result.kind, 'journey')
  assert.equal(result.journey.category, 'passport-application')
})

test('information and jurisdiction clarification never create journeys', async () => {
  const responses = [
    { kind: 'answer', response: 'Here is a concise answer.', groundingStatus: 'unverified', context: null },
    { kind: 'clarification', response: 'Which state?', clarificationQuestion: 'Which state?', groundingStatus: 'unverified' },
    { kind: 'unsupported', response: 'That task is outside my current scope.', groundingStatus: 'unverified' },
  ]
  for (const response of responses) {
    const result = await understandGoal('How does this work?', 'en-IN', { understandGoal: async () => response })
    assert.equal(result.kind, response.kind)
  }
})

test('provider outage is transparent and sensitive requests never reach provider', async () => {
  let calls = 0
  const provider = { understandGoal: async () => { calls++; throw new Error('offline') } }
  assert.equal((await understandGoal('I need a passport', 'en-IN', provider)).kind, 'fallback')
  const privateResult = await understandGoal('My Aadhaar number is 123456789012', 'en-IN', provider)
  assert.equal(privateResult.kind, 'clarification')
  assert.equal(calls, 1)
})
