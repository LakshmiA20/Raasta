import { type FormEvent, type MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useState } from 'react'
import { foundationCapabilities } from '../core/foundation'
import { recognizeIntent } from '../core/intent/intentRecognizer'
import type { VoiceCapabilities } from '../core/voice/VoiceAdapter'
import { BrowserVoiceAdapter } from '../core/voice/BrowserVoiceAdapter'
import { transitionVoiceState } from '../core/voice/voiceStateMachine'
import type { Journey, TaskDraft, VoiceState } from '../core/types'
import { InMemoryJourneyStore } from '../core/journey/InMemoryJourneyStore'
import { isSensitiveTaskRequest } from '../core/ai/taskGeneration'
import { respondToQuestion, type ConversationMessage } from '../core/conversation/responseEngine'
import { recognizeJourneyAction } from '../core/journey/actionRecognizer'
import { executeJourneyAction } from '../core/journey/actionExecutor'
import { LocalStoragePersistenceAdapter } from '../core/persistence/LocalStoragePersistenceAdapter'
import { HttpAIProvider, AIProviderError } from '../core/ai/HttpAIProvider'
import type { AIProvider, AISuggestedAction } from '../core/ai/AIProvider'
import { actionForSuggestion, isJourneySnapshotCurrent, validateAIResponse } from '../core/ai/responseValidation'
import { buildAIConversationContext, containsSensitiveMessage, redactIdentifiers } from '../core/ai/contextBuilder'
import { LoginPage } from './LoginPage'

const languageOptions = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
] as const

const stateLabels: Record<VoiceState, string> = {
  idle: 'Ready when you are',
  listening: 'Listening…',
  processing: 'Understanding your request…',
  responding: 'Raasta is responding…',
  clarification: 'A little more detail will help',
  error: 'Voice needs attention',
  fallback: 'Using typed fallback',
}

const stateEvents: Record<Exclude<VoiceState, 'idle'>, Parameters<typeof transitionVoiceState>[1]> = {
  listening: { type: 'START_LISTENING' },
  processing: { type: 'START_PROCESSING' },
  responding: { type: 'START_RESPONDING' },
  clarification: { type: 'ASK_CLARIFICATION' },
  error: { type: 'SHOW_ERROR' },
  fallback: { type: 'ENTER_FALLBACK' },
}

function MicrophoneIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="mic-icon">
      <rect x="11" y="4" width="10" height="16" rx="5" />
      <path d="M7 15a9 9 0 0 0 18 0M16 24v4M11 28h10" />
    </svg>
  )
}

function HistoryIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="history-icon">
      <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" />
    </svg>
  )
}

const demoSessionKey = 'raasta-demo-login'

function hasDemoSession() {
  try {
    return window.sessionStorage.getItem(demoSessionKey) === 'authenticated'
  } catch {
    return false
  }
}

export function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(hasDemoSession)

  function handleLogin() {
    try {
      window.sessionStorage.setItem(demoSessionKey, 'authenticated')
    } catch {
      // Keep the frontend demo usable for the current page session.
    }
    setIsLoggedIn(true)
  }

  return isLoggedIn ? <RaastaApp /> : <LoginPage onLogin={handleLogin} />
}

function RaastaApp() {
  const persistenceRef = useRef<LocalStoragePersistenceAdapter | null>(null)
  if (!persistenceRef.current) persistenceRef.current = new LocalStoragePersistenceAdapter()
  const journeyStoreRef = useRef<InMemoryJourneyStore | null>(null)
  if (!journeyStoreRef.current) journeyStoreRef.current = new InMemoryJourneyStore(persistenceRef.current)
  const journeyStore = journeyStoreRef.current
  const [journey, setJourney] = useState<Journey | null>(null)
  const [screen, setScreen] = useState<'dashboard' | 'history'>('dashboard')
  const [historyItems, setHistoryItems] = useState<Journey[]>(() => journeyStore.listJourneys())
  const [storageAvailable, setStorageAvailable] = useState(() => persistenceRef.current?.isAvailable ?? false)
  const [roadmapOpen, setRoadmapOpen] = useState(false)
  const roadmapDialogRef = useRef<HTMLElement | null>(null)
  const roadmapTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [conversation, setConversation] = useState<ConversationMessage[]>([])
  const [conversationInput, setConversationInput] = useState('')
  const [conversationOpen, setConversationOpen] = useState(false)
  const [undoAvailable, setUndoAvailable] = useState(false)
  const [conversationMode, setConversationMode] = useState<'none' | 'thinking' | 'ai' | 'fallback' | 'action'>('none')
  const [fallbackNotice, setFallbackNotice] = useState('')
  const [retryQuery, setRetryQuery] = useState<{ text: string; source: 'voice' | 'typed' } | null>(null)
  const [pendingAISuggestion, setPendingAISuggestion] = useState<{ action: AISuggestedAction; source: 'voice' | 'typed' } | null>(null)
  const [aiRequestPending, setAIRequestPending] = useState(false)
  const [taskGenerationPending, setTaskGenerationPending] = useState(false)
  const [taskDraft, setTaskDraft] = useState<TaskDraft | null>(null)
  const lastCommandRef = useRef('')
  const conversationRequestRef = useRef(false)
  const discoveryRequestRef = useRef(false)
  const discoverySessionRef = useRef(0)
  const conversationSessionRef = useRef(0)
  const adapterRef = useRef<BrowserVoiceAdapter | null>(null)
  const aiProviderRef = useRef<AIProvider | null>(null)
  if (!aiProviderRef.current) aiProviderRef.current = new HttpAIProvider()
  const processTranscriptRef = useRef<(text: string) => Promise<void>>(async () => undefined)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [transcript, setTranscript] = useState('')
  const [response, setResponse] = useState('')
  const [error, setError] = useState('')
  const [typedText, setTypedText] = useState('')
  const [inputMode, setInputMode] = useState<'voice' | 'typed'>('voice')
  const [selectedLanguage, setSelectedLanguage] = useState(() => journeyStore.getPreferences().language)
  const [discoverySource, setDiscoverySource] = useState('')
  const [capabilities, setCapabilities] = useState<VoiceCapabilities>({
    recognition: false,
    synthesis: false,
    synthesisLanguage: false,
  })

  const selectedLanguageLabel = useMemo(
    () => languageOptions.find((option) => option.code === selectedLanguage)?.label ?? 'English',
    [selectedLanguage],
  )

  useEffect(() => {
    const adapter = new BrowserVoiceAdapter()
    adapterRef.current = adapter
    setCapabilities(adapter.getCapabilities(selectedLanguage))
    const unsubscribe = adapter.subscribe((event) => {
      if (event.type === 'state') {
        if (event.state === 'idle') {
          setVoiceState('idle')
        } else {
          moveTo(event.state)
        }
      }
      if (event.type === 'interim-transcript') setTranscript(event.text)
      if (event.type === 'final-transcript') void processTranscriptRef.current(event.text)
      if (event.type === 'error') {
        setError(event.message)
        setInputMode('typed')
      }
    })

    return () => {
      unsubscribe()
      adapter.dispose()
      adapterRef.current = null
    }
    // The adapter is created once; language changes refresh capabilities explicitly below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const adapter = adapterRef.current
    if (adapter) setCapabilities(adapter.getCapabilities(selectedLanguage))
  }, [selectedLanguage])

  useEffect(() => {
    if (roadmapOpen) roadmapDialogRef.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus()
  }, [roadmapOpen])

  function openRoadmap(event: ReactMouseEvent<HTMLButtonElement>) {
    roadmapTriggerRef.current = event.currentTarget
    setRoadmapOpen(true)
  }

  function closeRoadmap() {
    setRoadmapOpen(false)
    requestAnimationFrame(() => roadmapTriggerRef.current?.focus())
  }

  function moveTo(nextState: VoiceState) {
    setVoiceState((currentState) => {
      if (nextState === 'idle') return transitionVoiceState(currentState, { type: 'RESET' })
      return transitionVoiceState(currentState, stateEvents[nextState])
    })
  }

  async function speakResponse(text: string, finalState: VoiceState) {
    setResponse(text)
    moveTo('responding')
    const adapter = adapterRef.current
    if (!adapter || !capabilities.synthesis || !capabilities.synthesisLanguage) {
      setError(`Speech output for ${selectedLanguageLabel} is unavailable here, so I’m showing the response as text.`)
      moveTo(finalState)
      return
    }
    try {
      await adapter.speak(text, selectedLanguage)
    } catch {
      setError('I can show the response here, but speech output is unavailable.')
    }
    moveTo(finalState)
  }

  async function processTranscript(text: string, source: 'voice' | 'typed' = 'voice') {
    const trimmedText = text.trim()
    if (!trimmedText) {
      setError('I did not hear anything. Please try again.')
      moveTo('error')
      setInputMode('typed')
      return
    }

    setError('')
    if (journey) {
      setTranscript(trimmedText)
      moveTo('processing')
      await handleConversationMessage(trimmedText, source)
      return
    }
    if (discoveryRequestRef.current) return
    if (isSensitiveTaskRequest(trimmedText)) {
      setTranscript('')
      setError('Please remove passwords, account credentials, and identifying numbers from your request.')
      moveTo('error')
      setInputMode('typed')
      return
    }

    setTranscript(trimmedText)
    moveTo('processing')
    discoveryRequestRef.current = true
    const requestSession = discoverySessionRef.current
    setTaskGenerationPending(true)
    try {
      const generated = await aiProviderRef.current!.generateTask(trimmedText, selectedLanguage)
      if (requestSession !== discoverySessionRef.current) return
      setTaskGenerationPending(false)
      if (generated.clarification_required) {
        const question = generated.clarification_question ?? 'Could you tell me a little more about the task?'
        setTaskDraft(null)
        setDiscoverySource('Groq AI · clarification')
        setResponse(question)
        setError('')
        setInputMode('typed')
        if (source === 'voice') await speakResponse(question, 'clarification')
        else moveTo('clarification')
        return
      }

      setTaskDraft(generated)
      setDiscoverySource('Groq AI task plan · illustrative guidance')
      setResponse('')
      setError('')
      if (source === 'voice') {
        await speakResponse(`I’ve prepared a starting guide for ${generated.task_title}.`, 'idle')
      } else {
        moveTo('idle')
      }
    } catch (generationError) {
      if (requestSession !== discoverySessionRef.current) return
      const localResult = recognizeIntent(trimmedText)
      if (localResult.kind === 'recognized') {
        const activeJourney = journeyStore.createPrimaryJourney()
        setJourney({ ...activeJourney, steps: [...activeJourney.steps] })
        setConversation(activeJourney.conversation ?? [])
        setHistoryItems(journeyStore.listJourneys())
        setStorageAvailable(persistenceRef.current?.isAvailable ?? false)
        setDiscoverySource('Local bank address guide · AI unavailable')
        setResponse('AI task generation is unavailable, so I opened the existing illustrative bank address guide.')
        setError('')
        const fallbackNotice = 'AI task generation is unavailable, so I opened the existing illustrative bank address guide.'
        if (source === 'voice') await speakResponse(fallbackNotice, 'idle')
        else moveTo('idle')
      } else {
        const code = generationError instanceof AIProviderError ? generationError.code : 'AI_UNAVAILABLE'
        const serviceNotice = code === 'AI_NOT_CONFIGURED'
          ? 'Task generation is not configured. The existing bank address guide remains available.'
          : code === 'AI_TIMEOUT'
            ? 'Raasta took too long to prepare that task.'
            : code === 'AI_INVALID_RESPONSE'
              ? 'Raasta could not safely use that task plan.'
              : 'Raasta could not reach task generation.'
        setDiscoverySource('Task plan not generated')
        setResponse('')
        setError(localResult.kind === 'clarification'
          ? `${localResult.question} ${serviceNotice} Please try again when AI task generation is available.`
          : `${serviceNotice} Please try again in a moment.`)
        if (source === 'voice') moveTo('clarification')
        else moveTo('error')
        setInputMode('typed')
      }
    } finally {
      if (requestSession === discoverySessionRef.current) {
        discoveryRequestRef.current = false
        setTaskGenerationPending(false)
      }
    }
  }

  // The adapter subscription is intentionally created once. Route events through the
  // latest render so follow-ups see the active journey and current conversation context.
  processTranscriptRef.current = processTranscript

  function appendConversation(messages: ConversationMessage[]) {
    setConversation(journeyStore.appendConversation(messages))
    setHistoryItems(journeyStore.listJourneys())
    setStorageAvailable(persistenceRef.current?.isAvailable ?? false)
  }

  function runDeterministicAnswer(text: string, source: 'voice' | 'typed', currentJourney: Journey, appendUser = true) {
    const currentStep = currentJourney.steps.find((step) => step.id === currentJourney.currentStepId) ?? currentJourney.steps[0]
    if (!currentStep) return
    const answer = respondToQuestion(text, { journey: currentJourney, currentStep, messages: conversation.slice(-12), language: selectedLanguage, inputSource: source })
    appendConversation(appendUser
      ? [{ role: 'user', text }, { role: 'raasta', text: answer }]
      : [{ role: 'raasta', text: answer }])
    setConversationMode('fallback')
    setFallbackNotice('Using illustrative demo guidance. No AI response was generated.')
    setRetryQuery(appendUser ? { text, source } : retryQuery)
    setPendingAISuggestion(null)
    setConversationOpen(true)
    setTranscript(text)
    if (source === 'voice') void speakResponse(answer, 'idle')
  }

  async function handleConversationMessage(text: string, source: 'voice' | 'typed', options: { retry?: boolean } = {}) {
    if (!journey) return
    const action = options.retry ? { kind: 'not-action' as const } : recognizeJourneyAction(text, journey)
    if (action.kind !== 'not-action') {
      const key = `${journey.id}:${text.trim().toLowerCase()}`
      if (source === 'voice' && lastCommandRef.current === key) return
      lastCommandRef.current = key
      const result = executeJourneyAction(action, journeyStore)
      setJourney(result.journey ? { ...result.journey, steps: [...result.journey.steps] } : journey)
      setUndoAvailable(result.undoAvailable)
      appendConversation([{ role: 'user', text }, { role: 'raasta', text: result.message }])
      setConversationOpen(true)
      setConversationMode('action')
      setFallbackNotice('')
      setPendingAISuggestion(null)
      setRetryQuery(null)
      if (source === 'voice' && result.message) void speakResponse(result.message, 'idle')
      return
    }

    if (conversationRequestRef.current) return
    if (!options.retry && containsSensitiveMessage(text)) {
      runDeterministicAnswer(text, source, journey)
      return
    }

    conversationRequestRef.current = true
    setAIRequestPending(true)
    setConversationMode('thinking')
    setFallbackNotice('')
    setPendingAISuggestion(null)
    setConversationOpen(true)
    const requestSession = conversationSessionRef.current
    try {
      const previousMessages = options.retry ? conversation.slice(0, -2) : conversation
      const context = buildAIConversationContext(journey, previousMessages, selectedLanguage, source)
      const result = await aiProviderRef.current!.interpret(redactIdentifiers(text), context)
      if (requestSession !== conversationSessionRef.current) return
      const validated = validateAIResponse(result, context.journey)
      if (!validated) throw new AIProviderError('AI_INVALID_RESPONSE', 'The AI response could not be safely used.')
      const latestJourney = journeyStore.getCurrent()
      const journeyIsUnchanged = isJourneySnapshotCurrent(journey, latestJourney)
      const safeResponse = journeyIsUnchanged ? validated : { ...validated, actionSuggestion: null }
      if (options.retry) appendConversation([{ role: 'raasta', text: validated.message }])
      else appendConversation([{ role: 'user', text }, { role: 'raasta', text: validated.message }])
      setConversationMode('ai')
      setFallbackNotice('AI-assisted guidance · check bank-specific details through official channels.')
      setRetryQuery(null)
      if (safeResponse.actionSuggestion) setPendingAISuggestion({ action: safeResponse.actionSuggestion, source })
      setTranscript(text)
      if (source === 'voice') void speakResponse(validated.message, 'idle')
    } catch (requestError) {
      if (requestSession !== conversationSessionRef.current) return
      if (options.retry) {
        setConversationMode('fallback')
        setFallbackNotice('AI is still unavailable. The existing demo response remains below.')
      } else {
        const code = requestError instanceof AIProviderError ? requestError.code : 'AI_UNAVAILABLE'
        runDeterministicAnswer(text, source, journey)
        setFallbackNotice(code === 'AI_NOT_CONFIGURED'
          ? 'AI is not configured. Using illustrative demo guidance; no AI response was generated.'
          : code === 'AI_RATE_LIMITED'
            ? 'AI is temporarily rate limited. Using illustrative demo guidance; no AI response was generated.'
            : 'AI is unavailable. Using illustrative demo guidance; no AI response was generated.')
      }
    } finally {
      conversationRequestRef.current = false
      setAIRequestPending(false)
    }
  }

  function confirmAISuggestion() {
    if (!journey || !pendingAISuggestion) return
    const action = actionForSuggestion(pendingAISuggestion.action, journey)
    if (!action) {
      setPendingAISuggestion(null)
      return
    }
    const result = executeJourneyAction(action, journeyStore)
    if (result.journey) setJourney({ ...result.journey, steps: [...result.journey.steps] })
    setUndoAvailable(result.undoAvailable)
    appendConversation([{ role: 'raasta', text: result.message }])
    setConversationMode('action')
    setFallbackNotice('')
    setPendingAISuggestion(null)
    if (pendingAISuggestion.source === 'voice') void speakResponse(result.message, 'idle')
  }

  function dismissAISuggestion() {
    setPendingAISuggestion(null)
    appendConversation([{ role: 'raasta', text: 'Okay. I will leave your journey unchanged.' }])
  }

  function retryAI() {
    if (!retryQuery || aiRequestPending) return
    void handleConversationMessage(retryQuery.text, retryQuery.source, { retry: true })
  }

  function undoAction(source: 'voice' | 'typed' | 'button' = 'button') {
    const result = executeJourneyAction({ kind: 'undo', confidence: 1 }, journeyStore)
    if (result.journey) setJourney({ ...result.journey, steps: [...result.journey.steps] })
    setUndoAvailable(false)
    const messages = [...(source === 'button' ? [] : [{ role: 'user' as const, text: 'Undo that.' }]), { role: 'raasta' as const, text: result.message }]
    setConversation(journeyStore.appendConversation(messages))
    setHistoryItems(journeyStore.listJourneys())
    setStorageAvailable(persistenceRef.current?.isAvailable ?? false)
    if (source === 'voice') void speakResponse(result.message, 'idle')
  }

  function submitConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = conversationInput.trim()
    if (!text) return
    setConversationInput('')
    void handleConversationMessage(text, 'typed')
  }

  async function handleStartVoice() {
    if (conversationRequestRef.current || discoveryRequestRef.current) return
    setError('')
    setInputMode('voice')
    if (!capabilities.recognition) {
      setError('Voice recognition is not available in this browser. You can continue with typed input.')
      moveTo('fallback')
      setInputMode('typed')
      return
    }
    try {
      await adapterRef.current?.start(selectedLanguage)
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Voice recognition could not start.')
      moveTo('error')
      setInputMode('typed')
    }
  }

  function handleVoiceButton() {
    if (voiceState === 'listening') {
      adapterRef.current?.stop()
      return
    }
    if (voiceState === 'responding') {
      adapterRef.current?.stopSpeaking()
      moveTo('idle')
      return
    }
    void handleStartVoice()
  }

  function handleCancel() {
    adapterRef.current?.cancel()
    adapterRef.current?.stopSpeaking()
    setTranscript('')
    setResponse('')
    setError('')
    setInputMode('voice')
    moveTo('idle')
  }

  function handleTypedSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = typedText.trim()
    if (!text) return
    setTypedText('')
    void processTranscript(text, 'typed')
  }

  function refreshJourney() {
    const currentJourney = journeyStore.getCurrent()
    if (currentJourney) setJourney({ ...currentJourney, steps: [...currentJourney.steps] })
    setHistoryItems(journeyStore.listJourneys())
    setStorageAvailable(persistenceRef.current?.isAvailable ?? false)
  }

  function openJourney(id: string) {
    discoverySessionRef.current += 1
    discoveryRequestRef.current = false
    conversationSessionRef.current += 1
    adapterRef.current?.cancel()
    adapterRef.current?.stopSpeaking()
    setPendingAISuggestion(null)
    setRetryQuery(null)
    setTaskDraft(null)
    const selected = journeyStore.activateJourney(id)
    if (!selected) return
    setJourney({ ...selected, steps: [...selected.steps] })
    setConversation(selected.conversation ?? [])
    setConversationOpen(Boolean(selected.conversation?.length))
    setScreen('dashboard')
    refreshJourney()
  }

  function startNewJourney() {
    discoverySessionRef.current += 1
    discoveryRequestRef.current = false
    conversationSessionRef.current += 1
    adapterRef.current?.cancel()
    adapterRef.current?.stopSpeaking()
    setPendingAISuggestion(null)
    setRetryQuery(null)
    setTaskDraft(null)
    setJourney(null)
    setConversation([])
    setConversationOpen(false)
    setScreen('dashboard')
    setTranscript('')
    setResponse('')
    setError('')
    setDiscoverySource('')
    setInputMode('voice')
    moveTo('idle')
  }

  function selectLanguage(language: string) {
    setSelectedLanguage(language)
    journeyStore.setLanguage(language)
    refreshJourney()
  }

  function navigateStep(direction: -1 | 1) {
    if (!journey) return
    const index = journey.steps.findIndex((step) => step.id === journey.currentStepId)
    const target = journey.steps[index + direction]
    if (target) {
      journeyStore.setCurrentStep(target.id)
      refreshJourney()
    }
  }

  function activateStep(stepId: string) {
    journeyStore.setCurrentStep(stepId)
    refreshJourney()
    setRoadmapOpen(false)
  }

  function completeCurrentStep() {
    if (!journey) return
    journeyStore.setStepStatus(journey.currentStepId, 'complete')
    refreshJourney()
  }

  function reopenStep(stepId: string) {
    journeyStore.setStepStatus(stepId, 'current')
    refreshJourney()
  }

  const canStartVoice = voiceState === 'idle' || voiceState === 'clarification' || voiceState === 'error' || voiceState === 'fallback'
  const showTypedFallback = inputMode === 'typed' || voiceState === 'fallback' || voiceState === 'error'
  const pendingDomainAction = journey && pendingAISuggestion ? actionForSuggestion(pendingAISuggestion.action, journey) : null
  const pendingActionStep = journey && pendingDomainAction && 'stepId' in pendingDomainAction
    ? journey.steps.find((step) => step.id === pendingDomainAction.stepId)
    : undefined
  const pendingActionLabel = pendingAISuggestion?.action.type.replaceAll('_', ' ')

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="wordmark" type="button" aria-label="Raasta home" onClick={startNewJourney}>
          <span className="wordmark-mark">r</span>
          <span>raasta</span>
        </button>
        <div className="topbar-actions">
          <label className="language-control">
            <span className="sr-only">Language</span>
            <select value={selectedLanguage} onChange={(event) => selectLanguage(event.target.value)}>
              {languageOptions.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
            </select>
          </label>
          <button className="history-link" type="button" aria-label="History" aria-current={screen === 'history' ? 'page' : undefined} onClick={() => setScreen('history')}>
            <HistoryIcon />
            <span>History</span>
          </button>
        </div>
      </header>
      {!storageAvailable && <p className="storage-notice" role="status">Storage is unavailable. Your journeys will remain available for this session only.</p>}

      {screen === 'history' ? <section className="history-page" aria-labelledby="history-title">
        <div className="history-heading">
          <div><p className="eyebrow">Your saved progress</p><h1 id="history-title">Journey history</h1><p>Pick up where you left off, or start a new journey.</p></div>
          <button className="primary-button" type="button" onClick={startNewJourney}>New journey</button>
        </div>
        {historyItems.length === 0 ? <div className="history-empty"><h2>No journeys yet</h2><p>Your journeys and progress will appear here after you begin.</p><button className="primary-button" type="button" onClick={startNewJourney}>Start a journey</button></div> : <ul className="history-list">{historyItems.map((item) => {
          const progress = journeyStore.getProgress(item.id)
          const status = item.status === 'complete' ? 'Completed' : item.id === journeyStore.getActiveId() ? 'Active' : progress.completed ? 'In progress' : 'Not started'
          return <li className="history-card" key={item.id}>
            <div className="history-card-heading"><div><p className="eyebrow">Bank address update</p><h2>{item.title}</h2><p className="history-description">{item.description}</p></div><span className={`history-status ${item.status === 'complete' ? 'is-complete' : ''}`}>{status}</span></div>
            <p className="history-card-progress">{progress.completed} of {progress.total} steps complete</p>
            <p className="history-updated">Last updated <time dateTime={item.updatedAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.updatedAt))}</time></p>
            <button className="secondary-button" type="button" onClick={() => openJourney(item.id)}>{item.status === 'complete' ? 'Review journey' : 'Continue journey'}</button>
          </li>
        })}</ul>}
      </section> : !journey && taskDraft ? <section className="task-preview" aria-labelledby="task-preview-title">
        <div className="task-preview-heading">
          <div>
            <p className="eyebrow">{taskDraft.task_category.replaceAll('_', ' ')} · AI-generated starting guide</p>
            <h1 id="task-preview-title">{taskDraft.task_title}</h1>
            <p className="workspace-intro">{taskDraft.task_description}</p>
          </div>
          <button className="secondary-button" type="button" onClick={startNewJourney}>New request</button>
        </div>
        <p className="task-original"><span>Your request</span> “{taskDraft.original_user_request}”</p>
        <h2 className="task-checkpoints-title">Suggested checkpoints</h2>
        <ol className="task-checkpoints">{taskDraft.checkpoints.map((checkpoint, index) => (
          <li className="task-checkpoint" key={`${index}-${checkpoint.title}`}>
            <span className="task-checkpoint-number" aria-hidden="true">{index + 1}</span>
            <div><h3>{checkpoint.title}</h3><p>{checkpoint.description}</p></div>
          </li>
        ))}</ol>
        <p className="task-guidance-note" role="note">These AI-generated checkpoints are a starting point, not verified official instructions. Confirm current requirements with the relevant institution or government source.</p>
        <p className="conversation-mode" role="status">{discoverySource}</p>
        <button className="primary-button task-new-request" type="button" onClick={startNewJourney}>Describe another task</button>
      </section> : !journey ? <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">A calmer way forward</p>
        <h1 id="page-title">What do you want to get done today?</h1>
        <p className="intro">Tell me in your own words. We’ll figure it out together.</p>

        <div className={`voice-control voice-control-${voiceState}`}>
          <button
            className="voice-button"
            type="button"
            aria-label={voiceState === 'listening' ? 'Stop listening' : voiceState === 'responding' ? 'Stop Raasta speaking' : 'Start speaking to Raasta'}
            aria-pressed={voiceState === 'listening'}
            disabled={!canStartVoice && voiceState !== 'listening' && voiceState !== 'responding'}
            onClick={handleVoiceButton}
          >
            <span className="voice-button-ring" />
            <span className="voice-button-core">
              <MicrophoneIcon />
            </span>
          </button>
        </div>
        <p className="voice-hint" role="status" aria-live="polite">{stateLabels[voiceState]}</p>

        <div className="voice-feedback" aria-live="polite" aria-atomic="true">
          {transcript && <p className="transcript"><span>You said</span> “{transcript}”</p>}
          {response && <p className="response">{response}</p>}
          {discoverySource && response && <p className="conversation-mode" role="status">{discoverySource}</p>}
          {error && <p className="error-message">{error}</p>}
          {taskGenerationPending && <p className="conversation-mode" role="status">Preparing your task guide…</p>}
        </div>

        {showTypedFallback && (
          <form className="typed-fallback" onSubmit={handleTypedSubmit}>
            <label htmlFor="typed-request">Continue with text</label>
            <div className="typed-row">
              <input
                id="typed-request"
                value={typedText}
                onChange={(event) => setTypedText(event.target.value)}
                placeholder="What task would you like help with?"
                autoComplete="off"
                disabled={taskGenerationPending}
              />
              <button type="submit" disabled={taskGenerationPending}>Send</button>
            </div>
          </form>
        )}

        {canStartVoice && !showTypedFallback && (
          <button className="text-action" type="button" onClick={() => setInputMode('typed')}>
            Type your request instead
          </button>
        )}
        {voiceState === 'listening' && (
          <button className="text-action" type="button" onClick={handleCancel}>Cancel</button>
        )}
        {voiceState === 'responding' && (
          <button className="text-action" type="button" onClick={() => { adapterRef.current?.stopSpeaking(); moveTo('idle') }}>Stop response</button>
        )}
      </section> : <section className="workspace" aria-labelledby="journey-title">
        <div className="workspace-heading">
          <div>
            <p className="eyebrow">Illustrative guidance · requirements vary by bank</p>
            <h1 id="journey-title">{journey.title}</h1>
            <p className="workspace-intro">{journey.description}</p>
          </div>
          <div className="workspace-heading-actions"><button className="secondary-button" type="button" onClick={startNewJourney}>New journey</button><button className="roadmap-button" type="button" onClick={openRoadmap}>Steps to Follow</button></div>
        </div>

        {(() => {
          const progress = journeyStore.getProgress()
          const stepIndex = journey.steps.findIndex((step) => step.id === journey.currentStepId)
          const currentStep = journey.steps[stepIndex]
          return <>
            <div className="progress-block" aria-label={`Progress: ${progress.completed} of ${progress.total} steps complete`}>
              <div className="progress-label"><span>Your progress</span><span>{progress.completed} of {progress.total} complete</span></div>
              <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.completed} aria-label="Journey progress">
                <span style={{ width: `${progress.percentage}%` }} />
              </div>
            </div>

            {journey.status === 'complete' || !currentStep ? <div className="completion-panel" role="status">
              <p className="step-kicker">Journey complete</p>
              <h2>You’ve reached the end of this guide.</h2>
              <p>Check directly with your bank to confirm the address update is reflected in its records.</p>
              <button type="button" className="secondary-button" onClick={openRoadmap}>Review all steps</button>
            </div> : <>
              <article className="current-step" aria-labelledby="current-step-title">
                <div className="step-heading">
                  <span className="step-kicker">Step {stepIndex + 1} of {journey.steps.length}</span>
                  <span className="current-badge">Current step</span>
                </div>
                <h2 id="current-step-title">{currentStep.title}</h2>
                <p className="step-description">{currentStep.description}</p>
                <ol className="instruction-list">{currentStep.instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}</ol>
                {currentStep.preparation && <details className="preparation-details">
                  <summary>Before you begin</summary>
                  <ul>{currentStep.preparation.map((item) => <li key={item}>{item}</li>)}</ul>
                </details>}
                <p className="illustrative-note">This is general illustrative guidance. Confirm the current process and accepted documents with your bank.</p>
                <div className="step-actions">
                  <button className="secondary-button" type="button" onClick={() => navigateStep(-1)} disabled={stepIndex === 0}>Previous</button>
                  <button className="primary-button" type="button" onClick={completeCurrentStep}>Mark step complete</button>
                  <button className="secondary-button next-button" type="button" onClick={() => navigateStep(1)} disabled={stepIndex >= journey.steps.length - 1}>Next</button>
                </div>
              </article>
              <div className="checklist-section">
                <h2>Checklist</h2>
                <ul className="checklist">{journey.steps.map((step, index) => <li key={step.id} className={step.status === 'current' ? 'checklist-item is-current' : 'checklist-item'}>
                  <button type="button" className="checklist-select" onClick={() => activateStep(step.id)} aria-current={step.status === 'current' ? 'step' : undefined}>
                    <span className={`checkmark checkmark-${step.status}`} aria-hidden="true">{step.status === 'complete' ? '✓' : index + 1}</span>
                    <span><strong>{step.title}</strong><small>{step.status === 'complete' ? 'Completed' : step.status === 'current' ? 'Focus now' : 'Up next'}</small></span>
                  </button>
                  {step.status === 'complete' && <button className="reopen-button" type="button" onClick={() => reopenStep(step.id)}>Reopen</button>}
                </li>)}</ul>
              </div>
            </>}
          </>
        })()}
        <section className="conversation-panel" aria-labelledby="conversation-title">
          <button className="conversation-toggle" type="button" aria-expanded={conversationOpen} onClick={() => setConversationOpen((open) => !open)}>
            <span><strong id="conversation-title">Ask Raasta anything</strong><small>Questions about this journey</small></span>
            <span aria-hidden="true">{conversationOpen ? '−' : '+'}</span>
          </button>
          {conversationOpen && <div className="conversation-content">
            <div className="message-list" aria-live="polite" aria-label="Conversation">
              {conversation.length === 0 ? <p className="conversation-empty">Ask a question about the current step or your bank address update.</p> : conversation.map((message, index) => <article key={`${index}-${message.role}`} className={`message message-${message.role}`}>
                <strong>{message.role === 'user' ? 'You' : 'Raasta'}</strong><p>{message.text}</p>
              </article>)}
            </div>
            <form className="conversation-form" onSubmit={submitConversation}>
              <label className="sr-only" htmlFor="conversation-input">Ask Raasta a question</label>
              <input id="conversation-input" value={conversationInput} onChange={(event) => setConversationInput(event.target.value)} placeholder="Ask a follow-up question" disabled={aiRequestPending} />
              <button type="submit" aria-label="Send question" disabled={aiRequestPending}>Send</button>
              <button type="button" className="conversation-mic" aria-label="Ask by voice" onClick={() => { void handleStartVoice() }} disabled={!capabilities.recognition || aiRequestPending}>Mic</button>
            </form>
            <p className={`conversation-mode conversation-mode-${conversationMode}`} role="status" aria-live="polite">
              {conversationMode === 'thinking' ? 'Raasta is thinking…'
                : conversationMode === 'ai' ? fallbackNotice
                  : conversationMode === 'fallback' ? fallbackNotice
                    : conversationMode === 'action' ? 'Raasta updated the journey using its checklist rules.' : ''}
            </p>
            {conversationMode === 'fallback' && retryQuery && <button type="button" className="conversation-retry" onClick={retryAI} disabled={aiRequestPending}>Retry with AI</button>}
            {pendingAISuggestion && pendingDomainAction && <div className="ai-action-confirmation" role="group" aria-label="Confirm suggested journey action">
              <p>Raasta suggests {pendingActionLabel}{pendingActionStep ? `: ${pendingActionStep.title}` : ''}. Your journey has not changed.</p>
              <button type="button" className="primary-button" onClick={confirmAISuggestion}>Confirm action</button>
              <button type="button" className="secondary-button" onClick={dismissAISuggestion}>Not now</button>
            </div>}
            {undoAvailable && <button className="conversation-undo" type="button" onClick={() => undoAction()}>Undo last step update</button>}
            {voiceState === 'listening' && <p className="conversation-status" role="status">Listening for your question… <button type="button" onClick={() => adapterRef.current?.stop()}>Stop</button></p>}
            {voiceState === 'processing' && <p className="conversation-status" role="status">Understanding your question…</p>}
          </div>}
        </section>
      </section>}

      {roadmapOpen && journey && <div className="roadmap-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeRoadmap() }}>
        <section ref={roadmapDialogRef} className="roadmap-dialog" role="dialog" aria-modal="true" aria-labelledby="roadmap-title" tabIndex={-1} onKeyDown={(event) => {
          if (event.key === 'Escape') { event.preventDefault(); closeRoadmap(); return }
          if (event.key === 'Tab') {
            const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'))
            const first = focusable[0]
            const last = focusable[focusable.length - 1]
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
          }
        }}>
          <div className="roadmap-header"><div><p className="eyebrow">Your journey</p><h2 id="roadmap-title">Steps to Follow</h2></div><button className="close-button" type="button" aria-label="Close roadmap" onClick={closeRoadmap}>×</button></div>
          <ol className="roadmap-list">{journey.steps.map((step, index) => <li key={step.id} className={`roadmap-step roadmap-${step.status}`}>
            <span className="roadmap-marker" aria-hidden="true">{step.status === 'complete' ? '✓' : index + 1}</span>
            <div className="roadmap-copy"><span className="roadmap-status">{step.status === 'complete' ? 'Completed' : step.status === 'current' ? 'Current step' : 'Upcoming'}</span><h3>{step.title}</h3><p>{step.description}</p></div>
            {step.status === 'complete' ? <button type="button" className="roadmap-action" onClick={() => { reopenStep(step.id); closeRoadmap() }}>Reopen</button> : <button type="button" className="roadmap-action" onClick={() => { activateStep(step.id); closeRoadmap() }}>{step.status === 'current' ? 'Return' : 'Go to step'}</button>}
          </li>)}</ol>
        </section>
      </div>}

      {!journey && <section className="reassurance" aria-label="Raasta voice capability">
        <span className="reassurance-dot" />
        <p>{capabilities.recognition ? `Voice ready · ${selectedLanguageLabel}` : 'Voice unavailable · typed fallback ready'} · {foundationCapabilities.join(' · ')}</p>
      </section>}

      {!capabilities.synthesisLanguage && capabilities.synthesis && (
        <p className="capability-note">Speech output for {selectedLanguageLabel} may not be available in this browser. Raasta will always show the response as text.</p>
      )}

      <footer className="footer-note">
        <span>Voice-first guidance for everyday paperwork</span>
        <span className="footer-divider" aria-hidden="true" />
        <span>Demo mode</span>
      </footer>
    </main>
  )
}
