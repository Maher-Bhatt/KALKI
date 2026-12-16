/**
 * In-app milestone review prompt logic (Wave 4.5).
 * Prompts once after successful commands across >= 3 distinct days.
 * Identical honest ask with zero rewards; Store builds open the Store review page
 * and standalone EXE builds open web feedback.
 */
export type ReviewPromptStatus = 'pending' | 'dismissed' | 'submitted'

export const STORE_REVIEW_URI = 'ms-windows-store://review/?ProductId=9P6HJPQZBGFQ'
export const WEB_FEEDBACK_URI = 'https://www.getkalki.xyz/support#feedback'
export const REVIEW_MIN_ACTIVE_DAYS = 3

export function recordCommandDay(days: readonly string[] | undefined, dayIso: string): string[] {
  const cleanDay = /^\d{4}-\d{2}-\d{2}$/.test(dayIso) ? dayIso : ''
  const next = (days ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  if (cleanDay && !next.includes(cleanDay)) next.push(cleanDay)
  next.sort()
  return next.slice(-14)
}

export function shouldPromptReview(opts: {
  activeCommandDays?: readonly string[]
  reviewPromptStatus?: ReviewPromptStatus
  onboarded?: boolean
}): boolean {
  if (opts.onboarded === false) return false
  if (opts.reviewPromptStatus && opts.reviewPromptStatus !== 'pending') return false
  const distinct = new Set((opts.activeCommandDays ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  return distinct.size >= REVIEW_MIN_ACTIVE_DAYS
}

export function reviewTargetForBuild(isStoreBuild: boolean): { url: string; label: string } {
  return isStoreBuild
    ? { url: STORE_REVIEW_URI, label: 'Rate on Microsoft Store' }
    : { url: WEB_FEEDBACK_URI, label: 'Share feedback' }
}
