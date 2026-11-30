import test from 'node:test'
import assert from 'node:assert/strict'
import { BrowserVoiceAdapter } from './BrowserVoiceAdapter.ts'

class FakeRecognition {
  constructor() { FakeRecognition.last = this }
  start() { this.started = true }
  stop() { this.stopped = true; this.onend?.() }
  abort() { this.aborted = true }
}

class FakeUtterance {
  constructor(text) { this.text = text }
}

async function withSpeechAPIs(run) {
  const oldWindow = globalThis.window
  const oldUtterance = globalThis.SpeechSynthesisUtterance
  const speechSynthesis = {
    getVoices: () => [{ lang: 'en-IN' }],
    speak: (utterance) => queueMicrotask(() => utterance.onend?.()),
    cancel() {},
  }
  globalThis.SpeechSynthesisUtterance = FakeUtterance
  globalThis.window = {
    SpeechRecognition: FakeRecognition,
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis,
  }
  try { return await run() } finally {
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
    if (oldUtterance === undefined) delete globalThis.SpeechSynthesisUtterance
    else globalThis.SpeechSynthesisUtterance = oldUtterance
  }
}

test('adapter emits listening, interim and final transcript, then ignores cancelled stale callbacks', async () => withSpeechAPIs(async () => {
  const adapter = new BrowserVoiceAdapter()
  const events = []
  adapter.subscribe((event) => events.push(event))
  await adapter.start('en-IN')
  const recognition = FakeRecognition.last
  assert.equal(events[0].state, 'listening')
  const staleCallback = recognition.onresult
  staleCallback({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: 'I moved' } }] })
  staleCallback({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'I moved home' } }] })
  assert.ok(events.some((event) => event.type === 'interim-transcript' && event.text === 'I moved'))
  assert.ok(events.some((event) => event.type === 'final-transcript' && event.text === 'I moved home'))
  adapter.cancel()
  const count = events.length
  staleCallback({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'stale' } }] })
  assert.equal(events.length, count)
  adapter.dispose()
}))

test('permission failure becomes an actionable error event', async () => withSpeechAPIs(async () => {
  const adapter = new BrowserVoiceAdapter()
  const events = []
  adapter.subscribe((event) => events.push(event))
  await adapter.start('en-IN')
  FakeRecognition.last.onerror({ error: 'not-allowed' })
  assert.ok(events.some((event) => event.type === 'state' && event.state === 'error'))
  assert.ok(events.some((event) => event.type === 'error' && /permission was denied/i.test(event.message)))
  adapter.dispose()
}))

test('speech synthesis resolves and capability detection reflects the fake browser APIs', async () => withSpeechAPIs(async () => {
  const adapter = new BrowserVoiceAdapter()
  assert.deepEqual(adapter.getCapabilities('en-IN'), { recognition: true, synthesis: true, synthesisLanguage: true })
  await adapter.speak('Please check with your bank.', 'en-IN')
  adapter.dispose()
}))
