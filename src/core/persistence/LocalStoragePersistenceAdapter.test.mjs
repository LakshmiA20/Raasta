import test from 'node:test'
import assert from 'node:assert/strict'
import { LocalStoragePersistenceAdapter } from './LocalStoragePersistenceAdapter.ts'

const makeJourney = (id, conversation = []) => ({
  id, title: 'Update your bank address', description: 'Illustrative guide.', category: 'bank-address-update', language: 'en-IN',
  status: 'active', currentStepId: 'step-1', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
  steps: [{ id: 'step-1', title: 'Check proof', description: 'Ask the bank.', instructions: [], status: 'current' }], conversation,
})

function withStorage(storage, run) {
  const previous = globalThis.window
  globalThis.window = { localStorage: storage }
  try { return run() } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
}

test('storage load recovers valid journeys if a neighboring record is malformed', () => withStorage({
  getItem: () => JSON.stringify({
    version: 2,
    journeys: [makeJourney('kept'), { id: 'broken', steps: 'not-an-array' }],
    preferences: { language: 'en-IN', demoMode: true }, activeJourneyId: 'missing',
  }),
  setItem() {},
}, () => {
  const state = new LocalStoragePersistenceAdapter().load()
  assert.deepEqual(state.journeys.map((journey) => journey.id), ['kept'])
  assert.equal(state.activeJourneyId, 'kept')
}))

test('named identity-number messages are removed from saved conversation', () => withStorage({
  setItem(_key, value) { this.value = value }, getItem() { return this.value ?? null },
}, () => {
  const adapter = new LocalStoragePersistenceAdapter()
  adapter.save({ version: 2, journeys: [makeJourney('j', [
    { role: 'user', text: 'My Aadhaar number is 123456789012' },
    { role: 'raasta', text: 'Ask the bank which proof it accepts.' },
  ])], preferences: { language: 'en-IN', demoMode: true }, activeJourneyId: 'j' })
  const restored = adapter.load()
  assert.deepEqual(restored.journeys[0].conversation, [{ role: 'raasta', text: 'Ask the bank which proof it accepts.' }])
}))

test('long numeric identifiers are redacted before conversation persistence', () => withStorage({
  setItem(_key, value) { this.value = value }, getItem() { return this.value ?? null },
}, () => {
  const adapter = new LocalStoragePersistenceAdapter()
  adapter.save({ version: 2, journeys: [makeJourney('j', [{ role: 'user', text: 'Reference 123456789012' }])], preferences: { language: 'en-IN', demoMode: true }, activeJourneyId: 'j' })
  assert.equal(adapter.load().journeys[0].conversation[0].text, 'Reference [redacted number]')
}))

test('unavailable browser storage degrades to a null load and reports unavailable', () => withStorage({
  getItem() { throw new Error('storage blocked') },
}, () => {
  const adapter = new LocalStoragePersistenceAdapter()
  assert.equal(adapter.load(), null)
  assert.equal(adapter.isAvailable, false)
}))

test('version 3 persistence restores generated journey metadata and step guidance', () => withStorage({
  setItem(_key, value) { this.value = value }, getItem() { return this.value ?? null },
}, () => {
  const adapter = new LocalStoragePersistenceAdapter()
  const generated = {
    ...makeJourney('passport-1'), title: 'Passport application', category: 'passport-application',
    origin: 'ai-generated', groundingStatus: 'ai-illustrative', jurisdiction: 'India',
    currentStepId: 'step-01',
    warnings: ['Illustrative; verify with the official authority.'], sources: [],
    steps: [
      { id: 'step-01', title: 'Check process', description: 'Use official instructions.', instructions: ['Review the official authority site.'], prerequisites: ['Know the application type.'], warnings: ['Requirements may vary.'], status: 'current' },
      { id: 'step-02', title: 'Prepare', description: 'Follow confirmed instructions.', instructions: ['Verify current requirements.'], status: 'upcoming' },
    ],
  }
  adapter.save({ version: 3, journeys: [generated], preferences: { language: 'en-IN', demoMode: true }, activeJourneyId: generated.id })
  const restored = adapter.load()
  assert.equal(restored.version, 3)
  assert.equal(restored.journeys[0].category, 'passport-application')
  assert.equal(restored.journeys[0].origin, 'ai-generated')
  assert.equal(restored.journeys[0].steps[0].prerequisites[0], 'Know the application type.')
}))
