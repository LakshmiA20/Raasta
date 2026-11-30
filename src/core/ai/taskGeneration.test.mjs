import test from 'node:test'
import assert from 'node:assert/strict'
import { isSensitiveTaskRequest, validateTaskDraft } from './taskGeneration.ts'

const request = 'I want to open a savings account in SBI.'
const generatedTask = {
  task_title: 'Opening an SBI Savings Account',
  task_description: 'Prepare to apply for an SBI savings account and verify the current requirements.',
  task_category: 'banking',
  checkpoints: [
    { title: 'Choose an account type', description: 'Compare available account options using SBI information.' },
    { title: 'Check current requirements', description: 'Confirm eligibility and current requirements with SBI.' },
    { title: 'Prepare an application', description: 'Use SBI’s official application channel and follow its instructions.' },
  ],
  clarification_required: false,
  clarification_question: null,
}

test('task draft accepts diverse generated tasks and retains the original request', () => {
  const result = validateTaskDraft({ ...generatedTask, task_category: 'government_id' }, request)
  assert.equal(result?.task_category, 'government_id')
  assert.equal(result?.original_user_request, request)
  assert.equal(result?.checkpoints.length, 3)
})

test('task draft accepts a clarification without creating a guessed plan', () => {
  const result = validateTaskDraft({
    task_title: '',
    task_description: '',
    task_category: 'other',
    checkpoints: [],
    clarification_required: true,
    clarification_question: 'Which application do you mean?',
  }, 'I need help applying.')
  assert.equal(result?.clarification_required, true)
  assert.deepEqual(result?.checkpoints, [])
})

test('task draft rejects malformed categories, checkpoint counts, and vague ready output', () => {
  assert.equal(validateTaskDraft({ ...generatedTask, task_category: 'unknown' }, request), null)
  assert.equal(validateTaskDraft({ ...generatedTask, checkpoints: [] }, request), null)
  assert.equal(validateTaskDraft({ ...generatedTask, checkpoints: [{ title: 'Only one', description: 'Insufficient plan.' }] }, request), null)
  assert.equal(validateTaskDraft({ ...generatedTask, checkpoints: [{ title: '', description: 'Missing title.' }, ...generatedTask.checkpoints.slice(1)] }, request), null)
})

test('task draft rejects sensitive generated titles and descriptions but permits general identity-task guidance', () => {
  const unsafePlans = [
    { ...generatedTask, task_title: 'My password is unsafe-secret' },
    { ...generatedTask, task_description: 'The account number is 123456789012.' },
    {
      ...generatedTask,
      checkpoints: [{ title: 'My Aadhaar number is 123456789012', description: 'Check the official source.' }, ...generatedTask.checkpoints.slice(1)],
    },
    {
      ...generatedTask,
      checkpoints: [{ ...generatedTask.checkpoints[0], description: 'Your OTP: 123456' }, ...generatedTask.checkpoints.slice(1)],
    },
    {
      ...generatedTask,
      checkpoints: [{ ...generatedTask.checkpoints[0], title: 'Reference 123456789012' }, ...generatedTask.checkpoints.slice(1)],
    },
  ]

  for (const plan of unsafePlans) assert.equal(validateTaskDraft(plan, request), null)

  assert.ok(validateTaskDraft({
    ...generatedTask,
    task_title: 'Update an Aadhaar address',
    checkpoints: [{ title: 'Review Aadhaar address guidance', description: 'Confirm the latest process through the official source.' }, ...generatedTask.checkpoints.slice(1)],
  }, request))
})

test('task request safety permits identity procedures but rejects credentials and identifying numbers', () => {
  assert.equal(isSensitiveTaskRequest('I want to update my Aadhaar address.'), false)
  assert.equal(isSensitiveTaskRequest('I want to update my Aadhaar number 123456789012.'), true)
  assert.equal(isSensitiveTaskRequest('My password is secret.'), true)
  assert.equal(isSensitiveTaskRequest('Help me apply for a PAN card.'), false)
  assert.equal(isSensitiveTaskRequest('My PAN is ABCDE1234F.'), true)
})
