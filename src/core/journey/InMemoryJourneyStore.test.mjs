import test from 'node:test'
import assert from 'node:assert/strict'
import { InMemoryJourneyStore } from './InMemoryJourneyStore.ts'
import { generatedJourneyFromGoal } from '../ai/goalValidation.ts'
import { executeJourneyAction } from './actionExecutor.ts'

const generated = () => generatedJourneyFromGoal({
  kind: 'journey', goal: 'Apply for a passport', category: 'passport-application', title: 'Passport application',
  description: 'Illustrative application guide.', jurisdiction: null, confidence: 0.9, clarificationQuestion: null,
  response: 'This guide is illustrative.', warnings: [], steps: [
    { title: 'Check process', description: 'Use official instructions.', instructions: ['Review current authority instructions.'], documents: [], prerequisites: [], warnings: [] },
    { title: 'Prepare application', description: 'Follow verified steps.', instructions: ['Confirm requirements.'], documents: [], prerequisites: [], warnings: [] },
  ],
}, 'en-IN')

test('store creates, activates, navigates, persists, and lists a generated journey', () => {
  const persistence = { state: null, load() { return this.state }, save(state) { this.state = structuredClone(state); return true }, clear() { this.state = null; return true } }
  const store = new InMemoryJourneyStore(persistence)
  const item = store.createJourney(generated())
  assert.equal(store.getCurrent().id, item.id)
  assert.equal(store.listJourneys()[0].category, 'passport-application')
  assert.equal(persistence.state.version, 3)
  store.setCurrentStep(item.steps[1].id)
  let outcome = executeJourneyAction({ kind: 'complete-step', stepId: item.steps[1].id, confidence: 1 }, store)
  assert.equal(outcome.journey.steps[1].status, 'complete')
  outcome = executeJourneyAction({ kind: 'undo', confidence: 1 }, store)
  assert.equal(outcome.journey.steps[1].status, 'current')
  const restoredStore = new InMemoryJourneyStore(persistence)
  assert.equal(restoredStore.getCurrent().category, 'passport-application')
})

test('store rejects duplicate generated journey IDs', () => {
  const store = new InMemoryJourneyStore({ load: () => null, save: () => true, clear: () => true })
  const item = generated()
  store.createJourney(item)
  assert.throws(() => store.createJourney(item), /already exists/)
})
