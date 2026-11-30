export const MAX_MESSAGE_LENGTH = 1600
export const MAX_CONTEXT_BYTES = 24 * 1024
export const validateIntentRequest = (body) => {
  if (!isRecord(body) || !boundedString(body.message, MAX_MESSAGE_LENGTH)) return { error: 'Message must contain 1-1600 characters.' }
  if (sensitiveMessagePattern.test(body.message)) return { error: 'Credential-related messages are not sent to the AI provider.', sensitive: true }
  if (!['en-IN', 'hi-IN'].includes(body.language)) return { error: 'Language is not supported.' }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_CONTEXT_BYTES) return { error: 'Request context is too large.' }
  return { value: { message: body.message.trim(), language: body.language } }
}

export function validateGoalRequest(body) {
  if (!isRecord(body) || !boundedString(body.message, MAX_MESSAGE_LENGTH)) return { error: 'Message must contain 1-1600 characters.' }
  if (sensitiveMessagePattern.test(body.message)) return { error: 'Credential-related messages are not sent to the AI provider.', sensitive: true }
  if (!['en-IN', 'hi-IN'].includes(body.language)) return { error: 'Language is not supported.' }
  let context
  if (body.context !== undefined) {
    const parsed = validateChatRequest({ message: body.message, context: body.context })
    if (parsed.error) return parsed
    context = parsed.value.context
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_CONTEXT_BYTES) return { error: 'Request context is too large.' }
  return { value: { message: body.message.trim(), language: body.language, context } }
}

const validStringArray = (value, { maxItems, maxLength, required = false } = {}) => Array.isArray(value)
  && value.length <= maxItems
  && (!required || value.length > 0)
  && value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= maxLength)
const exactKeys = (value, keys) => Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
const unsupportedGoalClaim = /\b(?:you are eligible|you qualify|you will be approved|guaranteed (?:approval|success|issuance)|always accepted|approved automatically|takes?\s+(?:exactly\s+)?\d+\s+(?:working\s+)?(?:days|weeks|months))\b/i

export function validateAIGoalOutput(value) {
  if (!isRecord(value) || !boundedString(value.response, 1200) || unsupportedGoalClaim.test(value.response)) return null
  if (value.kind === 'answer') {
    if (!exactKeys(value, ['kind', 'response', 'groundingStatus', 'context']) || value.groundingStatus !== 'unverified'
      || !(value.context === null || typeof value.context === 'string' && value.context.length <= 500)
      || unsupportedGoalClaim.test(`${value.response} ${value.context ?? ''}`)) return null
    return value
  }
  if (value.kind === 'clarification') {
    if (!exactKeys(value, ['kind', 'response', 'clarificationQuestion', 'groundingStatus'])
      || value.groundingStatus !== 'unverified' || !boundedString(value.clarificationQuestion, 300)) return null
    return value
  }
  if (value.kind === 'unsupported') {
    if (!exactKeys(value, ['kind', 'response', 'groundingStatus']) || value.groundingStatus !== 'unverified') return null
    return value
  }
  if (value.kind !== 'journey' || !exactKeys(value, ['kind', 'goal', 'category', 'title', 'description', 'jurisdiction', 'confidence', 'response', 'steps', 'warnings', 'groundingStatus'])
    || !boundedString(value.goal, 240) || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(value.category)
    || !boundedString(value.title, 120) || !boundedString(value.description, 500)
    || !(value.jurisdiction === null || boundedString(value.jurisdiction, 120))
    || typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1
    || value.groundingStatus !== 'illustrative' || !Array.isArray(value.steps) || value.steps.length < 2 || value.steps.length > 8
    || !validStringArray(value.warnings, { maxItems: 8, maxLength: 400 })) return null
  const validSteps = value.steps.every((step) => isRecord(step)
    && exactKeys(step, ['title', 'description', 'instructions', 'documents', 'prerequisites', 'warnings'])
    && boundedString(step.title, 120)
    && boundedString(step.description, 400)
    && validStringArray(step.instructions, { maxItems: 6, maxLength: 400, required: true })
    && validStringArray(step.documents, { maxItems: 6, maxLength: 240 })
    && validStringArray(step.prerequisites, { maxItems: 5, maxLength: 240 })
    && validStringArray(step.warnings, { maxItems: 5, maxLength: 300 }))
  if (!validSteps) return null
  const content = [...value.warnings, ...value.steps.flatMap((step) => [step.description, ...step.instructions, ...step.documents, ...step.prerequisites, ...step.warnings])].join(' ')
  return unsupportedGoalClaim.test(content) ? null : value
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
    && (step.documents === undefined || Array.isArray(step.documents) && step.documents.length <= 6 && step.documents.every((line) => typeof line === 'string' && line.length <= 240))
    && (step.prerequisites === undefined || Array.isArray(step.prerequisites) && step.prerequisites.length <= 5 && step.prerequisites.every((line) => typeof line === 'string' && line.length <= 240))
    && (step.warnings === undefined || Array.isArray(step.warnings) && step.warnings.length <= 5 && step.warnings.every((line) => typeof line === 'string' && line.length <= 300))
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
