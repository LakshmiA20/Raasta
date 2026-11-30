import type { VoiceAdapter, VoiceCapabilities, VoiceEvent } from './VoiceAdapter'

type RecognitionResult = {
  isFinal: boolean
  0: { transcript: string }
}

type RecognitionEvent = {
  resultIndex: number
  results: ArrayLike<RecognitionResult>
}

type RecognitionErrorEvent = { error?: string }

type NativeRecognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type NativeRecognitionConstructor = new () => NativeRecognition

type SpeechWindow = Window & {
  SpeechRecognition?: NativeRecognitionConstructor
  webkitSpeechRecognition?: NativeRecognitionConstructor
}

export class BrowserVoiceAdapter implements VoiceAdapter {
  private readonly listeners = new Set<(event: VoiceEvent) => void>()
  private recognition: NativeRecognition | null = null
  private recognitionSession = 0
  private recognitionActive = false
  private recognitionCancelled = false
  private speechUtterance: SpeechSynthesisUtterance | null = null

  getCapabilities(language = 'en-IN'): VoiceCapabilities {
    const speechWindow = window as SpeechWindow
    const recognition = Boolean(speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition)
    const synthesis = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
    const voices = synthesis ? window.speechSynthesis.getVoices() : []
    const languagePrefix = language.split('-')[0].toLowerCase()
    const synthesisLanguage = synthesis && (voices.length === 0
      ? language.toLowerCase().startsWith('en-')
      : voices.some((voice) => voice.lang.toLowerCase().startsWith(languagePrefix)))

    return { recognition, synthesis, synthesisLanguage }
  }

  async start(language = 'en-IN'): Promise<void> {
    if (this.recognitionActive) return

    const speechWindow = window as SpeechWindow
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!Recognition) {
      this.emit({ type: 'state', state: 'fallback' })
      throw new Error('Speech recognition is not supported in this browser.')
    }

    this.cleanupRecognition()
    const session = ++this.recognitionSession
    const recognition = new Recognition()
    this.recognition = recognition
    this.recognitionActive = true
    this.recognitionCancelled = false
    let finalTranscriptSubmitted = false
    recognition.lang = language
    recognition.continuous = false
    recognition.interimResults = true
    recognition.onresult = (event) => {
      if (session !== this.recognitionSession || finalTranscriptSubmitted) return
      let finalTranscript = ''
      let interimTranscript = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) finalTranscript += text
        else interimTranscript += text
      }
      if (interimTranscript.trim()) this.emit({ type: 'interim-transcript', text: interimTranscript.trim() })
      if (finalTranscript.trim()) {
        finalTranscriptSubmitted = true
        this.emit({ type: 'state', state: 'processing' })
        this.emit({ type: 'final-transcript', text: finalTranscript.trim() })
        this.recognitionCancelled = true
        recognition.stop()
      }
    }
    recognition.onerror = (event) => {
      if (session !== this.recognitionSession) return
      const message = event.error === 'not-allowed'
        ? 'Microphone permission was denied. You can continue with typed input.'
        : event.error === 'no-speech'
          ? 'I did not hear anything. Please try again.'
          : 'Voice recognition could not continue. Please try again or use typed input.'
      this.emit({ type: 'state', state: 'error' })
      this.emit({ type: 'error', message })
      this.recognitionCancelled = true
    }
    recognition.onend = () => {
      if (session !== this.recognitionSession) return
      this.recognitionActive = false
      this.recognition = null
      if (!this.recognitionCancelled) this.emit({ type: 'state', state: 'idle' })
    }

    this.emit({ type: 'state', state: 'listening' })
    try {
      recognition.start()
    } catch (error) {
      this.recognitionActive = false
      this.recognition = null
      this.emit({ type: 'state', state: 'error' })
      throw error
    }
  }

  stop(): void {
    if (!this.recognition) return
    this.recognitionCancelled = true
    this.recognition.stop()
    this.recognitionActive = false
    this.emit({ type: 'state', state: 'idle' })
  }

  cancel(): void {
    this.recognitionCancelled = true
    this.recognitionSession += 1
    this.recognition?.abort()
    this.cleanupRecognition()
    this.emit({ type: 'state', state: 'idle' })
  }

  speak(text: string, language = 'en-IN'): Promise<void> {
    if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      return Promise.reject(new Error('Speech synthesis is not supported in this browser.'))
    }

    this.stopSpeaking()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language
    this.speechUtterance = utterance
    return new Promise((resolve, reject) => {
      utterance.onend = () => {
        if (this.speechUtterance === utterance) this.speechUtterance = null
        resolve()
      }
      utterance.onerror = () => {
        if (this.speechUtterance === utterance) this.speechUtterance = null
        reject(new Error('Speech synthesis could not complete.'))
      }
      window.speechSynthesis.speak(utterance)
    })
  }

  stopSpeaking(): void {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    this.speechUtterance = null
  }

  subscribe(listener: (event: VoiceEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  dispose(): void {
    this.cancel()
    this.stopSpeaking()
    this.listeners.clear()
  }

  private cleanupRecognition(): void {
    if (this.recognition) {
      this.recognition.onresult = null
      this.recognition.onerror = null
      this.recognition.onend = null
      this.recognition.abort()
    }
    this.recognition = null
    this.recognitionActive = false
  }

  private emit(event: VoiceEvent): void {
    this.listeners.forEach((listener) => listener(event))
  }
}
