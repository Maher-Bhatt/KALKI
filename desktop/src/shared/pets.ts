/**
 * Pets: the desktop companions a user keeps. One is out on the desktop at a time; the others wait
 * in Settings > Companion. How many you can keep comes from your plan (entitlement.ts: Free 1,
 * Pro 3, Ultra 6). Bolt is free; the cat and dog come with Pro; the fox, bunny and panda with Ultra.
 *
 * The plan is decided on the server. The main process applies these rules to every change
 * (kalki:prefs:set), so the page can't add a pet or an animal the plan doesn't include, and a
 * lapsed plan keeps the first pets that fit and puts the rest away (they come back on upgrade).
 */
import { featuresOf, hasPlan, type Plan } from './entitlement.ts'

export interface PetSpecies {
  id: string
  name: string
  /** Lowest plan that includes this animal. */
  plan: Plan
  blurb: string
  /** Main colour (Bolt: the shell). */
  fur: string
  shade: string
  /** Belly, muzzle and paw pads. */
  belly: string
  /** Inner ears and nose (Bolt: the accent). */
  inner: string
  /** Arms and legs (the panda's are dark). */
  limb: string
  /** Eye colour on the face (Bolt's glow on its screen). */
  eye: string
}

export const PET_SPECIES: readonly PetSpecies[] = [
  { id: 'bolt', name: 'Bolt', plan: 'free', blurb: 'The desk robot. Dances to your music and naps when you are away.', fur: '#f5f0e6', shade: '#ddd3c1', belly: '#141b2d', inner: '#ff8a3d', limb: '#f5f0e6', eye: '#62f3ff' },
  { id: 'cat', name: 'Cat', plan: 'pro', blurb: 'A tabby with opinions. Curls up when you go quiet.', fur: '#f2a65a', shade: '#d9853a', belly: '#fff3e3', inner: '#ffb3bd', limb: '#f2a65a', eye: '#1c1e2b' },
  { id: 'dog', name: 'Dog', plan: 'pro', blurb: 'A floppy-eared pup who is always happy to see you.', fur: '#c8915b', shade: '#a8743f', belly: '#f7e6cf', inner: '#3a2a22', limb: '#c8915b', eye: '#1c1e2b' },
  { id: 'fox', name: 'Fox', plan: 'ultra', blurb: 'Quick, curious and very proud of its tail.', fur: '#ff8a3d', shade: '#e06a1f', belly: '#fff7ee', inner: '#2a1b14', limb: '#3a2a22', eye: '#1c1e2b' },
  { id: 'bunny', name: 'Bunny', plan: 'ultra', blurb: 'Soft, bouncy, and its ears never stop moving.', fur: '#f4f1f6', shade: '#dcd6e2', belly: '#ffffff', inner: '#ffb6c9', limb: '#f4f1f6', eye: '#1c1e2b' },
  { id: 'panda', name: 'Panda', plan: 'ultra', blurb: 'Calm, round, and very good at sitting still.', fur: '#fbfbf7', shade: '#e3e3dc', belly: '#ffffff', inner: '#26262a', limb: '#26262a', eye: '#ffffff' },
]

export interface PetProfile {
  id: string
  name: string
  species: string
}

export const DEFAULT_PET: PetProfile = { id: 'bolt', name: 'Bolt', species: 'bolt' }

export function speciesOf(id: unknown): PetSpecies {
  return PET_SPECIES.find((s) => s.id === id) ?? PET_SPECIES[0]
}

export function speciesAllowed(id: unknown, plan: unknown): boolean {
  const s = PET_SPECIES.find((x) => x.id === id)
  return !!s && hasPlan(plan, s.plan)
}

export function petLimit(plan: unknown): number {
  return featuresOf(plan as Plan).pets
}

const cleanName = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 24) : '')

/** Well-formed pets only: unique ids, a name, a known animal. At most six (the Ultra limit). */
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
    out.push({ id, name, species: speciesOf(r.species).id })
    if (out.length >= 6) break
  }
  return out
}

/**
 * What the plan allows: the first `limit` pets, each an animal the plan includes (others show
 * as Bolt), and an active pet that is one of them.
 */
export function petsForPlan(pets: PetProfile[], active: string, plan: unknown): { pets: PetProfile[]; active: PetProfile } {
  const list = (pets.length ? pets : [DEFAULT_PET]).slice(0, petLimit(plan))
    .map((p) => (speciesAllowed(p.species, plan) ? p : { ...p, species: 'bolt' }))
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
 * only pick animals the plan includes; an animal a pet already was is kept (a lapsed plan doesn't
 * turn a cat you're renaming into Bolt). Pets past the plan's limit that were stored earlier stay put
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
      if (speciesAllowed(p.species, plan)) return p
      const old = before.get(p.id)
      return { ...p, species: old && old.species === p.species ? old.species : 'bolt' }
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
