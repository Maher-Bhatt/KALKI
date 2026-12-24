import { accountState } from './account'
import type { Plan } from '../shared/entitlement'
import { accessWindow } from '../shared/accessWindow'

/** The signed-in account's plan as the server reported it; Free when signed out or unknown. */
export function currentPlan(): Plan {
  const s = accountState()
  if (s.phase !== 'signedIn') return 'free'
  return accessWindow(s.user.profile.plan, s.user.billing?.accessEndsAt ?? s.user.billing?.until, Date.now())
}

/** Permanently purchased / claimed Marketplace SKUs reported by /api/desktop/me. */
export function currentOwnedMarketplaceIds(): string[] {
  const s = accountState()
  if (s.phase !== 'signedIn' || !Array.isArray(s.user.ownedMarketplaceIds)) return []
  return s.user.ownedMarketplaceIds
    .map((id) => (typeof id === 'string' ? id.trim().toLowerCase() : ''))
    .filter(Boolean)
}
