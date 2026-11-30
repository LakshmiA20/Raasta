import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  askTaskQuestion,
  createTask,
  describeApiError,
  generateTask,
  getInitialApiBaseUrl,
} from './api'
import { loadHistory, saveHistory } from './history'
import type { GeneratedTask, TaskHistoryItem, TaskMessage } from './types'

type AppContextValue = {
  authenticated: boolean
  apiBaseUrl: string
  setApiBaseUrl: (value: string) => void
  goal: string
  setGoal: (value: string) => void
  task: GeneratedTask | null
  history: TaskHistoryItem[]
  messages: TaskMessage[]
  chatText: string
  setChatText: (value: string) => void
  loading: boolean
  chatLoading: boolean
  historyLoaded: boolean
  error: string
  notice: string
  clearError: () => void
  openDemo: () => void
  logout: () => void
  startTask: () => Promise<boolean>
  askQuestion: () => Promise<void>
  updateCheckpoint: (checkpointId: string) => Promise<void>
  openHistoryTask: (item: TaskHistoryItem) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false)
  const [apiBaseUrl, setApiBaseUrl] = useState(getInitialApiBaseUrl())
  const [goal, setGoal] = useState('')
  const [task, setTask] = useState<GeneratedTask | null>(null)
  const [history, setHistory] = useState<TaskHistoryItem[]>([])
  const [messages, setMessages] = useState<TaskMessage[]>([])
  const [chatText, setChatText] = useState('')
  const [loading, setLoading] = useState(false)
  const [chatLoading, setChatLoading] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    loadHistory()
      .then((items) => {
        if (active) setHistory(items)
      })
      .catch(() => {
        if (active) setError('Local history could not be loaded. You can still create a task in this session.')
      })
      .finally(() => {
        if (active) setHistoryLoaded(true)
      })
    return () => { active = false }
  }, [])

  async function persistHistory(next: TaskHistoryItem[]) {
    const boundedHistory = next.slice(0, 30)
    setHistory(boundedHistory)
    try {
      await saveHistory(boundedHistory)
      setNotice('History is saved only on this device. It is not synced to an account or backend.')
    } catch {
      setNotice('Device storage is unavailable. This task will remain only for the current app session.')
    }
  }

  async function startTask(): Promise<boolean> {
    const request = goal.trim()
    if (!request) {
      setError('Describe what you want to get done first.')
      return false
    }
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const draft = await generateTask(apiBaseUrl, request)
      if (draft.status === 'clarification') {
        setError(draft.clarification_question ?? 'Please add a little more detail and try again.')
        return false
      }
      const newTask = createTask(draft)
      setTask(newTask)
      setMessages([])
      setGoal('')
      await persistHistory([newTask, ...history.filter((item) => item.id !== newTask.id)])
      return true
    } catch (requestError) {
      setError(describeApiError(requestError))
      return false
    } finally {
      setLoading(false)
    }
  }

  async function updateCheckpoint(checkpointId: string) {
    if (!task) return
    const updatedTask: GeneratedTask = {
      ...task,
      updatedAt: new Date().toISOString(),
      checkpoints: task.checkpoints.map((checkpoint) => checkpoint.id === checkpointId
        ? { ...checkpoint, completed: !checkpoint.completed }
        : checkpoint),
    }
    setTask(updatedTask)
    await persistHistory([updatedTask, ...history.filter((item) => item.id !== updatedTask.id)])
  }

  async function askQuestion() {
    const text = chatText.trim()
    if (!task || !text || chatLoading) return
    setError('')
    setChatText('')
    setChatLoading(true)
    const userMessage: TaskMessage = { taskId: task.id, role: 'user', text }
    const recent = [...messages, userMessage]
    setMessages(recent)
    try {
      const answer = await askTaskQuestion(apiBaseUrl, task, recent, text)
      setMessages((current) => [...current, { taskId: task.id, role: 'assistant' as const, text: answer }].slice(-40))
    } catch (requestError) {
      setError(describeApiError(requestError))
    } finally {
      setChatLoading(false)
    }
  }

  function openHistoryTask(item: TaskHistoryItem) {
    setTask(item)
    setMessages([])
    setError('')
    setNotice('This task history is stored locally on this device only.')
  }

  function logout() {
    setAuthenticated(false)
    setTask(null)
    setMessages([])
    setGoal('')
    setError('')
    setNotice('')
  }

  const value: AppContextValue = {
    authenticated,
    apiBaseUrl,
    setApiBaseUrl,
    goal,
    setGoal,
    task,
    history,
    messages,
    chatText,
    setChatText,
    loading,
    chatLoading,
    historyLoaded,
    error,
    notice,
    clearError: () => setError(''),
    openDemo: () => setAuthenticated(true),
    logout,
    startTask,
    askQuestion,
    updateCheckpoint,
    openHistoryTask,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useRaasta(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useRaasta must be used inside AppProvider.')
  return context
}
