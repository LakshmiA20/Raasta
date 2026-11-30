import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition'
import { colors, ui } from '../ui'

type VoiceStatus = 'idle' | 'requesting' | 'listening' | 'processing' | 'error'

let activeRecognitionOwner: symbol | null = null

function recognitionErrorMessage(code: string) {
  if (code === 'not-allowed') return 'Microphone or speech access was denied. Allow access in device settings, or type your text.'
  if (code === 'no-speech' || code === 'speech-timeout') return 'No speech was detected. Please try again or type your text.'
  if (code === 'network') return 'Speech recognition could not connect. Check your connection and try again.'
  if (code === 'service-not-allowed' || code === 'language-not-supported') return 'Speech recognition is unavailable for this language on this device. You can type your text instead.'
  if (code === 'audio-capture') return 'The microphone is unavailable. Check your device settings or type your text.'
  if (code === 'busy' || code === 'too-many-requests') return 'Speech recognition is busy. Please wait a moment and try again.'
  return 'Speech recognition could not continue. Please try again or type your text.'
}

export function VoiceInputButton({
  onTranscript,
  disabled = false,
}: {
  onTranscript: (transcript: string) => void
  disabled?: boolean
}) {
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [message, setMessage] = useState('')
  const [owner] = useState(() => Symbol('voice-input'))
  const mounted = useRef(false)
  const ownsRecognition = useRef(false)
  const receivedFinal = useRef(false)
  const hasError = useRef(false)

  function releaseRecognition() {
    if (activeRecognitionOwner === owner) activeRecognitionOwner = null
    ownsRecognition.current = false
  }

  useSpeechRecognitionEvent('start', () => {
    if (!mounted.current || !ownsRecognition.current) return
    setStatus('listening')
    setMessage('')
  })

  useSpeechRecognitionEvent('result', (event) => {
    if (!mounted.current || !ownsRecognition.current) return
    const transcript = event.results[0]?.transcript.trim()
    if (!event.isFinal || !transcript) return
    receivedFinal.current = true
    setStatus('processing')
    setMessage('Converting speech…')
    onTranscript(transcript)
  })

  useSpeechRecognitionEvent('error', (event) => {
    if (!ownsRecognition.current) return
    hasError.current = true
    releaseRecognition()
    if (!mounted.current) return
    setStatus('error')
    setMessage(recognitionErrorMessage(event.error))
  })

  useSpeechRecognitionEvent('end', () => {
    if (!ownsRecognition.current) return
    releaseRecognition()
    if (!mounted.current || hasError.current) return
    if (receivedFinal.current) {
      setStatus('idle')
      setMessage('')
      return
    }
    setStatus('error')
    setMessage('No speech was detected. Please try again or type your text.')
  })

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (ownsRecognition.current) {
        if (activeRecognitionOwner === owner) activeRecognitionOwner = null
        ownsRecognition.current = false
        ExpoSpeechRecognitionModule.abort()
      }
    }
  }, [owner])

  async function handlePress() {
    if (status === 'listening') {
      setStatus('processing')
      setMessage('Converting speech…')
      ExpoSpeechRecognitionModule.stop()
      return
    }
    if (status === 'requesting' || status === 'processing') return
    if (activeRecognitionOwner && activeRecognitionOwner !== owner) {
      setStatus('error')
      setMessage('Another voice input is active. Stop it before starting a new one.')
      return
    }

    activeRecognitionOwner = owner
    ownsRecognition.current = true
    receivedFinal.current = false
    hasError.current = false
    setStatus('requesting')
    setMessage('Requesting microphone and speech access…')

    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
      if (!mounted.current || !ownsRecognition.current) return
      if (!permission.granted) {
        releaseRecognition()
        setStatus('error')
        setMessage('Microphone and speech access are needed to turn your voice into editable text. You can allow access in device settings or type instead.')
        return
      }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        releaseRecognition()
        setStatus('error')
        setMessage('Speech recognition is unavailable on this device. You can type your text instead.')
        return
      }

      setStatus('listening')
      setMessage('Listening… Tap the microphone to stop.')
      ExpoSpeechRecognitionModule.start({
        lang: 'en-IN',
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
        iosTaskHint: 'dictation',
      })
    } catch {
      releaseRecognition()
      if (!mounted.current) return
      setStatus('error')
      setMessage('Speech recognition could not start. Please try again or type your text.')
    }
  }

  const buttonLabel = status === 'listening'
    ? 'Stop listening'
    : status === 'requesting'
      ? 'Requesting microphone permission'
      : status === 'processing'
        ? 'Converting speech to text'
        : 'Start voice input'

  return (
    <View style={ui.voiceControl}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={buttonLabel}
        accessibilityHint={status === 'listening' ? 'Stops listening and converts the recognized speech into editable text.' : 'Requests microphone and speech recognition permission, then listens for your speech.'}
        accessibilityState={{ disabled: disabled || status === 'requesting' || status === 'processing', selected: status === 'listening' }}
        disabled={disabled || status === 'requesting' || status === 'processing'}
        onPress={() => { void handlePress() }}
        style={({ pressed }) => [
          ui.voiceButton,
          status === 'listening' && ui.voiceButtonActive,
          (disabled || status === 'requesting' || status === 'processing') && ui.voiceButtonDisabled,
          pressed && ui.voiceButtonPressed,
        ]}
      >
        {status === 'requesting' || status === 'processing'
          ? <ActivityIndicator size="small" color={colors.green} />
          : <Text style={ui.voiceIcon}>{status === 'listening' ? '🎙' : '🎤'}</Text>}
      </Pressable>
      <Text
        accessibilityLiveRegion="polite"
        style={[ui.voiceStatus, status === 'error' && ui.voiceError]}
      >
        {message || (status === 'listening' ? 'Listening…' : 'Tap to speak')}
      </Text>
    </View>
  )
}
