/** Credential and identity-number language that should stay out of provider requests and saved chat. */
export const SENSITIVE_CONTENT_PATTERN = /\b(otp|one time password|pin|password|passcode|account number|credential|cvv|aadhaar|aadhar|passport number|passport no\.?|pan card|pan number|tax id|identity number)\b/i

export function containsSensitiveContent(text: string): boolean {
  return SENSITIVE_CONTENT_PATTERN.test(text)
}
