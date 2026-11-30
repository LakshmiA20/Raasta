import test from 'node:test'
import assert from 'node:assert/strict'
import { transitionVoiceState } from './voiceStateMachine.ts'

test('voice state machine supports the conversation loop and safe recovery', () => {
  assert.equal(transitionVoiceState('idle', { type: 'START_LISTENING' }), 'listening')
  assert.equal(transitionVoiceState('listening', { type: 'START_PROCESSING' }), 'processing')
  assert.equal(transitionVoiceState('processing', { type: 'START_RESPONDING' }), 'responding')
  assert.equal(transitionVoiceState('responding', { type: 'START_LISTENING' }), 'listening')
  assert.equal(transitionVoiceState('error', { type: 'ENTER_FALLBACK' }), 'fallback')
  assert.equal(transitionVoiceState('fallback', { type: 'START_LISTENING' }), 'listening')
  assert.equal(transitionVoiceState('listening', { type: 'RESET' }), 'idle')
})

test('invalid voice transitions leave the state unchanged', () => {
  assert.equal(transitionVoiceState('idle', { type: 'START_RESPONDING' }), 'idle')
  assert.equal(transitionVoiceState('responding', { type: 'START_PROCESSING' }), 'responding')
})
