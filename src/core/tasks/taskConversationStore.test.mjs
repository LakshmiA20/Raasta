import test from 'node:test'
import assert from 'node:assert/strict'
import { TaskConversationStore } from './taskConversationStore.ts'

test('stores user and assistant messages independently for each task', () => {
  const store = new TaskConversationStore()

  store.appendUserMessage('task-one', 'How do I start?')
  store.appendAssistantMessage('task-one', 'Begin by checking the requirements.')
  store.appendUserMessage('task-two', 'What should I prepare?')

  assert.deepEqual(store.getMessages('task-one'), [
    { taskId: 'task-one', role: 'user', text: 'How do I start?' },
    { taskId: 'task-one', role: 'assistant', text: 'Begin by checking the requirements.' },
  ])
  assert.deepEqual(store.getMessages('task-two'), [
    { taskId: 'task-two', role: 'user', text: 'What should I prepare?' },
  ])
  assert.deepEqual(store.getState('task-two'), {
    taskId: 'task-two',
    messages: [{ taskId: 'task-two', role: 'user', text: 'What should I prepare?' }],
  })
})

test('clearing one task conversation does not affect another', () => {
  const store = new TaskConversationStore()
  store.appendUserMessage('task-one', 'First task question.')
  store.appendAssistantMessage('task-one', 'First task answer.')
  store.appendUserMessage('task-two', 'Second task question.')

  store.clearConversation('task-one')

  assert.deepEqual(store.getMessages('task-one'), [])
  assert.deepEqual(store.getMessages('task-two'), [
    { taskId: 'task-two', role: 'user', text: 'Second task question.' },
  ])
})

test('returns independent message arrays so callers cannot mutate stored history', () => {
  const store = new TaskConversationStore()
  store.appendUserMessage('task-one', 'Keep this message.')

  const messages = store.getMessages('task-one')
  messages[0].text = 'Changed outside the store.'

  assert.equal(store.getMessages('task-one')[0].text, 'Keep this message.')
})

test('bounds each task conversation to the latest 40 messages', () => {
  const store = new TaskConversationStore()
  for (let index = 0; index < 45; index += 1) {
    store.appendUserMessage('task-one', `Message ${index}`)
  }

  const messages = store.getMessages('task-one')
  assert.equal(messages.length, 40)
  assert.equal(messages[0].text, 'Message 5')
  assert.equal(messages[39].text, 'Message 44')
})
