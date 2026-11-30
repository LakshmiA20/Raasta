/** Credential and identity-number language that should stay out of provider requests and saved chat. */
export const SENSITIVE_CONTENT_PATTERN = /\b(otp|one time password|pin|password|passcode|account number|credential|cvv|aadhaar|aadhar|passport number|passport no\.?|pan card|pan number|pan is|tax id|identity number)\b/i

const TASK_CREDENTIAL_VALUE_PATTERNS = [
  /\b(?:my|our|your)\s+(?:otp|one[\s-]?time password|pin|password|passcode|account number|account credentials?|credentials?|cvv|bank login)\s+(?:is|are|:|=)\s*\S{3,}/i,
  /\b(?:otp|one[\s-]?time password|pin|password|passcode|account number|account credentials?|credentials?|cvv|bank login)\s*[:=]\s*\S{3,}/i,
  /\b(?:otp|one[\s-]?time password|pin|account number)\s+(?:is\s+)?\d{4,}\b/i,
]
const TASK_IDENTITY_VALUE_PATTERN = /\b(?:aadhaar|aadhar|passport(?:\s+(?:number|no\.?))?|pan(?:\s+(?:card|number|no\.?))?|tax id|identity number)\b(?:\s+(?:number|no\.?))?\s*(?:(?:is|are|:|=)\s*)?(?:\d{4,}|[A-Z]{5}\d{4}[A-Z]|[A-Z]{1,3}\d{5,})\b/i
const PAN_IDENTIFIER_PATTERN = /\b[A-Z]{5}\d{4}[A-Z]\b/i
const LONG_NUMBER_PATTERN = /\b\d{8,}\b/

export function containsSensitiveContent(text: string): boolean {
  return SENSITIVE_CONTENT_PATTERN.test(text)
}

/** Detects disclosed values for task chat without blocking general topic questions. */
export function containsSensitiveTaskContent(text: string): boolean {
  return TASK_CREDENTIAL_VALUE_PATTERNS.some((pattern) => pattern.test(text))
    || TASK_IDENTITY_VALUE_PATTERN.test(text)
    || PAN_IDENTIFIER_PATTERN.test(text)
}

/** Task-chat assistant output is rejected rather than rewritten if it contains a secret or identifier. */
export function containsSensitiveTaskOutput(text: string): boolean {
  return containsSensitiveTaskContent(text) || LONG_NUMBER_PATTERN.test(text)
}
