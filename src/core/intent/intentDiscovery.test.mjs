import test from 'node:test'
import assert from 'node:assert/strict'
import { recognizeIntent } from './intentRecognizer.ts'
import { discoverInitialIntent, validateDiscoveredIntent } from './intentDiscovery.ts'

const positives = [
  'I need to change my bank address.',
  'My bank has my old address.',
  'How do I update the address on my bank account?',
  'I shifted houses and need to update my banking details.',
  'I want my bank statements to come to my new address.',
  'I have moved. What should I do about my bank account?',
  'How can I change the address registered with my bank?',
  'I need to update my residential details at the bank.',
  'The address in my bank records is incorrect.',
  'I want to change where my bank sends correspondence.',
]
for (const phrase of positives) test(`recognizes supported bank address intent: ${phrase}`, () => assert.equal(recognizeIntent(phrase).kind, 'recognized'))
for (const phrase of ['I recently moved to a new house.', 'My address is different now.', 'What is a bank?', 'Tell me about banking']) test(`does not start a journey from ambiguous language: ${phrase}`, () => assert.notEqual(recognizeIntent(phrase).kind, 'recognized'))
for (const phrase of ['I want to change my phone number', 'open a bank account', 'close my bank account', 'change the address on my driving licence', 'I am searching for a new house']) test(`rejects unsupported task: ${phrase}`, () => assert.equal(recognizeIntent(phrase).kind, 'unsupported'))
test('empty and malformed AI output remain safe clarifications', async () => {
  assert.equal(recognizeIntent('').kind, 'clarification')
  const provider = { discoverIntent: async () => ({ intent: 'bank_address_update', matchedJourneyId: 'invented', confidence: 1, requiresClarification: false, clarificationQuestion: null, response: 'Start' }) }
  const result = await discoverInitialIntent('My address changed', 'en-IN', provider)
  assert.equal(result.result.kind, 'clarification')
  assert.equal(result.source, 'fallback')
})
test('AI needs exact supported ID and sufficient confidence to start', () => {
  const base = { intent: 'bank_address_update', matchedJourneyId: 'bank-address-update', confidence: 0.9, requiresClarification: false, clarificationQuestion: null, response: 'I can help.' }
  assert.equal(validateDiscoveredIntent(base).kind, 'recognized')
  assert.equal(validateDiscoveredIntent({ ...base, confidence: 0.4 }).kind, 'clarification')
  assert.equal(validateDiscoveredIntent({ ...base, requiresClarification: true }).kind, 'clarification')
})
test('local clear intent skips provider and provider failure falls back', async () => {
  let calls = 0
  const provider = { discoverIntent: async () => { calls++; throw new Error('offline') } }
  const local = await discoverInitialIntent('Update my bank address', 'en-IN', provider)
  assert.equal(local.source, 'local')
  assert.equal(calls, 0)
  const fallback = await discoverInitialIntent('My address changed', 'en-IN', provider)
  assert.equal(fallback.source, 'fallback')
  assert.equal(fallback.result.kind, 'clarification')
})
