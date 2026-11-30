import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAIConversationContext, buildAITaskConversationContext } from './contextBuilder.ts'
import { setGeneratedCheckpointCompleted } from '../tasks/generatedTask.ts'

const journey = {
  id: 'j', title: 'Update address', description: 'Illustrative guidance', status: 'active', currentStepId: 's1',
  steps: [{ id: 's1', title: 'Check proof', description: 'Ask your bank.', instructions: [], status: 'current' }],
}

test('AI context is bounded and filters identity content while redacting long numbers', () => {
  const messages = [
    { role: 'user', text: 'My Aadhaar number is 123456789012' },
    ...Array.from({ length: 14 }, (_, index) => ({ role: 'user', text: `Follow-up ${index} ref 12345678` })),
  ]
  const context = buildAIConversationContext(journey, messages, 'en-IN', 'voice')
  assert.equal(context.recentMessages.length, 12)
  assert.equal(context.recentMessages.some((message) => /aadhaar/i.test(message.text)), false)
  assert.equal(context.recentMessages[0].text, 'Follow-up 2 ref [redacted number]')
  assert.equal(context.interactionMode, 'voice')
})

test('task context includes task identity, original request, and checkpoint completion state', () => {
  const task = {
    id: 'task-one',
    title: 'Update an identity document',
    description: 'Illustrative preparation guidance.',
    category: 'government_id',
    originalRequest: 'I need help updating my document.',
    checkpoints: [
      { id: 'checkpoint-done', title: 'Check requirements', description: 'Review official guidance.', completed: true },
      { id: 'checkpoint-open', title: 'Prepare materials', description: 'Gather the needed materials.', completed: false },
    ],
  }

  const context = buildAITaskConversationContext(task, [], 'en-IN', 'typed')

  assert.equal(context.taskId, task.id)
  assert.equal(context.title, task.title)
  assert.equal(context.description, task.description)
  assert.equal(context.category, task.category)
  assert.equal(context.originalUserRequest, task.originalRequest)
  assert.deepEqual(context.checkpoints.map(({ id, description, completed }) => ({ id, description, completed })), [
    { id: 'checkpoint-done', description: 'Review official guidance.', completed: true },
    { id: 'checkpoint-open', description: 'Gather the needed materials.', completed: false },
  ])
  assert.deepEqual(context.progress, { completed: 1, total: 2, percentage: 50 })
  assert.equal(context.nextPendingCheckpoint.id, 'checkpoint-open')
  assert.equal(context.interactionMode, 'typed')
})

test('task conversation context resolves next and referenced checkpoints from the latest task state', () => {
  const task = {
    id: 'task-one',
    title: 'Prepare an application',
    description: 'Illustrative application guidance.',
    category: 'application',
    originalRequest: 'Help me prepare an application.',
    checkpoints: [
      { id: 'first', title: 'First checkpoint', description: 'First details.', completed: false },
      { id: 'second', title: 'Second checkpoint', description: 'Second details.', completed: false },
      { id: 'last', title: 'Final checkpoint', description: 'Final details.', completed: false },
    ],
  }
  const completedFirst = setGeneratedCheckpointCompleted(task, 'first', true)
  const nextContext = buildAITaskConversationContext(completedFirst, [], 'en-IN', 'typed', 'What should I do next?')
  assert.deepEqual(nextContext.progress, { completed: 1, total: 3, percentage: 33 })
  assert.equal(nextContext.checkpoints[0].completed, true)
  assert.equal(nextContext.nextPendingCheckpoint.id, 'second')
  assert.equal(nextContext.referencedCheckpoint, null)

  for (const [message, expectedId] of [
    ['Explain the first step.', 'first'],
    ['What does the second step mean?', 'second'],
    ['Tell me about the last checkpoint.', 'last'],
    ['What is the final step?', 'last'],
    ['Explain checkpoint two.', 'second'],
  ]) {
    assert.equal(buildAITaskConversationContext(task, [], 'en-IN', 'typed', message).referencedCheckpoint.id, expectedId)
  }

  const completedTask = task.checkpoints.reduce(
    (current, checkpoint) => setGeneratedCheckpointCompleted(current, checkpoint.id, true),
    task,
  )
  const completeContext = buildAITaskConversationContext(completedTask, [], 'en-IN', 'typed', 'What should I do next?')
  assert.equal(completeContext.progress.percentage, 100)
  assert.equal(completeContext.nextPendingCheckpoint, null)

  const reopenedTask = setGeneratedCheckpointCompleted(completedTask, 'second', false)
  const reopenedContext = buildAITaskConversationContext(reopenedTask, [], 'en-IN', 'typed', 'What should I do next?')
  assert.equal(reopenedContext.checkpoints[1].completed, false)
  assert.deepEqual(reopenedContext.progress, { completed: 2, total: 3, percentage: 67 })
  assert.equal(reopenedContext.nextPendingCheckpoint.id, 'second')
})

test('task context includes only bounded, sanitized messages associated with its task', () => {
  const task = {
    id: 'task-one',
    title: 'Prepare an application',
    description: 'Illustrative application guidance.',
    category: 'application',
    originalRequest: 'Help me prepare an application.',
    checkpoints: [
      { id: 'checkpoint-one', title: 'Review requirements', description: 'Check the official source.', completed: false },
    ],
  }
  const messages = [
    { taskId: 'task-one', role: 'user', text: 'My password is unsafe-secret.' },
    { taskId: 'task-one', role: 'user', text: 'My PAN is ABCDE1234F.' },
    { taskId: 'task-two', role: 'assistant', text: 'This belongs to another task.' },
    ...Array.from({ length: 14 }, (_, index) => ({
      taskId: 'task-one',
      role: index % 2 === 0 ? 'user' : 'assistant',
      text: `Task one message ${index} ref 12345678`,
    })),
  ]

  const context = buildAITaskConversationContext(task, messages, 'hi-IN', 'voice')

  assert.equal(context.recentMessages.length, 12)
  assert.equal(context.recentMessages[0].text, 'Task one message 2 ref [redacted number]')
  assert.equal(context.recentMessages.every((message) => message.taskId === task.id), true)
  assert.equal(context.recentMessages.some((message) => /another task|password|unsafe-secret|PAN is/i.test(message.text)), false)
  assert.equal(context.interactionMode, 'voice')
  assert.equal(context.language, 'hi-IN')
})

test('task conversation history filters disclosed credentials and identifiers but preserves general topic questions', () => {
  const task = {
    id: 'task-one',
    title: 'Prepare an application',
    description: 'Illustrative guidance.',
    category: 'application',
    originalRequest: 'Help me prepare an application.',
    checkpoints: [{ id: 'checkpoint-one', title: 'Review requirements', description: 'Check the official source.', completed: false }],
  }
  const messages = [
    { taskId: task.id, role: 'user', text: 'My OTP is 123456.' },
    { taskId: task.id, role: 'user', text: 'My password is unsafe-secret.' },
    { taskId: task.id, role: 'user', text: 'My account credentials are unsafe-secret.' },
    { taskId: task.id, role: 'user', text: 'My Aadhaar number is 123456789012.' },
    { taskId: task.id, role: 'user', text: 'My PAN is ABCDE1234F.' },
    { taskId: task.id, role: 'user', text: 'How do I update my Aadhaar address?' },
    { taskId: task.id, role: 'user', text: 'Can I use a PAN card for this?' },
    { taskId: task.id, role: 'user', text: 'Where should I enter an OTP?' },
    { taskId: task.id, role: 'user', text: 'What if I forgot my password?' },
  ]

  const context = buildAITaskConversationContext(task, messages, 'en-IN', 'typed')

  assert.deepEqual(context.recentMessages.map(({ text }) => text), messages.slice(5).map(({ text }) => text))
})
