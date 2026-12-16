/** No history scan or background enrollment. A completed, typed, first turn
 * can be edited and exported by its author for offline review only. */
type Turn = {
  content: string; role: string; done?: boolean; failed?: boolean; error?: string
  tools?: unknown[]; reviewable?: boolean
}

export function reviewPair(turns: readonly Turn[]) {
  if (turns.length !== 2) return null
  const [question,answer] = turns
  if (question.role !== 'user' || answer.role !== 'assistant' || !answer.reviewable) return null
  if (turns.some(t => !t.done || t.failed || t.error || t.tools?.length || !safeExample(t.content))) return null
  return { prompt:question.content.trim(), response:answer.content.trim() }
}

// Conservative prefilter. Human review is still required for both fields.
export function safeExample(raw:string) {
  const s=raw.trim().normalize('NFKC')
  return s.length >= 3 && s.length <= 2000
    && !/[@\\<>]|:\/\/|www\.|(?:^|\s)\/\w+\/|[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\ufeff]/u.test(s)
    && !/(?:\p{Nd}[\s().+-]*){6}|[a-z\d_-]{30,}|\b(?:sk[-_]|ghp_|AIza|gsk_|eyJ|pk_live)/iu.test(s)
    && !/\b(?:api.?key|password|passcode|secret|token|cookie|bearer|authorization|private key|otp|cvv|aadhaar|screenshot|attachment|clipboard)\b/iu.test(s)
    && !s.includes('```')
}

export function exportExample(prompt:string,response:string,consent:boolean) {
  if (consent !== true || !safeExample(prompt) || !safeExample(response)) return null
  return {
    schema:'kalki.review.v1',
    receipt:crypto.randomUUID(),
    approvedAt:new Date().toISOString(),
    scope:'one-example-model-training',
    messages:[{role:'user',content:prompt.trim()},{role:'assistant',content:response.trim()}],
  }
}
