import { petsForPlan, rosterOf, type PetProfile } from '../../../shared/pets'
import type { Prefs } from './bridge'
import { usePlan, usePlanSync } from './plan'

/**
 * The pet that's out on the desktop, as the plan allows it (a look a lapsed plan no longer
 * includes shows as Classic). For windows other than the main one, which don't run the plan sync.
 */
export function useActivePet(prefs: Prefs | null | undefined): PetProfile {
  usePlanSync(false)
  const { plan, ownedMarketplaceIds } = usePlan()
  return petsForPlan(rosterOf(prefs?.pets, prefs?.petName), prefs?.activePet ?? '', plan, ownedMarketplaceIds).active
}
