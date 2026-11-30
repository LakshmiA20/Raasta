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
