import type { VoiceState } from '../types'

export type VoiceStateEvent =
  | { type: 'START_LISTENING' }
  | { type: 'START_PROCESSING' }
  | { type: 'START_RESPONDING' }
  | { type: 'ASK_CLARIFICATION' }
  | { type: 'SHOW_ERROR' }
  | { type: 'ENTER_FALLBACK' }
  | { type: 'RESET' }

const transitions: Record<VoiceState, Partial<Record<VoiceStateEvent['type'], VoiceState>>> = {
  idle: { START_LISTENING: 'listening', START_PROCESSING: 'processing', ENTER_FALLBACK: 'fallback', SHOW_ERROR: 'error' },
  listening: { START_PROCESSING: 'processing', RESET: 'idle', SHOW_ERROR: 'error', ENTER_FALLBACK: 'fallback' },
  processing: { START_RESPONDING: 'responding', ASK_CLARIFICATION: 'clarification', SHOW_ERROR: 'error', ENTER_FALLBACK: 'fallback' },
  responding: { START_LISTENING: 'listening', RESET: 'idle', ASK_CLARIFICATION: 'clarification', SHOW_ERROR: 'error' },
  clarification: { START_LISTENING: 'listening', START_PROCESSING: 'processing', START_RESPONDING: 'responding', RESET: 'idle', SHOW_ERROR: 'error', ENTER_FALLBACK: 'fallback' },
  error: { START_LISTENING: 'listening', START_PROCESSING: 'processing', ENTER_FALLBACK: 'fallback', RESET: 'idle' },
  fallback: { START_LISTENING: 'listening', START_PROCESSING: 'processing', RESET: 'idle', SHOW_ERROR: 'error' },
}

export function transitionVoiceState(state: VoiceState, event: VoiceStateEvent): VoiceState {
  return transitions[state][event.type] ?? state
}
