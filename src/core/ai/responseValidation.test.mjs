import test from 'node:test'
import assert from 'node:assert/strict'
import { actionForSuggestion, isJourneySnapshotCurrent, validateAIResponse } from './responseValidation.ts'

const journey = {
  id: 'j', title: 'Update address', description: 'Guide', status: 'active', currentStepId: 'one',
  steps: [
    { id: 'one', title: 'First', description: 'First step', instructions: [], status: 'current' },
    { id: 'two', title: 'Second', description: 'Second step', instructions: [], status: 'upcoming' },
    { id: 'done', title: 'Done', description: 'Done step', instructions: [], status: 'complete' },
  ],
}

test('frontend validates response schema and ignores an invented action step', () => {
  const result = validateAIResponse({
    message: 'I can explain the guide.', intent: 'action_suggestion',
    actionSuggestion: { type: 'complete_step', stepId: 'fake' },
  }, journey)
  assert.equal(result.message, 'I can explain the guide.')
  assert.equal(result.actionSuggestion, null)
  assert.equal(validateAIResponse({ message: '', intent: 'question', actionSuggestion: null }, journey), null)
})

test('valid completion, reopening, and navigation proposals map to existing actions', () => {
  assert.deepEqual(actionForSuggestion({ type: 'complete_step', stepId: 'one' }, journey), { kind: 'complete-step', stepId: 'one', confidence: 1 })
  assert.deepEqual(actionForSuggestion({ type: 'reopen_step', stepId: 'done' }, journey), { kind: 'reopen-step', stepId: 'done', confidence: 1 })
  assert.deepEqual(actionForSuggestion({ type: 'navigate_next', stepId: null }, journey), { kind: 'navigate', stepId: 'two', confidence: 1 })
  assert.deepEqual(actionForSuggestion({ type: 'navigate_to_step', stepId: 'done' }, journey), { kind: 'navigate', stepId: 'done', confidence: 1 })
  assert.equal(actionForSuggestion({ type: 'complete_step', stepId: 'done' }, journey), null)
})

test('a proposal is only current for the same unchanged journey snapshot', () => {
  const snapshot = { id: 'j', updatedAt: 'before' }
  assert.equal(isJourneySnapshotCurrent(snapshot, snapshot), true)
  assert.equal(isJourneySnapshotCurrent(snapshot, { id: 'other', updatedAt: 'before' }), false)
  assert.equal(isJourneySnapshotCurrent(snapshot, { id: 'j', updatedAt: 'after' }), false)
  assert.equal(isJourneySnapshotCurrent(snapshot, null), false)
})

test('task chat responses are accepted only without checkpoint actions', () => {
  const taskContext = {
    type: 'task',
    taskId: 'task-one',
    title: 'Open a savings account',
    description: 'Illustrative preparation guidance.',
    category: 'banking',
    originalUserRequest: 'Help me open a savings account.',
    checkpoints: [{ id: 'check-one', title: 'Gather documents', description: 'Confirm current requirements.', completed: false }],
    recentMessages: [],
    language: 'en-IN',
    interactionMode: 'typed',
  }
  const answer = { message: 'Confirm the currently accepted documents with the bank.', intent: 'explanation', actionSuggestion: null }

  assert.deepEqual(validateAIResponse(answer, taskContext), answer)
  assert.equal(validateAIResponse({
    ...answer,
    intent: 'action_suggestion',
    actionSuggestion: { type: 'complete_step', stepId: 'check-one' },
  }, taskContext), null)
})

test('task chat rejects credential and identity disclosures but allows general topic guidance', () => {
  const taskContext = {
    type: 'task',
    taskId: 'task-one',
    title: 'Update an identity document',
    description: 'Illustrative preparation guidance.',
    category: 'government_id',
    originalUserRequest: 'Help me update a document.',
    checkpoints: [{ id: 'check-one', title: 'Review requirements', description: 'Confirm current requirements.', completed: false }],
    recentMessages: [],
    language: 'en-IN',
    interactionMode: 'typed',
  }
  const safe = (message) => validateAIResponse({ message, intent: 'explanation', actionSuggestion: null }, taskContext)

  assert.equal(safe('You can ask the official source how to update an Aadhaar address or apply for a PAN card.' )?.message.includes('Aadhaar'), true)
  assert.equal(safe('Never share your OTP, PIN, password, or credentials in this chat.')?.message.startsWith('Never share'), true)
  for (const unsafe of [
    'Your OTP is 123456.',
    'Your password is unsafe-secret.',
    'Your Aadhaar number is 123456789012.',
    'Your PAN is ABCDE1234F.',
    'ABCDE1234F is the PAN identifier.',
    'Use reference 123456789012.',
  ]) {
    assert.equal(safe(unsafe), null, unsafe)
  }
})
