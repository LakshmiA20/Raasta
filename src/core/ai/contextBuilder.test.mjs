import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAIConversationContext, buildAITaskConversationContext } from './contextBuilder.ts'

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
  assert.equal(context.interactionMode, 'typed')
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
  assert.equal(context.recentMessages.some((message) => /another task|password|unsafe-secret/i.test(message.text)), false)
  assert.equal(context.interactionMode, 'voice')
  assert.equal(context.language, 'hi-IN')
})
