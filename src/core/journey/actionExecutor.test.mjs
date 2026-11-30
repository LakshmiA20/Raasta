import test from 'node:test'
import assert from 'node:assert/strict'
import { InMemoryJourneyStore } from './InMemoryJourneyStore.ts'
import { executeJourneyAction } from './actionExecutor.ts'

function createStore() {
  return new InMemoryJourneyStore({ load: () => null, save: () => true, clear: () => true })
}

test('checklist completion updates progress and undo restores it', () => {
  const store = createStore()
  const journey = store.createPrimaryJourney()
  const originalStepId = journey.currentStepId
  const completed = executeJourneyAction({ kind: 'complete-step', stepId: journey.currentStepId, confidence: 1 }, store)
  assert.equal(store.getProgress().completed, 1)
  assert.equal(completed.undoAvailable, true)
  const undone = executeJourneyAction({ kind: 'undo', confidence: 1 }, store)
  assert.equal(store.getProgress().completed, 0)
  assert.equal(undone.journey.currentStepId, originalStepId)
})

test('navigation changes the current step without changing completion progress', () => {
  const store = createStore()
  const journey = store.createPrimaryJourney()
  const result = executeJourneyAction({ kind: 'navigate', stepId: journey.steps[1].id, confidence: 1 }, store)
  assert.equal(result.journey.currentStepId, journey.steps[1].id)
  assert.equal(store.getProgress().completed, 0)
  assert.equal(result.undoAvailable, false)
})

test('clarification outcomes do not mutate checklist state', () => {
  const store = createStore()
  const journey = store.createPrimaryJourney()
  const result = executeJourneyAction({ kind: 'clarify', message: 'Which step do you mean?' }, store)
  assert.deepEqual(result.journey.steps.map((step) => step.status), journey.steps.map((step) => step.status))
})
