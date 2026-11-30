import AsyncStorage from '@react-native-async-storage/async-storage'
import type { TaskHistoryItem } from './types'

const HISTORY_KEY = 'raasta-mobile.task-history.v1'
const MAX_HISTORY_ITEMS = 30
const taskCategories = new Set(['banking', 'government_id', 'application', 'licensing', 'other'])

export async function loadHistory(): Promise<TaskHistoryItem[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY)
  if (!raw) return []
  const value: unknown = JSON.parse(raw)
  if (!Array.isArray(value)) throw new Error('Saved mobile history has an unexpected format.')
  return value.filter((item): item is TaskHistoryItem => {
    if (!item || typeof item !== 'object') return false
    const task = item as Partial<TaskHistoryItem>
    return typeof task.id === 'string'
      && typeof task.title === 'string'
      && typeof task.description === 'string'
      && typeof task.originalRequest === 'string'
      && taskCategories.has(String(task.category))
      && typeof task.createdAt === 'string'
      && typeof task.updatedAt === 'string'
      && Array.isArray(task.checkpoints)
      && task.checkpoints.every((checkpoint) => checkpoint
        && typeof checkpoint.id === 'string'
        && typeof checkpoint.title === 'string'
        && typeof checkpoint.description === 'string'
        && typeof checkpoint.completed === 'boolean')
  }).slice(0, MAX_HISTORY_ITEMS)
}

export async function saveHistory(history: TaskHistoryItem[]): Promise<void> {
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY_ITEMS)))
}
