/**
 * Pets: the desktop companions a user keeps. One is out on the desktop at a time; the others wait
 * in Settings > Companion. How many you can keep comes from your plan (entitlement.ts: Free 1,
 * Pro 3, Ultra 6), and the extra looks are Pro and Ultra.
 *
 * The plan is decided on the server. The main process applies these rules to every change
 * (kalki:prefs:set), so the page can't add a pet or a look the plan doesn't include, and a
 * lapsed plan keeps the first pets that fit and puts the rest away (they come back on upgrade).
 */
import { featuresOf, hasPlan, type Plan } from './entitlement.ts'

export interface PetSkin {
  id: string
  name: string
  /** Lowest plan that includes this look. */
  plan: Plan
  shell: string
  shade: string
  accent: string
  screen: string
  eye: string
}

export const PET_SKINS: readonly PetSkin[] = [
  { id: 'classic', name: 'Classic', plan: 'free', shell: '#f5f0e6', shade: '#ddd3c1', accent: '#ff8a3d', screen: '#141b2d', eye: '#62f3ff' },
  { id: 'midnight', name: 'Midnight', plan: 'pro', shell: '#2b3550', shade: '#1e2639', accent: '#7aa2ff', screen: '#0b0f1a', eye: '#9fd0ff' },
  { id: 'mint', name: 'Mint', plan: 'pro', shell: '#dff3e8', shade: '#bfdccc', accent: '#3fb57d', screen: '#10221a', eye: '#7dffc4' },
  { id: 'sakura', name: 'Sakura', plan: 'pro', shell: '#fbe7ec', shade: '#ecc9d2', accent: '#ff6f91', screen: '#261420', eye: '#ffb3d1' },
  { id: 'onyx', name: 'Onyx', plan: 'ultra', shell: '#26262a', shade: '#18181b', accent: '#f3c15e', screen: '#000000', eye: '#ffd76a' },
  { id: 'aurora', name: 'Aurora', plan: 'ultra', shell: '#e9e4ff', shade: '#cfc6f2', accent: '#8b6cff', screen: '#120c26', eye: '#7dfff0' },
]

export interface PetProfile {
  id: string
  name: string
  skin: string
}

export const DEFAULT_PET: PetProfile = { id: 'bolt', name: 'Bolt', skin: 'classic' }

export function skinOf(id: unknown): PetSkin {
  return PET_SKINS.find((s) => s.id === id) ?? PET_SKINS[0]
}

export function skinAllowed(id: unknown, plan: unknown): boolean {
  const s = PET_SKINS.find((x) => x.id === id)
  return !!s && hasPlan(plan, s.plan)
}

export function petLimit(plan: unknown): number {
  return featuresOf(plan as Plan).pets
}

const cleanName = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 24) : '')

/** Well-formed pets only: unique ids, a name, a known look. At most six (the Ultra limit). */
export function cleanPets(value: unknown): PetProfile[] {
  if (!Array.isArray(value)) return []
  const out: PetProfile[] = []
  const seen = new Set<string>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const id = typeof r.id === 'string' && /^[a-z0-9-]{1,32}$/.test(r.id) ? r.id : ''
    const name = cleanName(r.name)
    if (!id || !name || seen.has(id)) continue
    seen.add(id)
    out.push({ id, name, skin: skinOf(r.skin).id })
    if (out.length >= 6) break
  }
  return out
}

/**
 * What the plan allows: the first `limit` pets, each with a look the plan includes (others show
 * as Classic), and an active pet that is one of them.
 */
export function petsForPlan(pets: PetProfile[], active: string, plan: unknown): { pets: PetProfile[]; active: PetProfile } {
  const list = (pets.length ? pets : [DEFAULT_PET]).slice(0, petLimit(plan))
    .map((p) => (skinAllowed(p.skin, plan) ? p : { ...p, skin: 'classic' }))
  return { pets: list, active: list.find((p) => p.id === active) ?? list[0] }
}

/** The stored roster, or the one pet a v2.0 profile had (named from the old petName). */
export function rosterOf(pets: unknown, petName: unknown): PetProfile[] {
  const list = cleanPets(pets)
  if (list.length) return list
  return [{ ...DEFAULT_PET, name: cleanName(petName) || DEFAULT_PET.name }]
}

/**
 * Apply a change the page asked for. The page may only keep as many pets as the plan allows and
 * only give them looks the plan includes; a look it already had is kept (a lapsed plan doesn't
 * repaint a pet you're renaming). Pets past the plan's limit that were stored earlier stay put
 * away, so they come back on upgrade.
 */
export function applyPetsPatch(
  stored: PetProfile[],
  patchPets: unknown,
  patchActive: unknown,
  currentActive: string,
  plan: unknown,
): { pets: PetProfile[]; activePet: string } {
  const limit = petLimit(plan)
  let pets = stored
  if (patchPets !== undefined) {
    const before = new Map(stored.map((p) => [p.id, p]))
    const wanted = cleanPets(patchPets).slice(0, limit).map((p) => {
      if (skinAllowed(p.skin, plan)) return p
      const old = before.get(p.id)
      return { ...p, skin: old && old.skin === p.skin ? old.skin : 'classic' }
    })
    const ids = new Set(wanted.map((p) => p.id))
    const away = stored.slice(limit).filter((p) => !ids.has(p.id))
    pets = (wanted.length ? wanted : [DEFAULT_PET]).concat(away).slice(0, 6)
  }
  const shown = pets.slice(0, limit)
  const want = typeof patchActive === 'string' ? patchActive : currentActive
  const activePet = shown.some((p) => p.id === want) ? want : shown[0].id
  return { pets, activePet }
}
