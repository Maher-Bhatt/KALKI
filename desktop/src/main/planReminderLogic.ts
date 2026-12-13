/**
 * When to remind someone about their plan, and what to say. Pure, so it is tested
 * (tests/planReminderLogic.test.ts); planReminder.ts shows the notification and remembers
 * what was shown.
 *
 * Each milestone is shown once per plan period (3 days left, 1 day left, ends today, ended),
 * and a failing renewal at most once a day. A plan that renews normally is never nagged.
 */

export interface BillingInfo {
  plan: 'pro' | 'ultra'
  status: 'active' | 'pending' | 'cancelled' | 'halted'
  until: number
  provider?: 'razorpay' | 'manual' | 'trial'
}

export interface Reminder {
  /** Unique per milestone and period: remembered so it is shown only once. */
  key: string
  title: string
  body: string
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
const PLAN = { pro: 'Pro', ultra: 'Ultra' } as const

export function cleanBillingInfo(v: unknown): BillingInfo | null {
  if (!v || typeof v !== 'object') return null
  const b = v as Record<string, unknown>
  if ((b.plan !== 'pro' && b.plan !== 'ultra') || typeof b.until !== 'number' || !Number.isFinite(b.until)) return null
  if (!['active', 'pending', 'cancelled', 'halted'].includes(String(b.status))) return null
  const provider = b.provider === 'manual' ? 'manual' : b.provider === 'trial' ? 'trial' : 'razorpay'
  return { plan: b.plan, status: b.status as BillingInfo['status'], until: b.until, provider }
}

function dayStamp(ms: number): string {
  return new Date(ms + 5.5 * HOUR).toISOString().slice(0, 10)
}

/** The reminder due now, or null. `shown` holds keys already shown. */
export function dueReminder(b: BillingInfo | null, now: number, shown: ReadonlySet<string>): Reminder | null {
  if (!b) return null
  const name = PLAN[b.plan]
  const gift = b.provider === 'manual'
  const trial = b.provider === 'trial'
  const left = b.until - now
  const once = (key: string, title: string, body: string): Reminder | null => (shown.has(key) ? null : { key, title, body })

  if (b.status === 'pending' || b.status === 'halted') {
    if (left < -3 * DAY) return null
    return once(`retry:${b.until}:${dayStamp(now)}`, `Your KALKI ${name} payment didn't go through`,
      'Update your payment method on getkalki.xyz to keep your plan. Razorpay will try again.')
  }
  // Plans that renew by themselves don't need a reminder.
  if (b.status !== 'cancelled') return null

  const ends = trial ? 'Your 3-day' : gift ? 'Your gifted' : 'Your'
  const suffix = trial ? ' trial' : ''
  if (left <= 0) {
    if (left < -2 * DAY) return null
    return once(`ended:${b.until}`, trial ? `Your KALKI ${name} trial has ended` : `KALKI ${name} has ended`,
      'You are on Free now. Everything on your PC still works. Upgrade anytime on getkalki.xyz.')
  }
  if (left <= 8 * HOUR) {
    return once(`today:${b.until}`, `${ends} KALKI ${name}${suffix} ends today`, 'Subscribe on getkalki.xyz to keep your pets, scenes and higher limits.')
  }
  if (left <= DAY + 2 * HOUR) {
    return once(`1d:${b.until}`, `${ends} KALKI ${name}${suffix} ends tomorrow`, 'Subscribe on getkalki.xyz to keep everything unlocked.')
  }
  if (left <= 3 * DAY) {
    const days = Math.ceil(left / DAY)
    return once(`3d:${b.until}`, `${ends} KALKI ${name}${suffix} ends in ${days} days`, 'Choose Pro or Ultra on getkalki.xyz whenever you are ready.')
  }
  return null
}

/** Keys worth keeping: drop ones for periods that ended long ago so the file stays small. */
export function pruneShown(keys: string[], now: number): string[] {
  return keys.filter((k) => {
    const until = Number(k.split(':')[1])
    return Number.isFinite(until) && until > now - 30 * DAY
  }).slice(-50)
}
