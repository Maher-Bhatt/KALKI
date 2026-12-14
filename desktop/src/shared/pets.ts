/**
 * Pets: the desktop companions a user keeps. One is out on the desktop at a time; the others wait
 * in Settings > Companion. How many you can keep comes from your plan (entitlement.ts: Free 1,
 * Pro 3, Ultra 6) PLUS any permanently owned collectible pets from the KALKI Marketplace.
 * Bolt is free; the cat and dog come with Pro; the fox, bunny and panda with Ultra.
 */
import { featuresOf, hasPlan, type Plan } from './entitlement.ts'

export interface PetSpecies {
  id: string
  name: string
  /** Lowest plan that includes this animal (when skuId is not set). */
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
  /** Optional Marketplace SKU identifier that permanently unlocks this collectible species. */
  skuId?: string
  /** Optional crest/ear motif for collectible pets. */
  earStyle?: 'antenna' | 'shiba' | 'dragon' | 'leaf' | 'visor'
  crestColor?: string
}

export const PET_SPECIES: readonly PetSpecies[] = [
  { id: 'bolt', name: 'Bolt', plan: 'free', blurb: 'The desk robot. Dances to your music and naps when you are away.', fur: '#f5f0e6', shade: '#ddd3c1', belly: '#141b2d', inner: '#ff8a3d', limb: '#f5f0e6', eye: '#62f3ff' },
  { id: 'cat', name: 'Cat', plan: 'pro', blurb: 'A tabby with opinions. Curls up when you go quiet.', fur: '#f2a65a', shade: '#d9853a', belly: '#fff3e3', inner: '#ffb3bd', limb: '#f2a65a', eye: '#1c1e2b' },
  { id: 'dog', name: 'Dog', plan: 'pro', blurb: 'A floppy-eared pup who is always happy to see you.', fur: '#c8915b', shade: '#a8743f', belly: '#f7e6cf', inner: '#3a2a22', limb: '#c8915b', eye: '#1c1e2b' },
  { id: 'fox', name: 'Fox', plan: 'ultra', blurb: 'Quick, curious and very proud of its tail.', fur: '#ff8a3d', shade: '#e06a1f', belly: '#fff7ee', inner: '#2a1b14', limb: '#3a2a22', eye: '#1c1e2b' },
  { id: 'bunny', name: 'Bunny', plan: 'ultra', blurb: 'Soft, bouncy, and its ears never stop moving.', fur: '#f4f1f6', shade: '#dcd6e2', belly: '#ffffff', inner: '#ffb6c9', limb: '#f4f1f6', eye: '#1c1e2b' },
  { id: 'panda', name: 'Panda', plan: 'ultra', blurb: 'Calm, round, and very good at sitting still.', fur: '#fbfbf7', shade: '#e3e3dc', belly: '#ffffff', inner: '#26262a', limb: '#26262a', eye: '#ffffff' },
]

export const MARKETPLACE_PET_SPECIES: readonly PetSpecies[] = [
  { id: 'kibo', name: 'Kibo', skuId: 'pet-spirit-kibo', plan: 'free', earStyle: 'leaf', crestColor: '#9ef8c8', blurb: 'Mint botanical sprite unlocked in KALKI Marketplace.', fur: '#57d996', shade: '#38b676', belly: '#d7ffea', inner: '#20784e', limb: '#2b9460', eye: '#103b25' },
  { id: 'nova', name: 'Nova', skuId: 'pet-astronaut-nova', plan: 'ultra', earStyle: 'visor', crestColor: '#62f3ff', blurb: 'Orbital EVA suit bot from KALKI Marketplace.', fur: '#eef4ff', shade: '#c9d6ec', belly: '#192642', inner: '#62f3ff', limb: '#9cb0d1', eye: '#ffbe3d' },
  { id: 'kuro', name: 'Kuro', skuId: 'pet-samurai-kuro', plan: 'ultra', earStyle: 'shiba', crestColor: '#f59e0b', blurb: 'Night-runner cyber shiba from KALKI Marketplace.', fur: '#2f2c48', shade: '#1e1b30', belly: '#f3e9dc', inner: '#ff4d6d', limb: '#221f36', eye: '#ff4d6d' },
  { id: 'draco', name: 'Draco', skuId: 'pet-dragon-draco', plan: 'ultra', earStyle: 'dragon', crestColor: '#f59e0b', blurb: 'Jade-gold pocket dragon from KALKI Marketplace.', fur: '#2ca87a', shade: '#1d7a57', belly: '#ffe3a3', inner: '#f59e0b', limb: '#186346', eye: '#ffe066' },
]

export const ALL_PET_SPECIES: readonly PetSpecies[] = [...PET_SPECIES, ...MARKETPLACE_PET_SPECIES]

/** Hoodie colours a pet can wear: main cloth, the shaded side and the drawstrings/trim. */
export interface HoodieColor { id: string; name: string; main: string; shade: string; trim: string; skuId?: string }

export const HOODIE_COLORS: readonly HoodieColor[] = [
  { id: 'midnight', name: 'Midnight', main: '#2b3350', shade: '#1d2238', trim: '#62f3ff' },
  { id: 'crimson', name: 'Crimson', main: '#e0435a', shade: '#b52e44', trim: '#ffd34e' },
  { id: 'forest', name: 'Forest', main: '#2f8f6b', shade: '#1f6b4f', trim: '#f5f0e6' },
  { id: 'sky', name: 'Sky', main: '#3b82f6', shade: '#2563c9', trim: '#ffffff' },
  { id: 'lilac', name: 'Lilac', main: '#a78bfa', shade: '#8466e0', trim: '#fff3b0' },
  { id: 'sunny', name: 'Sunny', main: '#f5b83d', shade: '#d9972a', trim: '#1c1e2b' },
  { id: 'blush', name: 'Blush', main: '#ff8fbf', shade: '#e66d9f', trim: '#ffffff' },
]

export const MARKETPLACE_HOODIE_COLORS: readonly HoodieColor[] = [
  { id: 'founder-gold', name: 'Founder Gold', main: '#2a200d', shade: '#191206', trim: '#ffd34e', skuId: 'outfit-founder-hoodie' },
  { id: 'neon-violet', name: 'Neon Violet', main: '#4c1d95', shade: '#2e1065', trim: '#c4b5fd', skuId: 'outfit-founder-hoodie' },
  { id: 'holo-cyan', name: 'Holo Cyan', main: '#0e495c', shade: '#082e3b', trim: '#67e8f9', skuId: 'outfit-cyber-visor' },
  { id: 'phantom-rose', name: 'Phantom Rose', main: '#701a3f', shade: '#4a0e28', trim: '#fda4af', skuId: 'outfit-cyber-visor' },
]

export const ALL_HOODIE_COLORS: readonly HoodieColor[] = [...HOODIE_COLORS, ...MARKETPLACE_HOODIE_COLORS]

/** What a pet wears. `hoodie` is a HOODIE_COLORS or Marketplace hoodie id, or 'none'. */
export interface PetOutfit {
  hoodie: string
  goggles: boolean
  watch: boolean
  kicks: boolean
}

const DEFAULT_HOODIE: Record<string, string> = {
  bolt: 'midnight', cat: 'sky', dog: 'crimson', fox: 'midnight', bunny: 'lilac', panda: 'forest',
  kibo: 'forest', nova: 'holo-cyan', kuro: 'crimson', draco: 'founder-gold',
}

/** The outfit a pet starts with: a hoodie that suits the animal, goggles, a watch and sneakers. */
export function defaultOutfit(species: unknown): PetOutfit {
  return { hoodie: DEFAULT_HOODIE[speciesOf(species).id] ?? 'midnight', goggles: true, watch: true, kicks: true }
}

export function hoodieOf(id: unknown): HoodieColor | null {
  return ALL_HOODIE_COLORS.find((h) => h.id === id) ?? null
}

export function hoodieAllowed(id: unknown, ownedMarketplaceIds: readonly string[] = []): boolean {
  if (id === 'none') return true
  const h = hoodieOf(id)
  if (!h) return false
  if (!h.skuId) return true
  return ownedMarketplaceIds.includes(h.skuId)
}

/** A well-formed outfit, or null when there is nothing usable (the pet then wears its default). */
export function cleanOutfit(v: unknown, ownedMarketplaceIds?: readonly string[]): PetOutfit | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const found = hoodieOf(r.hoodie)
  const allowed = found && (!ownedMarketplaceIds || !found.skuId || ownedMarketplaceIds.includes(found.skuId))
  const hoodie = r.hoodie === 'none' || allowed ? (r.hoodie as string) : 'none'
  return { hoodie, goggles: r.goggles === true, watch: r.watch === true, kicks: r.kicks === true }
}

export interface PetProfile {
  id: string
  name: string
  species: string
  /** Missing on pets made before 2.3: they wear defaultOutfit(species). */
  outfit?: PetOutfit
}

/** What this pet wears now. */
export function outfitOf(p: Pick<PetProfile, 'species' | 'outfit'> | null | undefined): PetOutfit {
  return cleanOutfit(p?.outfit) ?? defaultOutfit(p?.species)
}

export const DEFAULT_PET: PetProfile = { id: 'bolt', name: 'Bolt', species: 'bolt' }

export function speciesOf(id: unknown): PetSpecies {
  return ALL_PET_SPECIES.find((s) => s.id === id) ?? PET_SPECIES[0]
}

export function speciesAllowed(id: unknown, plan: unknown, ownedMarketplaceIds: readonly string[] = []): boolean {
  const s = ALL_PET_SPECIES.find((x) => x.id === id)
  if (!s) return false
  if (s.skuId) {
    return ownedMarketplaceIds.includes(s.skuId)
  }
  return hasPlan(plan, s.plan)
}

export function petLimit(plan: unknown, ownedMarketplaceIds: readonly string[] = []): number {
  const base = featuresOf(plan as Plan).pets
  if (!ownedMarketplaceIds.length) return base
  const ownedBonus = MARKETPLACE_PET_SPECIES.filter((s) => s.skuId && ownedMarketplaceIds.includes(s.skuId)).length
  return Math.min(10, base + ownedBonus)
}

const cleanName = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 24) : '')

/** Well-formed pets only: unique ids, a name, a known animal. */
export function cleanPets(value: unknown, maxCount = 10): PetProfile[] {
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
    const outfit = cleanOutfit(r.outfit)
    out.push({ id, name, species: speciesOf(r.species).id, ...(outfit ? { outfit } : {}) })
    if (out.length >= maxCount) break
  }
  return out
}

/**
 * What the plan + owned Marketplace unlocks allow: the first `limit` pets, each an allowed animal
 * (others show as Bolt), and an active pet that is one of them.
 */
export function petsForPlan(
  pets: PetProfile[],
  active: string,
  plan: unknown,
  ownedMarketplaceIds: readonly string[] = [],
): { pets: PetProfile[]; active: PetProfile } {
  const limit = petLimit(plan, ownedMarketplaceIds)
  const list = (pets.length ? pets : [DEFAULT_PET]).slice(0, limit)
    .map((p) => (speciesAllowed(p.species, plan, ownedMarketplaceIds) ? p : { ...p, species: 'bolt' }))
  return { pets: list, active: list.find((p) => p.id === active) ?? list[0] }
}

/** The stored roster, or the one pet a v2.0 profile had (named from the old petName). */
export function rosterOf(pets: unknown, petName: unknown): PetProfile[] {
  const list = cleanPets(pets)
  if (list.length) return list
  return [{ ...DEFAULT_PET, name: cleanName(petName) || DEFAULT_PET.name }]
}

/**
 * Apply a change the page asked for. Enforces plan + owned Marketplace SKU permissions safely while
 * keeping extra stored pets for later upgrades or re-sync.
 */
export function applyPetsPatch(
  stored: PetProfile[],
  patchPets: unknown,
  patchActive: unknown,
  currentActive: string,
  plan: unknown,
  ownedMarketplaceIds: readonly string[] = [],
): { pets: PetProfile[]; activePet: string } {
  const limit = petLimit(plan, ownedMarketplaceIds)
  let pets = stored
  if (patchPets !== undefined) {
    const before = new Map(stored.map((p) => [p.id, p]))
    const wanted = cleanPets(patchPets).slice(0, limit).map((p) => {
      const safeOutfit = p.outfit ? cleanOutfit(p.outfit, ownedMarketplaceIds) ?? undefined : undefined
      const normalized = { ...p, ...(safeOutfit ? { outfit: safeOutfit } : {}) }
      if (speciesAllowed(p.species, plan, ownedMarketplaceIds)) return normalized
      const old = before.get(p.id)
      return { ...normalized, species: old && old.species === p.species ? old.species : 'bolt' }
    })
    const ids = new Set(wanted.map((p) => p.id))
    const away = stored.slice(limit).filter((p) => !ids.has(p.id))
    pets = (wanted.length ? wanted : [DEFAULT_PET]).concat(away).slice(0, 10)
  }
  const shown = pets.slice(0, limit)
  const want = typeof patchActive === 'string' ? patchActive : currentActive
  const activePet = shown.some((p) => p.id === want) ? want : shown[0].id
  return { pets, activePet }
}
