/**
 * Pets: the desktop companions a user keeps. One is out on the desktop at a time; the others wait
 * in Settings > Companion. How many you can keep comes from your plan (entitlement.ts: Free 1,
 * Pro 3, Ultra 6) PLUS any permanently owned collectible pets from the KALKI Marketplace.
 * Bolt is free; the cat and dog come with Pro; the fox, bunny and panda with Ultra.
 */
import { featuresOf, hasPlan, type Plan } from './entitlement.ts'

export type PetBodyStyle = 'robot' | 'chibi' | 'drake' | 'ghost' | 'mecha'
export type PetEarStyle =
  | 'antenna' | 'shiba' | 'dragon' | 'leaf' | 'visor'
  | 'volt-ears' | 'flame-horn' | 'shell-crest' | 'ghost-spikes' | 'aura-ears'
  | 'psychic-ears' | 'iron-helm' | 'spider-mask' | 'panther-ears' | 'mystic-halo'
  | 'viking-wings' | 'oni-horns' | 'voxel-cube' | 'knight-horns' | 'kitsune-ears'
  | 'crown-crest' | 'cat-hood'
export type PetTailStyle = 'none' | 'volt' | 'flame' | 'drake' | 'ghost' | 'aura' | 'fluffy' | 'cable' | 'leaf'
export type PetChestCore = 'led' | 'arc' | 'spider' | 'volt' | 'mystic' | 'emerald' | 'matrix' | 'triforce' | 'none'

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
  /** Body chassis architecture & trait motifs for collectible pets. */
  bodyStyle?: PetBodyStyle
  earStyle?: PetEarStyle
  tailStyle?: PetTailStyle
  chestCore?: PetChestCore
  crestColor?: string
  cheekColor?: string
  auraColor?: string
}

export const PET_SPECIES: readonly PetSpecies[] = [
  { id: 'bolt', name: 'Bolt', plan: 'free', blurb: 'The desk robot. Dances to your music and naps when you are away.', fur: '#f7fcff', shade: '#abc7eb', belly: '#102449', inner: '#3975ff', limb: '#e1efff', eye: '#69f7ff' },
  { id: 'cat', name: 'Cat', plan: 'pro', blurb: 'A tabby with opinions. Curls up when you go quiet.', fur: '#f2a65a', shade: '#d9853a', belly: '#fff3e3', inner: '#ffb3bd', limb: '#f2a65a', eye: '#1c1e2b' },
  { id: 'dog', name: 'Dog', plan: 'pro', blurb: 'A floppy-eared pup who is always happy to see you.', fur: '#c8915b', shade: '#a8743f', belly: '#f7e6cf', inner: '#3a2a22', limb: '#c8915b', eye: '#1c1e2b' },
  { id: 'fox', name: 'Fox', plan: 'ultra', blurb: 'Quick, curious and very proud of its tail.', fur: '#ff8a3d', shade: '#e06a1f', belly: '#fff7ee', inner: '#2a1b14', limb: '#3a2a22', eye: '#1c1e2b' },
  { id: 'bunny', name: 'Bunny', plan: 'ultra', blurb: 'Soft, bouncy, and its ears never stop moving.', fur: '#f4f1f6', shade: '#dcd6e2', belly: '#ffffff', inner: '#ffb6c9', limb: '#f4f1f6', eye: '#1c1e2b' },
  { id: 'panda', name: 'Panda', plan: 'ultra', blurb: 'Calm, round, and very good at sitting still.', fur: '#fbfbf7', shade: '#e3e3dc', belly: '#ffffff', inner: '#26262a', limb: '#26262a', eye: '#ffffff' },
]

export const MARKETPLACE_PET_SPECIES: readonly PetSpecies[] = [
  // Pokémon / Monster-inspired Collectibles (7)
  { id: 'kibo', name: 'Kibo', skuId: 'pet-spirit-kibo', plan: 'free', bodyStyle: 'chibi', earStyle: 'leaf', tailStyle: 'leaf', chestCore: 'emerald', crestColor: '#9ef8c8', blurb: 'Mint botanical sprite unlocked in KALKI Marketplace.', fur: '#57d996', shade: '#38b676', belly: '#d7ffea', inner: '#20784e', limb: '#2b9460', eye: '#103b25', cheekColor: '#22c55e' },
  { id: 'pika', name: 'Voltchu', skuId: 'pet-volt-pika', plan: 'free', bodyStyle: 'chibi', earStyle: 'volt-ears', tailStyle: 'volt', chestCore: 'volt', crestColor: '#18181b', cheekColor: '#ef4444', auraColor: '#fde047', blurb: 'Electric pocket buddy with lightning tail and crimson spark cheeks.', fur: '#facc15', shade: '#eab308', belly: '#fef9c3', inner: '#b45309', limb: '#eab308', eye: '#18181b' },
  { id: 'ignis', name: 'Ignis Wyrm', skuId: 'pet-ember-ignis', plan: 'pro', bodyStyle: 'drake', earStyle: 'flame-horn', tailStyle: 'flame', chestCore: 'volt', crestColor: '#fb923c', auraColor: '#f97316', blurb: 'Blazing pocket fire-drake with magma horns and an ember tail.', fur: '#ea580c', shade: '#c2410c', belly: '#fde68a', inner: '#fef08a', limb: '#c2410c', eye: '#0f172a' },
  { id: 'squirt', name: 'Tide Shell', skuId: 'pet-aqua-tide', plan: 'free', bodyStyle: 'chibi', earStyle: 'shell-crest', tailStyle: 'fluffy', chestCore: 'none', crestColor: '#fbbf24', auraColor: '#38bdf8', blurb: 'Cool cerulean water sprite with swirl crest and chill aviator vibes.', fur: '#38bdf8', shade: '#0284c7', belly: '#fef3c7', inner: '#b45309', limb: '#0ea5e9', eye: '#0f172a', cheekColor: '#7dd3fc' },
  { id: 'gloom', name: 'Shadow Grin', skuId: 'pet-shadow-grin', plan: 'pro', bodyStyle: 'ghost', earStyle: 'ghost-spikes', tailStyle: 'ghost', chestCore: 'none', crestColor: '#a855f7', auraColor: '#c084fc', blurb: 'Mischievous ultraviolet shadow spirit with ruby eyes and ghostly spikes.', fur: '#4c1d95', shade: '#2e1065', belly: '#581c87', inner: '#f43f5e', limb: '#3b0764', eye: '#ff2e63' },
  { id: 'aura', name: 'Aura Jackal', skuId: 'pet-aura-lu', plan: 'ultra', bodyStyle: 'chibi', earStyle: 'aura-ears', tailStyle: 'aura', chestCore: 'emerald', crestColor: '#60a5fa', auraColor: '#3b82f6', blurb: 'Cobalt martial jackal pulsing with cyan wave aura and steel determination.', fur: '#2563eb', shade: '#1e3a8a', belly: '#e2e8f0', inner: '#0f172a', limb: '#1e293b', eye: '#ef4444' },
  { id: 'psy', name: 'Psi Nova', skuId: 'pet-psi-mew', plan: 'pro', bodyStyle: 'ghost', earStyle: 'psychic-ears', tailStyle: 'fluffy', chestCore: 'mystic', crestColor: '#f9a8d4', auraColor: '#f472b6', blurb: 'Cosmic rose psychic companion radiating playful zero-gravity sparkles.', fur: '#f9a8d4', shade: '#f472b6', belly: '#fdf2f8', inner: '#be185d', limb: '#f472b6', eye: '#38bdf8' },

  // Superhero & Comic HUD Collectibles (7)
  { id: 'stark', name: 'MK-85 Sentinel', skuId: 'pet-iron-mk85', plan: 'ultra', bodyStyle: 'robot', earStyle: 'iron-helm', tailStyle: 'none', chestCore: 'arc', crestColor: '#facc15', auraColor: '#38bdf8', blurb: 'Hot-rod crimson & gold armor bot powered by a glowing cyan arc core.', fur: '#b91c1c', shade: '#7f1d1d', belly: '#111827', inner: '#facc15', limb: '#991b1b', eye: '#67e8f9' },
  { id: 'spidey', name: 'Arachnid Pulse', skuId: 'pet-web-peter', plan: 'pro', bodyStyle: 'chibi', earStyle: 'spider-mask', tailStyle: 'cable', chestCore: 'spider', crestColor: '#111827', auraColor: '#ef4444', blurb: 'Scarlet & cobalt web-hero companion with expressive white angular lenses.', fur: '#dc2626', shade: '#991b1b', belly: '#1d4ed8', inner: '#111827', limb: '#1e3a8a', eye: '#ffffff' },
  { id: 'panther', name: 'Vibranium Claw', skuId: 'pet-wakanda-panther', plan: 'ultra', bodyStyle: 'chibi', earStyle: 'panther-ears', tailStyle: 'fluffy', chestCore: 'mystic', crestColor: '#c084fc', auraColor: '#a855f7', blurb: 'Stealth obsidian panther glowing with stored kinetic Vibranium violet lines.', fur: '#18181b', shade: '#09090b', belly: '#27272a', inner: '#a855f7', limb: '#18181b', eye: '#e9d5ff' },
  { id: 'mystic', name: 'Sanctum Mage', skuId: 'pet-mystic-sorcerer', plan: 'ultra', bodyStyle: 'ghost', earStyle: 'mystic-halo', tailStyle: 'aura', chestCore: 'mystic', crestColor: '#fbbf24', auraColor: '#f59e0b', blurb: 'Supreme cloak companion orbited by spinning emerald & amber eldritch seals.', fur: '#7f1d1d', shade: '#450a0a', belly: '#1e3a8a', inner: '#fbbf24', limb: '#991b1b', eye: '#4ade80' },
  { id: 'thor', name: 'Stormbreaker', skuId: 'pet-thunder-odinson', plan: 'ultra', bodyStyle: 'chibi', earStyle: 'viking-wings', tailStyle: 'volt', chestCore: 'volt', crestColor: '#e2e8f0', auraColor: '#38bdf8', blurb: 'Asgardian winged-helm thunder cub crackling with skyfire.', fur: '#475569', shade: '#1e293b', belly: '#b91c1c', inner: '#cbd5e1', limb: '#334155', eye: '#7dd3fc' },
  { id: 'hulk', name: 'Gamma Titan', skuId: 'pet-gamma-titan', plan: 'pro', bodyStyle: 'chibi', earStyle: 'oni-horns', tailStyle: 'none', chestCore: 'emerald', crestColor: '#86efac', auraColor: '#22c55e', blurb: 'Emerald powerhouse companion ready to smash bugs and heavy builds.', fur: '#22c55e', shade: '#15803d', belly: '#bbf7d0', inner: '#4c1d95', limb: '#16a34a', eye: '#14532d' },
  { id: 'merc', name: 'Katana Merc', skuId: 'pet-katana-merc', plan: 'pro', bodyStyle: 'chibi', earStyle: 'cat-hood', tailStyle: 'none', chestCore: 'none', crestColor: '#e11d48', auraColor: '#f43f5e', blurb: 'Fourth-wall-breaking crimson antihero buddy tailored for Savage mode.', fur: '#b91c1c', shade: '#7f1d1d', belly: '#18181b', inner: '#18181b', limb: '#27272a', eye: '#ffffff' },

  // Gaming, Cyber & Mythic Collectibles (8)
  { id: 'nova', name: 'Nova', skuId: 'pet-astronaut-nova', plan: 'ultra', bodyStyle: 'robot', earStyle: 'visor', tailStyle: 'none', chestCore: 'led', crestColor: '#62f3ff', blurb: 'Orbital EVA suit bot from KALKI Marketplace.', fur: '#eef4ff', shade: '#c9d6ec', belly: '#192642', inner: '#62f3ff', limb: '#9cb0d1', eye: '#ffbe3d' },
  { id: 'kuro', name: 'Kuro', skuId: 'pet-samurai-kuro', plan: 'ultra', bodyStyle: 'chibi', earStyle: 'shiba', tailStyle: 'fluffy', chestCore: 'matrix', crestColor: '#f59e0b', blurb: 'Night-runner cyber shiba from KALKI Marketplace.', fur: '#2f2c48', shade: '#1e1b30', belly: '#f3e9dc', inner: '#ff4d6d', limb: '#221f36', eye: '#ff4d6d' },
  { id: 'draco', name: 'Draco', skuId: 'pet-dragon-draco', plan: 'ultra', bodyStyle: 'drake', earStyle: 'dragon', tailStyle: 'drake', chestCore: 'triforce', crestColor: '#f59e0b', blurb: 'Jade-gold pocket dragon from KALKI Marketplace.', fur: '#2ca87a', shade: '#1d7a57', belly: '#ffe3a3', inner: '#f59e0b', limb: '#186346', eye: '#ffe066' },
  { id: 'knight', name: 'Hollow Vessel', skuId: 'pet-hollow-vessel', plan: 'pro', bodyStyle: 'chibi', earStyle: 'knight-horns', tailStyle: 'ghost', chestCore: 'none', crestColor: '#f8fafc', auraColor: '#94a3b8', blurb: 'Pale horned cavern knight wrapped in an abyssal void cloak.', fur: '#f8fafc', shade: '#cbd5e1', belly: '#1e293b', inner: '#0f172a', limb: '#090d16', eye: '#020617' },
  { id: 'vox', name: 'Voxel Bot', skuId: 'pet-voxel-creeper', plan: 'free', bodyStyle: 'robot', earStyle: 'voxel-cube', tailStyle: 'none', chestCore: 'matrix', crestColor: '#4ade80', blurb: 'Crisp isometric block sprite forged out of glowing neon emeralds.', fur: '#16a34a', shade: '#15803d', belly: '#052e16', inner: '#86efac', limb: '#166534', eye: '#bbf7d0' },
  { id: 'eva', name: 'Unit-01 Mecha', skuId: 'pet-mecha-unit01', plan: 'ultra', bodyStyle: 'robot', earStyle: 'oni-horns', tailStyle: 'cable', chestCore: 'arc', crestColor: '#a3e635', auraColor: '#a855f7', blurb: 'Violet bio-mecha unit with neon acid-green trim and AT-field glow.', fur: '#5b21b6', shade: '#3b0764', belly: '#111827', inner: '#a3e635', limb: '#4c1d95', eye: '#bef264' },
  { id: 'valor', name: 'Radiant Kitsune', skuId: 'pet-valor-agent', plan: 'pro', bodyStyle: 'chibi', earStyle: 'kitsune-ears', tailStyle: 'aura', chestCore: 'led', crestColor: '#fb7185', auraColor: '#f43f5e', blurb: 'Esports tactical kitsune with neon crimson HUD mask.', fur: '#1e293b', shade: '#0f172a', belly: '#f1f5f9', inner: '#f43f5e', limb: '#334155', eye: '#fb7185' },
  { id: 'slime', name: 'Crown Slime', skuId: 'pet-king-slime', plan: 'free', bodyStyle: 'chibi', earStyle: 'crown-crest', tailStyle: 'none', chestCore: 'none', crestColor: '#facc15', auraColor: '#38bdf8', blurb: 'Bouncy RPG azure slime wearing a shiny little golden boss crown.', fur: '#0ea5e9', shade: '#0369a1', belly: '#bae6fd', inner: '#facc15', limb: '#0284c7', eye: '#0f172a', cheekColor: '#7dd3fc' },
  { id: 'manta', name: 'Mira', skuId: 'pet-studio-manta', plan: 'free', bodyStyle:'chibi', blurb:'A manta glider with ribbon fins', fur:'#66d9ed', shade:'#28314d', belly:'#fff7df', inner:'#ab92ff', limb:'#66d9ed', eye:'#211833' },
  { id: 'shroom', name: 'Morel', skuId: 'pet-studio-shroom', plan: 'free', bodyStyle:'chibi', blurb:'A woodland courier under a spotted cap', fur:'#ff987d', shade:'#28314d', belly:'#fff7df', inner:'#fbe99a', limb:'#ff987d', eye:'#211833' },
  { id: 'comet', name: 'Pip', skuId: 'pet-studio-comet', plan: 'free', bodyStyle:'chibi', blurb:'A little comet with a long star trail', fur:'#edbfff', shade:'#28314d', belly:'#fff7df', inner:'#ffd363', limb:'#edbfff', eye:'#211833' },
  { id: 'origami', name: 'Ori', skuId: 'pet-studio-origami', plan: 'free', bodyStyle:'chibi', blurb:'A paper crane in a folded jacket', fur:'#f8e8d6', shade:'#28314d', belly:'#fff7df', inner:'#db585a', limb:'#f8e8d6', eye:'#211833' },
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
  pika: 'sunny', ignis: 'crimson', squirt: 'sky', gloom: 'neon-violet', aura: 'midnight', psy: 'blush',
  stark: 'founder-gold', spidey: 'crimson', panther: 'neon-violet', mystic: 'crimson', thor: 'sky',
  hulk: 'forest', merc: 'crimson', knight: 'midnight', vox: 'forest', eva: 'neon-violet', valor: 'phantom-rose', slime: 'sky',
}

/** The outfit a pet starts with: a hoodie that suits the animal, goggles, a watch and sneakers. */
export function defaultOutfit(species: unknown): PetOutfit {
  return { hoodie: DEFAULT_HOODIE[speciesOf(species).id] ?? 'midnight', goggles: !speciesOf(species).skuId, watch: !speciesOf(species).skuId || ['pika','spidey','eva','squirt'].includes(speciesOf(species).id), kicks: true }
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
  return Math.min(30, base + ownedBonus)
}

const cleanName = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 24) : '')

/** Well-formed pets only: unique ids, a name, a known animal. */
export function cleanPets(value: unknown, maxCount = 30): PetProfile[] {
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
    pets = (wanted.length ? wanted : [DEFAULT_PET]).concat(away).slice(0, 30)
  }
  const shown = pets.slice(0, limit)
  const want = typeof patchActive === 'string' ? patchActive : currentActive
  const activePet = shown.some((p) => p.id === want) ? want : shown[0].id
  return { pets, activePet }
}
