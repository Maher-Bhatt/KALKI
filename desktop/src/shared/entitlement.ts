/**
 * KALKI's one entitlement model, shared by the main process and the renderer.
 *
 * The plan itself is decided only on the server (getkalki.xyz, from the verified Razorpay
 * subscription). The app never grants a plan; it only reads it and asks these helpers what that
 * plan includes. Every "is this Pro?" question goes through hasPlan(), so Ultra (which includes
 * everything in Pro) can never again be shown as Free or locked out of a Pro feature.
 */
export type Plan = 'free' | 'pro' | 'ultra'

export const PLANS: readonly Plan[] = ['free', 'pro', 'ultra']

const RANK: Record<Plan, number> = { free: 0, pro: 1, ultra: 2 }

export const PLAN_LABEL: Record<Plan, string> = { free: 'Free', pro: 'Pro', ultra: 'Ultra' }

/** Anything unknown, missing or misspelled is Free: never a paid plan on doubt. */
export function normalizePlan(raw: unknown): Plan {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return v === 'pro' || v === 'ultra' ? v : 'free'
}

/** True when `plan` includes everything in `min` (Ultra includes Pro). */
export function hasPlan(plan: unknown, min: Plan): boolean {
  return RANK[normalizePlan(plan)] >= RANK[min]
}

export const isPaid = (plan: unknown): boolean => hasPlan(plan, 'pro')

/** What the app can offer next: Free → Pro, Pro → Ultra, Ultra → nothing. */
export function nextPlan(plan: unknown): Plan | null {
  const p = normalizePlan(plan)
  return p === 'free' ? 'pro' : p === 'pro' ? 'ultra' : null
}

/** Feature limits per plan. Only for what the app shows; the server enforces its own copy. */
export interface PlanFeatures {
  dailyMessages: number
  dailyVoiceTurns: number
  pets: number
  premiumVoices: boolean
  extraThemes: boolean
}

export const FEATURES: Record<Plan, PlanFeatures> = {
  free: { dailyMessages: 40, dailyVoiceTurns: 20, pets: 1, premiumVoices: false, extraThemes: false },
  pro: { dailyMessages: 400, dailyVoiceTurns: 200, pets: 3, premiumVoices: true, extraThemes: true },
  ultra: { dailyMessages: 1500, dailyVoiceTurns: 800, pets: 6, premiumVoices: true, extraThemes: true },
}

export const featuresOf = (plan: unknown): PlanFeatures => FEATURES[normalizePlan(plan)]

/**
 * Pick the plan to show from the two server answers the app gets: the account profile
 * (/api/desktop/me) and the cloud quota (/api/desktop/ai/usage, via the local service). The quota
 * is read more often, so when both are present and differ, the fresher one wins.
 */
export function resolvePlan(sources: { account?: unknown; quota?: unknown; quotaAt?: number; accountAt?: number }): Plan {
  const { account, quota, quotaAt = 0, accountAt = 0 } = sources
  const a = account === undefined ? null : normalizePlan(account)
  const q = quota === undefined || quota === null || quota === '' ? null : normalizePlan(quota)
  if (a && q) return quotaAt >= accountAt ? q : a
  return q ?? a ?? 'free'
}
