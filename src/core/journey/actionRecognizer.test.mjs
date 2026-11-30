import test from 'node:test'
import assert from 'node:assert/strict'
import { recognizeJourneyAction } from './actionRecognizer.ts'

const journey = {
  id: 'j', title: 'Update address', description: 'Guide', category: 'bank-address-update', language: 'en-IN',
  status: 'active', currentStepId: 'proof', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  steps: [
    { id: 'proof', title: 'Check accepted address proof', description: 'Ask the bank.', instructions: [], status: 'current' },
    { id: 'submit', title: 'Submit your request through the bank', description: 'Use a bank channel.', instructions: [], status: 'upcoming' },
  ],
}

test('questions that mention undo or completion never execute as actions', () => {
  assert.equal(recognizeJourneyAction('What does undo mean?', journey).kind, 'not-action')
  assert.equal(recognizeJourneyAction('Can I undo that?', journey).kind, 'not-action')
  assert.equal(recognizeJourneyAction('Did I complete this step?', journey).kind, 'not-action')
})

test('explicit undo and step updates remain recognized while negative progress reopens', () => {
  assert.equal(recognizeJourneyAction('Please undo that', journey).kind, 'undo')
  assert.deepEqual(recognizeJourneyAction("I haven't completed this step", journey), { kind: 'reopen-step', stepId: 'proof', confidence: 0.9 })
  assert.deepEqual(recognizeJourneyAction('I completed this step', journey), { kind: 'complete-step', stepId: 'proof', confidence: 0.92 })
})
