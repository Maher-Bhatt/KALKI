/**
 * The one place the renderer learns the account's plan. Every screen (sidebar, profile footer,
 * Plan page, Settings, Pets) reads usePlan(); none of them works out the plan on its own.
 *
 * Two server answers feed it: the account (/api/desktop/me, via the main process) and the plan
 * status the local service reads from KALKI Cloud (/api/plan/status). Both come from the verified
 * subscription on getkalki.xyz; resolvePlan picks the fresher one.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { kalki, type AccountState } from '@/lib/bridge'
import { featuresOf, hasPlan, nextPlan, PLAN_LABEL, resolvePlan, type Plan } from '../../../shared/entitlement'

export type { Plan } from '../../../shared/entitlement'
export { hasPlan, nextPlan, PLAN_LABEL, featuresOf } from '../../../shared/entitlement'

export interface BillingPaymentRow {
  id: string
  status: 'paid' | 'failed' | 'pending' | 'other'
  amount: number
  currency: string
  paidAt: number | null
  periodStart: number | null
  periodEnd: number | null
  paymentId: string
}

export interface PlanBillingDetails {
  plan: Plan
  period: 'monthly' | 'yearly'
  status: string
  until: number
  provider?: 'razorpay' | 'manual' | 'trial'
  subscriptionId?: string
  startedAt?: number | null
  currentPeriodStart?: number | null
  chargeAt?: number | null
  paidCycles?: number
  monthsPaid?: number
  totalCycles?: number | null
  currency?: 'INR' | 'USD'
  planAmount?: number
  totalPaid?: number
  payments?: BillingPaymentRow[]
}

export interface PlanStatus {
  plan?: Plan
  planSource?: 'cloud' | 'local'
  signedIn?: boolean
  limits?: { dailyMessages?: number; dailyVoiceTurns?: number; dailyTokens?: number }
  usage?: { messagesToday?: number; voiceToday?: number; tokensToday?: number; resetsAt?: string }
  billing?: PlanBillingDetails | null
}

interface PlanStore {
  account: AccountState
  accountAt: number
  status: PlanStatus | null
  statusAt: number
  error: string
}

const usePlanStore = create<PlanStore>(() => ({
  account: { phase: 'checking' },
  accountAt: 0,
  status: null,
  statusAt: 0,
  error: '',
}))

let started = false
let lastStatusFetch = 0
let lastAccountRefresh = 0

/** Read /api/plan/status from the local service (it asks KALKI Cloud). Throttled to once per 20 s. */
export async function refreshPlanStatus(force = false): Promise<void> {
  const now = Date.now()
  if (!force && now - lastStatusFetch < 20_000) return
  lastStatusFetch = now
  const snapshot = usePlanStore.getState().account
  const r = await kalki().get<PlanStatus & { error?: string }>('/api/plan/status').catch(() => null)
  if (snapshot !== usePlanStore.getState().account) return
  if (r?.ok && r.data) usePlanStore.setState({ status: r.data, statusAt: Date.now(), error: '' })
  else usePlanStore.setState({ error: r?.data?.error || "Couldn't load your plan." })
}

/** All windows observe account changes. Only the active main window drives refreshes. */
export function usePlanSync(sidecarReady: boolean, primary = false): void {
  useEffect(() => {
    if (started) return
    started = true
    let initial = true
    const onAccount = (a: AccountState) => usePlanStore.setState({ account: a, accountAt: Date.now(), status: null, statusAt: 0, error: '' })
    void kalki().account.get().then(a => { if (initial) { onAccount(a); void refreshPlanStatus(true) } })
    const off = kalki().account.onChange((a) => {
      initial = false
      onAccount(a as AccountState)
      void refreshPlanStatus(true)
    })
    const onFocus = () => {
      if (!primary || document.hidden) return
      const now = Date.now()
      if (now - lastAccountRefresh < 120_000) return
      lastAccountRefresh = now
      void kalki().account.refresh?.()
      void refreshPlanStatus()
    }
    window.addEventListener('focus', onFocus)
    return () => { initial = false; started = false; off?.(); window.removeEventListener('focus', onFocus) }
  }, [primary])

  useEffect(() => {
    if (!sidecarReady) return
    void refreshPlanStatus(true)
    if (!primary) return
    const onActivity = () => {
      if (!document.hidden && Date.now() - lastStatusFetch >= 5 * 60_000) void refreshPlanStatus()
    }
    const onReconnect = () => {
      if (usePlanStore.getState().account.phase !== 'signedIn') return
      void kalki().account.refresh?.()
      void kalki().sync.now()
      void refreshPlanStatus()
    }
    window.addEventListener('pointerdown', onActivity)
    window.addEventListener('keydown', onActivity)
    window.addEventListener('online', onReconnect)
    return () => {
      window.removeEventListener('pointerdown', onActivity)
      window.removeEventListener('keydown', onActivity)
      window.removeEventListener('online', onReconnect)
    }
  }, [sidecarReady, primary])
}

export interface PlanView {
  plan: Plan
  label: string
  paid: boolean
  next: Plan | null
  signedIn: boolean
  offline: boolean
  account: AccountState
  status: PlanStatus | null
  error: string
  ownedMarketplaceIds: string[]
  has: (min: Plan) => boolean
}

export function usePlan(): PlanView {
  const s = usePlanStore()
  const user = s.account.phase === 'signedIn' ? s.account.user : null
  const plan = user
    ? resolvePlan({
        account: user.profile?.plan,
        accountAt: s.accountAt,
        // Quota may reduce access. A stale quota response cannot grant a higher tier.
        quota: s.status?.planSource === 'cloud' && s.status.plan !== 'ultra' && user.profile.plan !== 'free'
          ? s.status.plan : undefined,
        quotaAt: s.statusAt,
      })
    : 'free'
  return {
    plan,
    label: PLAN_LABEL[plan],
    paid: hasPlan(plan, 'pro'),
    next: nextPlan(plan),
    signedIn: !!user,
    offline: s.account.phase === 'signedIn' && !!s.account.offline,
    account: s.account,
    status: s.status,
    error: s.error,
    ownedMarketplaceIds: Array.isArray(user?.ownedMarketplaceIds) ? user.ownedMarketplaceIds : [],
    has: (min: Plan) => hasPlan(plan, min),
  }
}

export const planFeatures = (plan: Plan) => featuresOf(plan)
