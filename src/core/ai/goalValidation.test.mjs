import test from 'node:test'
import assert from 'node:assert/strict'
import { generatedJourneyFromGoal, validateGoalResponse } from './goalValidation.ts'
import { validateAIGoalOutput } from '../../../server/chatContract.mjs'

const base = {
  kind: 'journey', goal: 'Apply for a passport', category: 'passport-application', title: 'Passport application',
  description: 'Illustrative guide to prepare for a passport application.', jurisdiction: null, confidence: 0.9,
  response: 'Here is an illustrative plan.', warnings: [], groundingStatus: 'illustrative',
  steps: [
    { title: 'Check current official process', description: 'Find the authority instructions.', instructions: ['Use the official authority website.'], documents: [], prerequisites: [], warnings: [] },
    { title: 'Prepare and submit', description: 'Follow verified instructions.', instructions: ['Confirm current accepted materials before submission.'], documents: [], prerequisites: [], warnings: [] },
  ],
}

test('validates a bounded generated journey and creates app-owned stable IDs', () => {
  const checked = validateGoalResponse(base)
  assert.ok(checked)
  const journey = generatedJourneyFromGoal(checked, 'en-IN')
  assert.equal(journey.origin, 'ai-generated')
  assert.equal(journey.steps[0].id, 'step-01')
  assert.equal(journey.steps[0].status, 'current')
  assert.match(journey.warnings[0], /illustrative/i)
})

test('rejects malformed, duplicate-free but empty, oversized and low-confidence plans', () => {
  assert.equal(validateGoalResponse({ ...base, steps: [{ ...base.steps[0], description: '' }, base.steps[1]] }), null)
  assert.equal(validateGoalResponse({ ...base, steps: [] }), null)
  assert.equal(validateGoalResponse({ ...base, steps: Array(9).fill(base.steps[0]) }), null)
  assert.equal(generatedJourneyFromGoal({ ...base, confidence: 0.5 }, 'en-IN'), null)
  assert.equal(validateGoalResponse({ ...base, sources: [{ label: 'invented', url: 'https://example.test' }] }), null)
  assert.equal(validateGoalResponse({ ...base, steps: [{ ...base.steps[0], id: 'model-id' }, base.steps[1]] }), null)
  assert.equal(validateGoalResponse({ ...base, response: 'You are eligible and guaranteed approval.' }), null)
})

test('informational, ambiguous, and unsupported results cannot become journeys', () => {
  const answers = [
    { kind: 'answer', response: 'Identity proof shows who you are; address proof indicates where you live.', groundingStatus: 'unverified', context: null },
    { kind: 'clarification', response: 'Which authority do you mean?', clarificationQuestion: 'Which authority do you mean?', groundingStatus: 'unverified' },
    { kind: 'unsupported', response: 'I can help with administrative procedures.', groundingStatus: 'unverified' },
  ]
  for (const result of answers) {
    assert.equal(validateGoalResponse(result).kind, result.kind)
    assert.deepEqual(validateAIGoalOutput(result), result)
    assert.equal(generatedJourneyFromGoal(result, 'en-IN'), null)
  }
  assert.equal(validateGoalResponse({ ...answers[0], steps: [] }), null)
  assert.equal(validateAIGoalOutput({ ...answers[0], steps: [] }), null)
})
