import type { ConversationMessage, Journey, JourneyStep } from '../types'

export type { ConversationMessage } from '../types'
export type ConversationContext = {
  journey: Journey
  currentStep: JourneyStep
  messages: ConversationMessage[]
  language?: string
  pendingClarification?: string
  inputSource?: 'voice' | 'typed'
}
export type ConversationIntent = 'next-step' | 'documents' | 'alternatives' | 'online-route' | 'mandatory' | 'explanation' | 'example' | 'branch' | 'skip-step' | 'already-done' | 'uncertainty' | 'unrelated' | 'follow-up'

const normalize = (text: string) => text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()

function classify(text: string): ConversationIntent {
  if (/\b(next step|what happens after|what should i do next|what now)\b/.test(text)) return 'next-step'
  if (/\b(document|documents|proof|papers|paperwork|aadhaar|bring)\b/.test(text)) return 'documents'
  if (/\b(alternative|another way|other option|second option|don t have|doesn t accept|not accept|without)\b/.test(text)) return 'alternatives'
  if (/\b(online|app|website|digital|internet)\b/.test(text)) return 'online-route'
  if (/\b(mandatory|required|must|have to|can i skip)\b/.test(text)) return /\bskip\b/.test(text) ? 'skip-step' : 'mandatory'
  if (/\b(example|for example)\b/.test(text)) return 'example'
  if (/\b(branch|in person|office)\b/.test(text)) return 'branch'
  if (/\b(already did|already done|already completed|i did that)\b/.test(text)) return 'already-done'
  if (/\b(why|meaning|mean|explain|simpler|confused|what if|is this)\b/.test(text)) return 'explanation'
  if (/\b(this|that|it|them|those|previous|second)\b/.test(text)) return 'follow-up'
  if (/\b(otp|pin|password|credential|account number)\b/.test(text)) return 'uncertainty'
  return 'unrelated'
}

function resolveReference(text: string, messages: ConversationMessage[]): string | undefined {
  const normalized = normalize(text)
  const lastAssistant = [...messages].reverse().find((message) => message.role === 'raasta')
  if (!lastAssistant) return undefined
  const prior = normalize(lastAssistant.text)
  if (/\b(second option|second one)\b/.test(normalized)) {
    const options = prior.split(/\bor\b|\balso\b/).map((part) => part.trim()).filter(Boolean)
    return options[1]
  }
  if (/\b(those documents|them|that proof|that document|it|that|this)\b/.test(normalized)) {
    const matched = prior.match(/(?:address proof|proof|document|bank|branch|online route|official channel)/)
    return matched?.[0]
  }
  return undefined
}

export function respondToQuestion(question: string, context: ConversationContext): string {
  const text = normalize(question)
  const intent = classify(text)
  const reference = resolveReference(question, context.messages)
  const step = context.currentStep
  const nextStep = context.journey.steps.slice(context.journey.steps.findIndex((item) => item.id === step.id) + 1).find((item) => item.status !== 'complete')

  if (/\b(otp|one time password|pin|password|passcode|cvv|credential|account number)\b/.test(text)) return 'Please do not share an OTP, PIN, password, account number, CVV, or banking credentials here. Use only your bank’s official secure channel for sensitive details.'
  if (intent === 'next-step') return nextStep ? `Your next guide step is “${nextStep.title}”. ${nextStep.description} The exact process still depends on your bank.` : 'This guide has no further steps. Confirm directly with your bank that the update is reflected.'
  if (intent === 'documents') return 'The exact address proof depends on your bank. Ask it for its current accepted list and any format or recency rules before preparing documents. Please do not send documents or account details here.'
  if (intent === 'alternatives') return `If you do not have ${reference ?? 'a particular document'}, ask your bank which alternatives it currently accepts. I can’t confirm a substitute for your bank.`
  if (intent === 'online-route') return 'Some banks may allow an address update through an official app or website; others may require a branch or another channel. Check your bank’s official instructions for your account.'
  if (intent === 'branch') return 'Whether you need to visit a branch depends on your bank and account. Check its official app or website, or contact the bank to confirm.'
  if (intent === 'mandatory') return `I can’t verify whether “${reference ?? step.title}” is mandatory for your bank. Confirm that requirement through an official bank channel before skipping it.`
  if (intent === 'skip-step') return 'I can’t confirm that a step can be skipped for your bank. Please verify with the bank first; the guide itself is illustrative.'
  if (intent === 'already-done') return `If you’ve already completed “${step.title}”, you can mark that step complete in the checklist. I have not changed it based on this question.`
  if (intent === 'example') return 'For example, you could ask your bank: “Which address proofs do you currently accept, and can I submit the update online?” This is a question to verify, not a claim about your bank’s process.'
  if (intent === 'explanation') {
    if (/\bconfused\b/.test(text)) return `That’s understandable. This step means: ${step.description} The guide is illustrative, so your bank’s instructions take priority.`
    if (/\bwhy\b/.test(text) && reference) return `The bank may ask for ${reference} to check the address change against its own requirements. The exact rule varies by bank.`
    return `In simple terms, ${step.description} The specific process can differ by bank, so confirm details with an official bank channel.`
  }
  if (intent === 'follow-up' && reference) return `About ${reference}: the details depend on your bank. Check its current official instructions before acting.`
  if (intent === 'follow-up' || intent === 'unrelated') return 'I’m not sure what “that” refers to here. Do you mean the documents, the current step, or the way to submit the request?'
  return `I’m not certain about that for your bank. I can offer general guidance for “${context.journey.title}”, but please confirm bank-specific requirements through an official bank channel.`
}
