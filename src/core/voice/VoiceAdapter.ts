import type { VoiceState } from '../types'

export type VoiceCapabilities = {
  recognition: boolean
  synthesis: boolean
  synthesisLanguage: boolean
}

export type VoiceEvent =
  | { type: 'state'; state: VoiceState }
  | { type: 'interim-transcript'; text: string }
  | { type: 'final-transcript'; text: string }
  | { type: 'error'; message: string }

/** Browser voice behavior is introduced in Phase 2 behind this boundary. */
export interface VoiceAdapter {
  getCapabilities(language?: string): VoiceCapabilities
  start(language?: string): Promise<void>
  stop(): void
  cancel(): void
  speak(text: string, language?: string): Promise<void>
  stopSpeaking(): void
  subscribe(listener: (event: VoiceEvent) => void): () => void
  dispose(): void
}
