export const MAX_MESSAGE_LENGTH = 1600
export const MAX_CONTEXT_BYTES = 24 * 1024
const taskSensitiveMessagePattern = /\b(otp|one time password|pin|password|passcode|cvv|bank login|account number|credential|aadhaar\s+(?:number|no\.?)|aadhar\s+(?:number|no\.?)|passport\s+(?:number|no\.?)|pan\s+(?:number|no\.?))\b/i
const taskCategories = new Set(['banking', 'government_id', 'application', 'licensing', 'other'])

export function validateTaskGenerationRequest(body) {
  if (!isRecord(body) || !boundedString(body.message, MAX_MESSAGE_LENGTH)) return { error: 'Task request must contain 1-1600 characters.' }
  if (taskSensitiveMessagePattern.test(body.message) || /\b\d{8,}\b/.test(body.message)) {
    return { error: 'Please remove account credentials or identifying numbers before asking Raasta.', sensitive: true }
  }
  if (!['en-IN', 'hi-IN'].includes(body.language)) return { error: 'Language is not supported.' }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_CONTEXT_BYTES) return { error: 'Request is too large.' }
  return { value: { message: body.message.trim(), language: body.language } }
}

export function validateAITaskOutput(value) {
  if (!isRecord(value)
    || !['ready', 'clarification'].includes(value.status)
    || typeof value.task_title !== 'string'
    || value.task_title.length > 120
    || typeof value.task_description !== 'string'
    || value.task_description.length > 500
    || !taskCategories.has(value.task_category)
    || typeof value.original_user_request !== 'string'
    || value.original_user_request.length > MAX_MESSAGE_LENGTH
    || !Array.isArray(value.checkpoints)
    || !(value.clarification_question === null || boundedString(value.clarification_question, 300))) return null

  if (value.status === 'clarification') {
    if (!boundedString(value.clarification_question, 300) || value.checkpoints.length !== 0) return null
    return { status: 'clarification', task_title: '', task_description: '', task_category: value.task_category, original_user_request: value.original_user_request.trim(), checkpoints: [], clarification_question: value.clarification_question.trim() }
  }

  if (!boundedString(value.task_title, 120)
    || !boundedString(value.task_description, 500)
    || value.clarification_question !== null
    || value.checkpoints.length < 3
    || value.checkpoints.length > 8
    || !value.checkpoints.every((checkpoint) => isRecord(checkpoint)
      && boundedString(checkpoint.title, 160)
      && boundedString(checkpoint.description, 500))) return null
  return {
    status: 'ready',
    task_title: value.task_title.trim(),
    task_description: value.task_description.trim(),
    task_category: value.task_category,
    original_user_request: value.original_user_request.trim(),
    checkpoints: value.checkpoints.map((checkpoint) => ({ title: checkpoint.title.trim(), description: checkpoint.description.trim() })),
    clarification_question: null,
  }
}

export const validateIntentRequest = (body) => {
  if (!isRecord(body) || !boundedString(body.message, MAX_MESSAGE_LENGTH)) return { error: 'Message must contain 1-1600 characters.' }
  if (sensitiveMessagePattern.test(body.message)) return { error: 'Credential-related messages are not sent to the AI provider.', sensitive: true }
  if (!['en-IN', 'hi-IN'].includes(body.language)) return { error: 'Language is not supported.' }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_CONTEXT_BYTES) return { error: 'Request context is too large.' }
  return { value: { message: body.message.trim(), language: body.language } }
}

export function validateAIIntentOutput(value) {
  if (!isRecord(value) || !['bank_address_update', 'unsupported', 'unclear'].includes(value.intent)
    || !(value.matchedJourneyId === null || value.matchedJourneyId === 'bank-address-update')
    || typeof value.confidence !== 'number' || value.confidence < 0 || value.confidence > 1
    || typeof value.requiresClarification !== 'boolean'
    || !(value.clarificationQuestion === null || boundedString(value.clarificationQuestion, 300))
    || !boundedString(value.response, 500)) return null
  if (value.intent === 'bank_address_update' && value.matchedJourneyId !== 'bank-address-update') return null
  if (value.intent !== 'bank_address_update' && value.matchedJourneyId !== null) return null
  return { ...value, response: value.response.trim(), clarificationQuestion: value.clarificationQuestion?.trim() || null }
}
const roles = new Set(['user', 'raasta'])
const statuses = new Set(['active', 'complete'])
const stepStatuses = new Set(['upcoming', 'current', 'complete'])
const actionTypes = new Set(['complete_step', 'reopen_step', 'navigate_next', 'navigate_previous', 'navigate_to_step'])
const intents = new Set(['question', 'explanation', 'clarification', 'action_suggestion', 'general'])
const sensitiveMessagePattern = /\b(otp|one time password|pin|password|passcode|account number|credential|cvv|aadhaar|aadhar|passport number|passport no\.?|pan card|pan number|tax id|identity number)\b/i

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const boundedString = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max

function validStep(step) {
  return isRecord(step)
    && boundedString(step.id, 100)
    && boundedString(step.title, 160)
    && boundedString(step.description, 400)
    && stepStatuses.has(step.status)
    && Array.isArray(step.instructions)
    && step.instructions.length <= 8
    && step.instructions.every((line) => typeof line === 'string' && line.length <= 400)
    && (step.preparation === undefined || (Array.isArray(step.preparation)
      && step.preparation.length <= 8 && step.preparation.every((line) => typeof line === 'string' && line.length <= 400)))
    && (step.evidence === undefined || typeof step.evidence === 'string' && step.evidence.length <= 500)
}

export function validateChatRequest(body) {
  if (!isRecord(body)) return { error: 'Request must be a JSON object.' }
  if (!boundedString(body.message, MAX_MESSAGE_LENGTH)) return { error: 'Message must contain 1–1600 characters.' }
  if (sensitiveMessagePattern.test(body.message)) return { error: 'Credential-related messages are not sent to the AI provider.', sensitive: true }
  if (!isRecord(body.context) || !isRecord(body.context.journey)) return { error: 'Journey context is missing or invalid.' }
  const { context } = body
  const { journey } = context
  if (!boundedString(journey.id, 120) || !boundedString(journey.title, 160)
    || !boundedString(journey.description, 500) || !statuses.has(journey.status)
    || !boundedString(journey.currentStepId, 100) || !Array.isArray(journey.steps)
    || journey.steps.length < 1 || journey.steps.length > 12 || !journey.steps.every(validStep)) {
    return { error: 'Journey context is invalid.' }
  }
  if (new Set(journey.steps.map((step) => step.id)).size !== journey.steps.length) return { error: 'Journey step IDs must be unique.' }
  if (!journey.steps.some((step) => step.id === journey.currentStepId)) return { error: 'Current step is not in the journey.' }
  const currentStep = journey.steps.find((step) => step.id === journey.currentStepId)
  if (!validStep(journey.currentStep) || journey.currentStep.id !== journey.currentStepId
    || journey.currentStep.title !== currentStep.title || journey.currentStep.description !== currentStep.description) {
    return { error: 'Current step context is invalid.' }
  }
  if (!Array.isArray(context.recentMessages) || context.recentMessages.length > 12
    || !context.recentMessages.every((item) => isRecord(item) && roles.has(item.role) && boundedString(item.text, 1200))) {
    return { error: 'Conversation context is invalid.' }
  }
  if (!boundedString(context.language, 30) || !['voice', 'typed'].includes(context.interactionMode)) {
    return { error: 'Interaction preferences are invalid.' }
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_CONTEXT_BYTES) return { error: 'Request context is too large.' }
  return { value: { message: body.message.trim(), context } }
}

function validSuggestion(suggestion, journey) {
  if (suggestion === null) return null
  if (!isRecord(suggestion) || !actionTypes.has(suggestion.type)) return null
  if (suggestion.type === 'navigate_next') {
    const currentIndex = journey.steps.findIndex((step) => step.id === journey.currentStepId)
    return suggestion.stepId === null && journey.steps.slice(currentIndex + 1).some((step) => step.status !== 'complete') ? { type: suggestion.type, stepId: null } : null
  }
  if (suggestion.type === 'navigate_previous') {
    const currentIndex = journey.steps.findIndex((step) => step.id === journey.currentStepId)
    return suggestion.stepId === null && currentIndex > 0 ? { type: suggestion.type, stepId: null } : null
  }
  if (typeof suggestion.stepId !== 'string') return null
  const step = journey.steps.find((item) => item.id === suggestion.stepId)
  if (!step) return null
  if (suggestion.type === 'complete_step' && step.status !== 'complete') return { type: suggestion.type, stepId: step.id }
  if (suggestion.type === 'reopen_step' && step.status === 'complete') return { type: suggestion.type, stepId: step.id }
  if (suggestion.type === 'navigate_to_step') return { type: suggestion.type, stepId: step.id }
  return null
}

export function validateAIOutput(value, journey) {
  if (!isRecord(value) || !boundedString(value.message, 1400) || !intents.has(value.intent)) return null
  const suggestion = validSuggestion(value.actionSuggestion, journey)
  return {
    message: value.message.trim(),
    intent: value.intent,
    actionSuggestion: value.intent === 'action_suggestion' ? suggestion : null,
  }
}
