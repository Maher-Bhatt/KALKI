import { accountState } from './account'
import { normalizePlan, type Plan } from '../shared/entitlement'

/** The signed-in account's plan as the server reported it; Free when signed out or unknown. */
export function currentPlan(): Plan {
  const s = accountState()
  return s.phase === 'signedIn' ? normalizePlan(s.user.profile.plan) : 'free'
}
