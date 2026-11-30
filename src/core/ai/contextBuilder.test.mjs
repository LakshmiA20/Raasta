import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAIConversationContext } from './contextBuilder.ts'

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
