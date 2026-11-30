import { expect, test } from '@playwright/test'

const firstTaskRequest = 'Help me open a savings account.'
const secondTaskRequest = 'Help me apply for a driving licence.'

function createDeferred() {
  let resolve
  const promise = new Promise((resolvePromise) => { resolve = resolvePromise })
  return { promise, resolve }
}

const taskDrafts = [
  {
    task_title: 'Opening a savings account',
    task_description: 'Prepare to apply and verify current requirements.',
    task_category: 'banking',
    checkpoints: [
      { title: 'Choose an account type', description: 'Compare available account options.' },
      { title: 'Check current requirements', description: 'Confirm requirements with the institution.' },
      { title: 'Prepare an application', description: 'Use the institution’s official application channel.' },
    ],
    clarification_required: false,
    clarification_question: null,
  },
  {
    task_title: 'Applying for a driving licence',
    task_description: 'Prepare to apply and verify current requirements.',
    task_category: 'licensing',
    checkpoints: [
      { title: 'Check licence categories', description: 'Review the categories available to you.' },
      { title: 'Confirm current requirements', description: 'Check the official transport source.' },
      { title: 'Prepare an application', description: 'Follow the official application instructions.' },
    ],
    clarification_required: false,
    clarification_question: null,
  },
]

async function signIn(page) {
  await page.goto('/')
  await page.getByLabel('Email or username').fill('demo@raasta.com')
  await page.getByLabel('Password').fill('raasta123')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'What do you want to get done today?' })).toBeVisible()
}

async function enterTaskRequest(page, request) {
  const typeRequestButton = page.getByRole('button', { name: 'Type your request instead' })
  if (await typeRequestButton.isVisible()) await typeRequestButton.click()
  await page.getByLabel('Continue with text').fill(request)
  await page.getByRole('button', { name: 'Send' }).click()
}

async function installSpeechRecognitionMock(page) {
  await page.addInitScript(() => {
    class MockSpeechRecognition {
      constructor() {
        window.__mockSpeechRecognition = this
      }

      start() {}

      stop() {
        this.onend?.()
      }

      abort() {
        this.onend?.()
      }
    }

    class MockSpeechSynthesisUtterance {
      constructor(text) {
        this.text = text
      }
    }

    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: MockSpeechRecognition })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: MockSpeechSynthesisUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel() {},
        getVoices: () => [],
        speak(utterance) {
          queueMicrotask(() => utterance.onend?.())
        },
      },
    })
    window.__emitSpeechFinal = (transcript) => {
      const recognition = window.__mockSpeechRecognition
      if (!recognition) throw new Error('Speech recognition has not started.')
      const result = { isFinal: true, 0: { transcript } }
      recognition.onresult?.({ resultIndex: 0, results: [result] })
    }
  })
}

async function enterTaskRequestByVoice(page, request) {
  await page.getByRole('button', { name: 'Start speaking to Raasta' }).click()
  await expect(page.getByText('Listening…')).toBeVisible()
  await page.evaluate((text) => window.__emitSpeechFinal(text), request)
}

async function expectProgress(page, completed, total) {
  await expect(page.getByRole('progressbar', { name: 'Task checkpoint progress' }))
    .toHaveAttribute('aria-valuenow', String(completed))
  await expect(page.getByText(`${completed} of ${total} complete`, { exact: true })).toBeVisible()
}

async function installApiStubs(page) {
  const generationRequests = []
  const chatRequests = []

  await page.route('**/api/tasks/generate', async (route) => {
    const request = route.request().postDataJSON()
    generationRequests.push(request)
    const draft = taskDrafts[generationRequests.length - 1]
    if (!draft) {
      await route.fulfill({ status: 500, json: { error: 'Unexpected task-generation request.' } })
      return
    }

    await route.fulfill({ status: 200, json: { mode: 'ai', task: draft } })
  })

  await page.route('**/api/chat', async (route) => {
    const request = route.request().postDataJSON()
    chatRequests.push(request)
    await route.fulfill({
      status: 200,
      json: {
        mode: 'ai',
        response: {
          message: `Stubbed guidance for ${request.context.title}.`,
          intent: 'explanation',
          actionSuggestion: null,
        },
      },
    })
  })

  return { generationRequests, chatRequests }
}

test('generates a task, guides its conversation, and keeps AI context synchronized with checkpoint progress', async ({ page }) => {
  const { generationRequests, chatRequests } = await installApiStubs(page)
  await signIn(page)
  await enterTaskRequest(page, firstTaskRequest)

  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark complete checkpoint 1: Choose an account type' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark complete checkpoint 2: Check current requirements' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark complete checkpoint 3: Prepare an application' })).toBeVisible()
  await expectProgress(page, 0, 3)
  await expect(page.getByText('Next checkpoint: Choose an account type')).toBeVisible()

  expect(generationRequests).toHaveLength(1)
  expect(generationRequests[0]).toMatchObject({ message: firstTaskRequest, language: 'en-IN' })

  await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill('What should I prepare?')
  await page.getByRole('button', { name: 'Send' }).click()

  const firstAnswer = 'Stubbed guidance for Opening a savings account.'
  await expect(page.getByText(firstAnswer, { exact: true })).toBeVisible()
  expect(chatRequests).toHaveLength(1)
  expect(chatRequests[0].message).toBe('What should I prepare?')
  expect(chatRequests[0].context).toMatchObject({
    type: 'task',
    title: 'Opening a savings account',
    originalUserRequest: firstTaskRequest,
    progress: { completed: 0, total: 3, percentage: 0 },
    nextPendingCheckpoint: {
      title: 'Choose an account type',
      completed: false,
    },
  })
  expect(chatRequests[0].context.taskId).toEqual(expect.any(String))
  expect(chatRequests[0].context.checkpoints).toHaveLength(3)
  expect(chatRequests[0].context.checkpoints.every((checkpoint) => checkpoint.completed === false)).toBe(true)

  await page.getByRole('button', { name: 'Mark complete checkpoint 1: Choose an account type' }).click()
  await expectProgress(page, 1, 3)
  await expect(page.getByText('Next checkpoint: Check current requirements')).toBeVisible()

  await page.getByRole('button', { name: 'Reopen checkpoint 1: Choose an account type' }).click()
  await expectProgress(page, 0, 3)
  await expect(page.getByText('Next checkpoint: Choose an account type')).toBeVisible()

  await page.getByRole('button', { name: 'Mark complete checkpoint 1: Choose an account type' }).click()
  await page.getByRole('button', { name: 'Mark complete checkpoint 2: Check current requirements' }).click()
  await page.getByRole('button', { name: 'Mark complete checkpoint 3: Prepare an application' }).click()
  await expectProgress(page, 3, 3)
  await expect(page.getByText('All checkpoints complete', { exact: true })).toBeVisible()

  await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill('What should I do next?')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText(firstAnswer, { exact: false }).last()).toBeVisible()

  expect(chatRequests).toHaveLength(2)
  expect(chatRequests[1].message).toBe('What should I do next?')
  expect(chatRequests[1].context).toMatchObject({
    type: 'task',
    taskId: chatRequests[0].context.taskId,
    originalUserRequest: firstTaskRequest,
    progress: { completed: 3, total: 3, percentage: 100 },
    nextPendingCheckpoint: null,
  })
  expect(chatRequests[1].context.checkpoints.every((checkpoint) => checkpoint.completed)).toBe(true)
})

test('starting another task clears task conversation and excludes the prior task from its chat context', async ({ page }) => {
  const { generationRequests, chatRequests } = await installApiStubs(page)
  await signIn(page)
  await enterTaskRequest(page, firstTaskRequest)
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()

  await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill('First task private context phrase.')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Stubbed guidance for Opening a savings account.', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Describe another task' }).click()
  await enterTaskRequest(page, secondTaskRequest)
  await expect(page.getByRole('heading', { name: 'Applying for a driving licence' })).toBeVisible()
  await expect(page.getByText('Ask what a checkpoint means, what to do next, or what to prepare.')).toBeVisible()
  await expect(page.getByText('First task private context phrase.', { exact: true })).toHaveCount(0)

  await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill('Which licence category should I check?')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Stubbed guidance for Applying for a driving licence.', { exact: true })).toBeVisible()

  expect(generationRequests).toHaveLength(2)
  expect(generationRequests.map(({ message }) => message)).toEqual([firstTaskRequest, secondTaskRequest])
  expect(chatRequests).toHaveLength(2)
  expect(chatRequests[0].context).toMatchObject({
    title: 'Opening a savings account',
    originalUserRequest: firstTaskRequest,
  })
  expect(chatRequests[1].context).toMatchObject({
    type: 'task',
    title: 'Applying for a driving licence',
    originalUserRequest: secondTaskRequest,
    progress: { completed: 0, total: 3, percentage: 0 },
  })
  expect(chatRequests[1].context.taskId).not.toBe(chatRequests[0].context.taskId)
  expect(chatRequests[1].context.recentMessages).toEqual([])
  expect(JSON.stringify(chatRequests[1])).not.toContain('Opening a savings account')
  expect(JSON.stringify(chatRequests[1])).not.toContain(firstTaskRequest)
  expect(JSON.stringify(chatRequests[1])).not.toContain('First task private context phrase.')
})

test('generation errors and malformed plans stay on the landing screen while bank requests retain the local fallback', async ({ page }) => {
  const generationRequests = []
  await page.route('**/api/tasks/generate', async (route) => {
    const request = route.request().postDataJSON()
    generationRequests.push(request)

    if (request.message === 'Help me prepare a travel visa application.') {
      await route.fulfill({ status: 503, json: { code: 'AI_UNAVAILABLE', error: 'Stubbed generation failure.' } })
      return
    }
    if (request.message === 'Help me renew my passport.') {
      await route.fulfill({
        status: 200,
        json: { mode: 'ai', task: { ...taskDrafts[0], checkpoints: [] } },
      })
      return
    }
    await route.fulfill({ status: 503, json: { code: 'AI_UNAVAILABLE', error: 'Stubbed generation failure.' } })
  })

  await signIn(page)
  await enterTaskRequest(page, 'Help me prepare a travel visa application.')
  await expect(page.getByText(/Raasta could not reach task generation\./)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'What do you want to get done today?' })).toBeVisible()

  await enterTaskRequest(page, 'Help me renew my passport.')
  await expect(page.getByText(/Raasta could not safely use that task plan\./)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'What do you want to get done today?' })).toBeVisible()

  const bankRequest = 'I need to update the address linked to my bank account.'
  await enterTaskRequest(page, bankRequest)
  await expect(page.getByRole('heading', { name: 'Update your bank address' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Choose how to contact your bank' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Journey progress' })).toHaveAttribute('aria-valuenow', '0')
  expect(generationRequests.map(({ message }) => message)).toEqual([
    'Help me prepare a travel visa application.',
    'Help me renew my passport.',
    bankRequest,
  ])
})

test('task chat provider errors and invalid or unsafe responses are not shown as successful answers', async ({ page }) => {
  const { generationRequests } = await installApiStubs(page)
  const chatRequests = []
  await page.route('**/api/chat', async (route) => {
    const request = route.request().postDataJSON()
    chatRequests.push(request)
    if (chatRequests.length === 1) {
      await route.fulfill({ status: 504, json: { code: 'AI_TIMEOUT', error: 'Stubbed timeout.' } })
      return
    }
    if (chatRequests.length === 2) {
      await route.fulfill({
        status: 200,
        json: { mode: 'ai', response: { message: '', intent: 'explanation', actionSuggestion: null } },
      })
      return
    }
    await route.fulfill({
      status: 200,
      json: {
        mode: 'ai',
        response: {
          message: 'Your OTP is 123456.',
          intent: 'explanation',
          actionSuggestion: null,
        },
      },
    })
  })

  await signIn(page)
  await enterTaskRequest(page, firstTaskRequest)
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()

  for (const [question, notice] of [
    ['Can you help me understand the task?', 'Task-aware AI took too long to respond.'],
    ['Please explain that again.', 'Task-aware AI is unavailable.'],
    ['What should I check next?', 'Task-aware AI is unavailable.'],
  ]) {
    await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill(question)
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText(new RegExp(notice)).last()).toBeVisible()
    await expect(page.getByText('Your OTP is 123456.', { exact: true })).toHaveCount(0)
  }

  expect(generationRequests).toHaveLength(1)
  expect(chatRequests).toHaveLength(3)
  expect(chatRequests.every(({ context }) => context.type === 'task' && context.taskId)).toBe(true)
})

test('sensitive task messages stay local while general identity-procedure questions remain usable', async ({ page }) => {
  const { chatRequests } = await installApiStubs(page)
  await signIn(page)
  await enterTaskRequest(page, firstTaskRequest)
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()

  const sensitiveInputs = [
    'My password is unsafe-secret.',
    'My Aadhaar number is 123456789012.',
    'My PAN is ABCDE1234F.',
  ]
  for (const text of sensitiveInputs) {
    await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill(text)
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText(/That message was not sent or added to this task conversation\./).last()).toBeVisible()
  }

  const generalQuestion = 'How do I update an Aadhaar address?'
  await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill(generalQuestion)
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Stubbed guidance for Opening a savings account.', { exact: true })).toBeVisible()

  expect(chatRequests).toHaveLength(1)
  expect(chatRequests[0].message).toBe(generalQuestion)
  expect(JSON.stringify(chatRequests[0])).not.toContain('unsafe-secret')
  expect(JSON.stringify(chatRequests[0])).not.toContain('123456789012')
  expect(JSON.stringify(chatRequests[0])).not.toContain('ABCDE1234F')
  for (const sensitiveInput of sensitiveInputs) {
    await expect(page.getByText(sensitiveInput, { exact: true })).toHaveCount(0)
  }
})

test('voice transcripts use the typed task context and preserve consecutive task conversation history', async ({ page }) => {
  await installSpeechRecognitionMock(page)
  const { chatRequests } = await installApiStubs(page)
  await signIn(page)
  await enterTaskRequestByVoice(page, firstTaskRequest)
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()

  const typedQuestion = 'What does the first checkpoint mean?'
  await page.getByRole('textbox', { name: 'Ask Raasta about this task' }).fill(typedQuestion)
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Stubbed guidance for Opening a savings account.', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Mark complete checkpoint 1: Choose an account type' }).click()
  await page.getByRole('button', { name: 'Mark complete checkpoint 2: Check current requirements' }).click()
  await expectProgress(page, 2, 3)
  await expect(page.getByText('Next checkpoint: Prepare an application')).toBeVisible()
  await page.getByRole('button', { name: 'Reopen checkpoint 2: Check current requirements' }).click()
  await expectProgress(page, 1, 3)
  await expect(page.getByText('Next checkpoint: Check current requirements')).toBeVisible()

  const voiceQuestion = 'What should I do next?'
  await page.getByRole('button', { name: 'Ask about this task by voice' }).click()
  await expect(page.getByText('Listening for your task question…')).toBeVisible()
  await page.evaluate((text) => window.__emitSpeechFinal(text), voiceQuestion)
  await expect(page.getByText(voiceQuestion, { exact: true })).toBeVisible()
  await expect(page.getByText('Stubbed guidance for Opening a savings account.', { exact: true })).toHaveCount(2)

  expect(chatRequests).toHaveLength(2)
  const [typedRequest, voiceRequest] = chatRequests
  for (const request of [typedRequest, voiceRequest]) {
    expect(request.context).toMatchObject({
      type: 'task',
      taskId: typedRequest.context.taskId,
      title: 'Opening a savings account',
      originalUserRequest: firstTaskRequest,
    })
  }
  expect(typedRequest.context.interactionMode).toBe('typed')
  expect(typedRequest.context.recentMessages).toEqual([])
  expect(typedRequest.context.progress).toEqual({ completed: 0, total: 3, percentage: 0 })
  expect(typedRequest.context.nextPendingCheckpoint.title).toBe('Choose an account type')
  expect(typedRequest.context.checkpoints.map(({ completed }) => completed)).toEqual([false, false, false])
  expect(voiceRequest.message).toBe(voiceQuestion)
  expect(voiceRequest.context.interactionMode).toBe('voice')
  expect(voiceRequest.context.progress).toEqual({ completed: 1, total: 3, percentage: 33 })
  expect(voiceRequest.context.nextPendingCheckpoint.title).toBe('Check current requirements')
  expect(voiceRequest.context.checkpoints.map(({ completed }) => completed)).toEqual([true, false, false])
  expect(voiceRequest.context.recentMessages.map(({ role, text }) => ({ role, text }))).toEqual([
    { role: 'user', text: typedQuestion },
    { role: 'assistant', text: 'Stubbed guidance for Opening a savings account.' },
  ])
  await expect(page.getByRole('article')).toHaveCount(4)
})

test('the bank address chatbot retains its AI response and journey context after task-generation fallback', async ({ page }) => {
  const generationRequests = []
  const chatRequests = []
  await page.route('**/api/tasks/generate', async (route) => {
    generationRequests.push(route.request().postDataJSON())
    await route.fulfill({ status: 503, json: { code: 'AI_UNAVAILABLE', error: 'Stubbed generation failure.' } })
  })
  await page.route('**/api/chat', async (route) => {
    const request = route.request().postDataJSON()
    chatRequests.push(request)
    await route.fulfill({
      status: 200,
      json: {
        mode: 'ai',
        response: {
          message: 'Check your bank’s currently accepted address proof list.',
          intent: 'explanation',
          actionSuggestion: null,
        },
      },
    })
  })

  await signIn(page)
  const bankRequest = 'I need to update the address linked to my bank account.'
  await enterTaskRequest(page, bankRequest)
  await expect(page.getByRole('heading', { name: 'Update your bank address' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Journey progress' })).toHaveAttribute('aria-valuenow', '0')

  await page.getByRole('button', { name: /Ask Raasta anything/ }).click()
  await page.getByRole('textbox', { name: 'Ask Raasta a question' }).fill('Which address proof should I prepare?')
  await page.getByRole('button', { name: 'Send question' }).click()
  await expect(page.getByText('Check your bank’s currently accepted address proof list.', { exact: true })).toBeVisible()

  expect(generationRequests).toHaveLength(1)
  expect(chatRequests).toHaveLength(1)
  expect(chatRequests[0].message).toBe('Which address proof should I prepare?')
  expect(chatRequests[0].context.type).toBe('journey')
  expect(chatRequests[0].context.journey.title).toBe('Update your bank address')
  await expect(page.getByRole('progressbar', { name: 'Journey progress' })).toHaveAttribute('aria-valuenow', '0')
  await expect(page.getByText(/AI-assisted guidance/)).toBeVisible()
})

test('discards delayed task-chat replies after a checkpoint is completed or reopened', async ({ page }) => {
  const responseGates = [createDeferred(), createDeferred()]
  const requestSignals = [createDeferred(), createDeferred()]
  const chatRequests = []

  await page.route('**/api/tasks/generate', async (route) => {
    await route.fulfill({ status: 200, json: { mode: 'ai', task: taskDrafts[0] } })
  })
  await page.route('**/api/chat', async (route) => {
    const request = route.request().postDataJSON()
    const requestIndex = chatRequests.push(request) - 1
    requestSignals[requestIndex].resolve(request)
    await responseGates[requestIndex].promise
    await route.fulfill({
      status: 200,
      json: {
        mode: 'ai',
        response: {
          message: `Stale reply ${requestIndex + 1}`,
          intent: 'explanation',
          actionSuggestion: null,
        },
      },
    })
  })

  await signIn(page)
  await enterTaskRequest(page, firstTaskRequest)
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()

  const input = page.getByRole('textbox', { name: 'Ask Raasta about this task' })
  await input.fill('What should I prepare?')
  await page.getByRole('button', { name: 'Send' }).click()
  const firstRequest = await requestSignals[0].promise
  expect(firstRequest.context.checkpoints[0].completed).toBe(false)

  await page.getByRole('button', { name: 'Mark complete checkpoint 1: Choose an account type' }).click()
  await expectProgress(page, 1, 3)
  const firstResponse = page.waitForResponse((response) =>
    response.url().includes('/api/chat') && response.request().method() === 'POST')
  responseGates[0].resolve()
  await firstResponse
  await expect(page.getByText('Stale reply 1', { exact: true })).toHaveCount(0)

  await input.fill('What is the next step?')
  await page.getByRole('button', { name: 'Send' }).click()
  const secondRequest = await requestSignals[1].promise
  expect(secondRequest.context.checkpoints[0].completed).toBe(true)

  await page.getByRole('button', { name: 'Reopen checkpoint 1: Choose an account type' }).click()
  await expectProgress(page, 0, 3)
  const secondResponse = page.waitForResponse((response) =>
    response.url().includes('/api/chat') && response.request().method() === 'POST')
  responseGates[1].resolve()
  await secondResponse
  await expect(page.getByText('Stale reply 2', { exact: true })).toHaveCount(0)
  expect(chatRequests).toHaveLength(2)
})

test('Finish Task returns home and Logout returns to login with History and relogin intact', async ({ page }) => {
  await page.route('**/api/tasks/generate', async (route) => {
    await route.fulfill({ status: 200, json: { mode: 'ai', task: taskDrafts[0] } })
  })

  await signIn(page)
  await enterTaskRequest(page, firstTaskRequest)
  await expect(page.getByRole('heading', { name: 'Opening a savings account' })).toBeVisible()
  await page.getByRole('button', { name: 'Finish Task' }).click()

  await expect(page.getByRole('heading', { name: 'What do you want to get done today?' })).toBeVisible()
  await expect(page.getByText('Tell me in your own words. We’ll figure it out together.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start speaking to Raasta' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Type your request instead' })).toBeVisible()

  await page.getByRole('button', { name: 'History' }).click()
  await expect(page.getByRole('heading', { name: 'Journey history' })).toBeVisible()
  await page.getByRole('button', { name: 'New journey' }).click()
  await expect(page.getByRole('heading', { name: 'What do you want to get done today?' })).toBeVisible()

  await page.getByRole('button', { name: 'Logout' }).click()
  await expect(page.getByRole('heading', { name: 'Welcome to Raasta' })).toBeVisible()
  await page.getByLabel('Email or username').fill('demo@raasta.com')
  await page.getByLabel('Password').fill('raasta123')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'What do you want to get done today?' })).toBeVisible()
})
