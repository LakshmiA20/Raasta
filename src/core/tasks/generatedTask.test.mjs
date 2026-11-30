import test from 'node:test'
import assert from 'node:assert/strict'
import { createGeneratedTask, getGeneratedTaskProgress, toggleGeneratedCheckpoint } from './generatedTask.ts'

const draft = {
  task_title: 'Opening a savings account',
  task_description: 'Prepare to apply and verify current requirements.',
  task_category: 'banking',
  original_user_request: 'Help me open a savings account.',
  checkpoints: [
    { title: 'Choose an account type', description: 'Compare available account options.' },
    { title: 'Check current requirements', description: 'Confirm requirements with the institution.' },
    { title: 'Prepare an application', description: 'Use the institution’s official application channel.' },
  ],
  clarification_required: false,
  clarification_question: null,
}

function createIdSequence() {
  let nextId = 0
  return () => `generated-${++nextId}`
}

test('creates a workspace-ready task with stable unique checkpoint IDs and draft details', () => {
  const task = createGeneratedTask(draft, createIdSequence())

  assert.equal(task.title, draft.task_title)
  assert.equal(task.description, draft.task_description)
  assert.equal(task.category, draft.task_category)
  assert.deepEqual(task.checkpoints.map(({ title, description, completed }) => ({ title, description, completed })), [
    { ...draft.checkpoints[0], completed: false },
    { ...draft.checkpoints[1], completed: false },
    { ...draft.checkpoints[2], completed: false },
  ])
  assert.equal(new Set([task.id, ...task.checkpoints.map((checkpoint) => checkpoint.id)]).size, 4)
})

test('completes and reopens a checkpoint without changing its ID or other checkpoints', () => {
  const task = createGeneratedTask(draft, createIdSequence())
  const [first, second, third] = task.checkpoints

  const completed = toggleGeneratedCheckpoint(task, first.id)
  assert.equal(completed.checkpoints[0].completed, true)
  assert.equal(completed.checkpoints[0].id, first.id)
  assert.equal(completed.checkpoints[1].completed, false)
  assert.equal(completed.checkpoints[2].completed, false)

  const reopened = toggleGeneratedCheckpoint(completed, first.id)
  assert.equal(reopened.checkpoints[0].completed, false)
  assert.deepEqual(reopened.checkpoints.map((checkpoint) => checkpoint.id), [first.id, second.id, third.id])
})

test('calculates generated-task progress from completed checkpoints', () => {
  const task = createGeneratedTask(draft, createIdSequence())
  assert.deepEqual(getGeneratedTaskProgress(task), { completed: 0, total: 3, percentage: 0 })

  const oneComplete = toggleGeneratedCheckpoint(task, task.checkpoints[0].id)
  assert.deepEqual(getGeneratedTaskProgress(oneComplete), { completed: 1, total: 3, percentage: 33 })

  const allComplete = oneComplete.checkpoints.slice(1).reduce(
    (currentTask, checkpoint) => toggleGeneratedCheckpoint(currentTask, checkpoint.id),
    oneComplete,
  )
  assert.deepEqual(getGeneratedTaskProgress(allComplete), { completed: 3, total: 3, percentage: 100 })
})

test('keeps independently generated tasks and their checkpoint actions isolated', () => {
  const idFactory = createIdSequence()
  const firstTask = createGeneratedTask(draft, idFactory)
  const secondTask = createGeneratedTask({ ...draft, task_title: 'Applying for a licence' }, idFactory)
  const changedFirstTask = toggleGeneratedCheckpoint(firstTask, firstTask.checkpoints[0].id)

  assert.notEqual(firstTask.id, secondTask.id)
  assert.notEqual(firstTask.checkpoints[0].id, secondTask.checkpoints[0].id)
  assert.equal(changedFirstTask.checkpoints[0].completed, true)
  assert.equal(secondTask.checkpoints[0].completed, false)
  assert.equal(firstTask.checkpoints[0].completed, false)
})
