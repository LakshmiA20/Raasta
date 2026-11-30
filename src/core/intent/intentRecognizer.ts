export type SupportedIntent = 'bank-address-update'

export type IntentResult =
  | { kind: 'recognized'; intent: SupportedIntent; confidence: number; response?: string }
  | { kind: 'clarification'; question: string; reason: string }
  | { kind: 'unsupported'; response: string; reason: string }

const bankContext = /\b(bank|banking|account|statement|correspondence|financial institution)\b/i
const locationContext = /\b(address|residential|postal|mailing|home|house|moved|shifted|relocated|new place|records?|registered|correspondence)\b/i
const changeIntent = /\b(update|change|modify|correct|fix|wrong|incorrect|old|different|move|moved|shift|shifted|relocat\w*|send|receive|come|deliver|registered)\b/i
const explicitAddress = /\b(address|residential|postal|mailing|correspondence)\b/i

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
}

function clarification(question: string, reason: string): IntentResult {
  return { kind: 'clarification', question, reason }
}

function unsupported(response: string, reason: string): IntentResult {
  return { kind: 'unsupported', response, reason }
}

function isClearlyDifferentTask(text: string): boolean {
  const hasChangeVerb = /\b(open|close|change|update|replace|reset|find|looking for|search(?:ing)? for)\b/.test(text)
  const hasPhoneTarget = /\b(phone|mobile|telephone|contact number)\b/.test(text)
  const hasAccountLifecycle = /\b(open|close)\b/.test(text) && /\b(bank )?account\b/.test(text)
  const hasNonBankAddressTarget = /\b(driving licence|driver'?s licence|driving license|driver'?s license|passport|tax record)\b/.test(text)
    && /\b(address|residential|details|record)\b/.test(text)
  const hasHousingSearch = /\b(find|looking for|search(?:ing)? for)\b/.test(text) && /\b(house|home|property|flat)\b/.test(text)
  return (hasChangeVerb && hasPhoneTarget) || hasAccountLifecycle || hasNonBankAddressTarget || hasHousingSearch
}

/**
 * API-key-free discovery uses broad semantic cues (institution, location, change/delivery)
 * rather than matching complete example sentences. Unspecified institutions remain ambiguous.
 */
export function recognizeIntent(transcript: string): IntentResult {
  const text = normalize(transcript)
  if (!text) return clarification('What paperwork task would you like help with?', 'The message was empty.')

  if (isClearlyDifferentTask(text)) {
    return unsupported(
      'Raasta currently guides bank address updates. It cannot guide that other task yet, but you can check the relevant institution’s official instructions.',
      'The message describes a procedure outside the supported bank address journey.',
    )
  }

  const hasBank = bankContext.test(text)
  const hasLocation = locationContext.test(text)
  const hasChangeIntent = changeIntent.test(text)
  const hasAddress = explicitAddress.test(text)
  const relocation = /\b(moved|shifted|relocated|new house|new home)\b/.test(text)
  const deliveryChange = /\b(statement|correspondence|mail|send|receive|deliver|come)\b/.test(text)

  if (hasBank && hasLocation && hasChangeIntent && (hasAddress || relocation || deliveryChange)) {
    return { kind: 'recognized', intent: 'bank-address-update', confidence: hasAddress ? 0.92 : 0.84 }
  }

  if (hasBank && /\b(old|incorrect|wrong|out of date|different)\b/.test(text) && hasLocation) {
    return { kind: 'recognized', intent: 'bank-address-update', confidence: 0.84 }
  }

  if (hasLocation || hasBank) {
    return clarification(
      'Are you trying to update the address linked to your bank account, or do you mean another task?',
      'The message suggests a location or banking task, but does not identify the supported procedure clearly enough yet.',
    )
  }

  return clarification(
    'Raasta can guide bank address updates. What paperwork task are you trying to complete?',
    'No supported procedure could be identified from the message.',
  )
}
