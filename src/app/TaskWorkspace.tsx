import type { GeneratedTask } from '../core/types'
import { getGeneratedTaskProgress } from '../core/tasks/generatedTask'

type TaskWorkspaceProps = {
  task: GeneratedTask
  onToggleCheckpoint: (checkpointId: string) => void
  onStartNewTask: () => void
}

export function TaskWorkspace({ task, onToggleCheckpoint, onStartNewTask }: TaskWorkspaceProps) {
  const progress = getGeneratedTaskProgress(task)
  const category = task.category.replaceAll('_', ' ')

  return (
    <section className="task-workspace" aria-labelledby="task-workspace-title">
      <div className="task-workspace-heading">
        <div>
          <p className="eyebrow">{category} · AI-generated starting guide</p>
          <h1 id="task-workspace-title">{task.title}</h1>
          <p className="workspace-intro">{task.description}</p>
        </div>
        <button className="secondary-button" type="button" onClick={onStartNewTask}>Describe another task</button>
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

      <h2 className="task-checkpoints-title">Checkpoints</h2>
      <ol className="task-checkpoints">
        {task.checkpoints.map((checkpoint, index) => (
          <li className="task-checkpoint-item" key={checkpoint.id}>
            <button
              className={`task-checkpoint${checkpoint.completed ? ' is-complete' : ''}`}
              type="button"
              aria-pressed={checkpoint.completed}
              aria-label={`${checkpoint.completed ? 'Reopen' : 'Mark complete'} checkpoint ${index + 1}: ${checkpoint.title}`}
              onClick={() => onToggleCheckpoint(checkpoint.id)}
            >
              <span className="task-checkpoint-number" aria-hidden="true">{checkpoint.completed ? '✓' : index + 1}</span>
              <span className="task-checkpoint-copy">
                <strong>{checkpoint.title}</strong>
                <span>{checkpoint.description}</span>
                <small>{checkpoint.completed ? 'Completed · select to reopen' : 'Select when complete'}</small>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <p className="task-guidance-note" role="note">
        These AI-generated checkpoints are a starting point, not verified official instructions. Confirm current requirements with the relevant institution or government source.
      </p>
    </section>
  )
}
