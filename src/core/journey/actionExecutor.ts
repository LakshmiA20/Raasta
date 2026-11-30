import type { Journey } from '../types'
import type { JourneyStore } from './JourneyStore'
import type { JourneyAction } from './actionRecognizer'

export type ActionExecution = { journey: Journey; message: string; undoAvailable: boolean } | { journey?: Journey; message: string; undoAvailable: false }

export function executeJourneyAction(action: JourneyAction, store: JourneyStore): ActionExecution {
  const journey = store.getCurrent()
  if (!journey) return { message: 'There is no active journey to update.', undoAvailable: false }
  if (action.kind === 'clarify') return { journey, message: action.message, undoAvailable: false }
  if (action.kind === 'not-action') return { journey, message: '', undoAvailable: false }
  if (action.kind === 'undo') {
    const restored = store.undoLastMutation()
    return restored
      ? { journey: restored, message: 'Done. I undid the last step update.', undoAvailable: false }
      : { journey, message: 'There is no step update available to undo.', undoAvailable: false }
  }
  if (action.confidence < 0.8) return { journey, message: 'I’m not sure which action you want. Could you say that another way?', undoAvailable: false }
  const step = journey.steps.find((item) => item.id === action.stepId)
  if (!step) return { journey, message: 'I could not find that step in this guide.', undoAvailable: false }
  if (action.kind === 'navigate') {
    const updated = store.setCurrentStep(step.id)
    return { journey: updated, message: `You’re now on step ${updated.steps.findIndex((item) => item.id === step.id) + 1}: ${step.title}.`, undoAvailable: false }
  }
  if (action.kind === 'complete-step') {
    if (step.status === 'complete') return { journey, message: `“${step.title}” is already marked complete.`, undoAvailable: false }
    const updated = store.setStepStatus(step.id, 'complete')
    const progress = store.getProgress()
    return { journey: updated, message: `Done. I marked “${step.title}” complete. You’ve completed ${progress.completed} out of ${progress.total} steps.`, undoAvailable: true }
  }
  if (step.status !== 'complete') return { journey, message: `“${step.title}” is not marked complete.`, undoAvailable: false }
  const updated = store.setStepStatus(step.id, 'current')
  const progress = store.getProgress()
  return { journey: updated, message: `Done. I reopened “${step.title}”. You’ve completed ${progress.completed} out of ${progress.total} steps.`, undoAvailable: true }
}
