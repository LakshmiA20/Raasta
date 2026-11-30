import type { PersistedState } from '../types'

/** Storage boundary used by journey state; UI components must not access storage directly. */
export interface PersistenceAdapter {
  load(): PersistedState | null
  save(state: PersistedState): boolean
  clear(): boolean
}
