import { useState, type FormEvent } from 'react'
import type { GeneratedTask, TaskConversationHistory, VoiceState } from '../core/types'
import { getGeneratedTaskProgress, getNextPendingCheckpoint } from '../core/tasks/generatedTask'

type TaskWorkspaceProps = {
  task: GeneratedTask
  conversation: TaskConversationHistory
  conversationPending: boolean
  conversationNotice: string
  voiceState: VoiceState
  voiceAvailable: boolean
  onSetCheckpointCompleted: (checkpointId: string, completed: boolean) => void
  onSendMessage: (text: string) => void
  onAskByVoice: () => void
  onStopVoice: () => void
  onFinishTask: () => void
  onStartNewTask: () => void
}

export function TaskWorkspace({
  task,
  conversation,
  conversationPending,
  conversationNotice,
  voiceState,
  voiceAvailable,
  onSetCheckpointCompleted,
  onSendMessage,
  onAskByVoice,
  onStopVoice,
  onFinishTask,
  onStartNewTask,
}: TaskWorkspaceProps) {
  const progress = getGeneratedTaskProgress(task)
  const nextPendingCheckpoint = getNextPendingCheckpoint(task)
  const category = task.category.replaceAll('_', ' ')
  const [message, setMessage] = useState('')

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = message.trim()
    if (!text || conversationPending) return
    setMessage('')
    onSendMessage(text)
  }

  return (
    <section className="task-workspace" aria-labelledby="task-workspace-title">
      <div className="task-workspace-heading">
        <div>
          <p className="eyebrow">{category} · AI-generated starting guide</p>
          <h1 id="task-workspace-title">{task.title}</h1>
          <p className="workspace-intro">{task.description}</p>
        </div>
        <div className="task-workspace-actions">
          <button className="secondary-button" type="button" onClick={onStartNewTask}>Describe another task</button>
          <button className="finish-task-button" type="button" onClick={onFinishTask}>Finish Task</button>
        </div>
      </div>

      <p className="task-original"><span>Your request</span> “{task.originalRequest}”</p>

      <div className="progress-block">
        <div className="progress-label">
          <span>Checkpoint progress</span>
          <span>{progress.completed} of {progress.total} complete</span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.completed}
          aria-label="Task checkpoint progress"
        >
          <span style={{ width: `${progress.percentage}%` }} />
        </div>
      </div>

      <p className="task-next-checkpoint" role="status" aria-live="polite">
        {nextPendingCheckpoint
          ? <><strong>Next checkpoint:</strong> {nextPendingCheckpoint.title}</>
          : <strong>All checkpoints complete</strong>}
      </p>

      <h2 className="task-checkpoints-title">Checkpoints</h2>
      <ol className="task-checkpoints">
        {task.checkpoints.map((checkpoint, index) => (
          <li
            className="task-checkpoint-item"
            key={checkpoint.id}
            data-next={nextPendingCheckpoint?.id === checkpoint.id || undefined}
          >
            <button
              className={`task-checkpoint${checkpoint.completed ? ' is-complete' : ''}${nextPendingCheckpoint?.id === checkpoint.id ? ' is-next' : ''}`}
              type="button"
              aria-pressed={checkpoint.completed}
              aria-label={`${checkpoint.completed ? 'Reopen' : 'Mark complete'} checkpoint ${index + 1}: ${checkpoint.title}`}
              onClick={() => onSetCheckpointCompleted(checkpoint.id, !checkpoint.completed)}
            >
              <span className="task-checkpoint-number" aria-hidden="true">{checkpoint.completed ? '✓' : index + 1}</span>
              <span className="task-checkpoint-copy">
                <strong>{checkpoint.title}</strong>
                <span>{checkpoint.description}</span>
                <small>{checkpoint.completed ? 'Completed · select to undo' : 'Pending · select when complete'}</small>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <p className="task-guidance-note" role="note">
        These AI-generated checkpoints are a starting point, not verified official instructions. Confirm current requirements with the relevant institution or government source.
      </p>

      <section className="conversation-panel task-conversation" aria-labelledby="task-conversation-title">
        <div className="conversation-toggle">
          <span><strong id="task-conversation-title">Ask about this task</strong><small>Raasta uses your request, checkpoints, and this task’s conversation.</small></span>
        </div>
        <div className="conversation-content">
          <div className="message-list" aria-live="polite" aria-label="Task conversation">
            {conversation.length === 0
              ? <p className="conversation-empty">Ask what a checkpoint means, what to do next, or what to prepare.</p>
              : conversation.map((item, index) => <article
                key={`${index}-${item.role}`}
                className={`message message-${item.role === 'user' ? 'user' : 'assistant'}`}
              >
                <strong>{item.role === 'user' ? 'You' : 'Raasta'}</strong>
                <p>{item.text}</p>
              </article>)}
          </div>
          <form className="conversation-form" onSubmit={submitMessage}>
            <label className="sr-only" htmlFor="task-conversation-input">Ask Raasta about this task</label>
            <input
              id="task-conversation-input"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Ask a follow-up question"
              maxLength={1600}
              disabled={conversationPending}
            />
            <button type="submit" disabled={conversationPending || !message.trim()}>Send</button>
            <button
              type="button"
              className="conversation-mic"
              aria-label={voiceState === 'listening' ? 'Stop listening' : 'Ask about this task by voice'}
              onClick={voiceState === 'listening' ? onStopVoice : onAskByVoice}
              disabled={conversationPending || (voiceState !== 'listening' && (voiceState === 'processing' || voiceState === 'responding' || !voiceAvailable))}
            >
              {voiceState === 'listening' ? 'Stop' : 'Mic'}
            </button>
          </form>
          <p className="conversation-mode" role="status" aria-live="polite">
            {voiceState === 'listening' ? 'Listening for your task question…'
              : voiceState === 'processing' && !conversationPending ? 'Understanding your question…'
                : conversationPending ? 'Raasta is thinking…' : conversationNotice}
          </p>
        </div>
      </section>
    </section>
  )
}
