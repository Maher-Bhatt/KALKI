import { finish } from './finish.ts'
/**
 * Appearance options & 15 curated themes shared by main process (validation + gating)
 * and renderer (live CSS variables + light/dark surface tokens).
 *
 *  - Mode: dark, light or system (follow Windows).
 *  - Curated Themes (15 built-ins: 5 Free, 5 Pro, 5 Ultra) covering dark workstations,
 *    translucent glass, cyber neons, editorial warm light, and daylight studios.
 *  - Synced / Imported .kalkitheme.json packs installed from getkalki.xyz/themes.
 */
import { hasPlan, normalizePlan, type Plan } from './entitlement.ts'

export type ThemeMode = 'dark' | 'light' | 'system'
export type ThemePolarity = 'dark' | 'light'

export const THEME_MODES: readonly ThemeMode[] = ['dark', 'light', 'system']

export type CanonicalThemeId =
  | 'obsidian-core'
  | 'alabaster-daylight'
  | 'nordic-slate'
  | 'warm-parchment'
  | 'mocha-studio'
  | 'vampire-neon'
  | 'abyssal-cyan'
  | 'solarized-amber'
  | 'glacier-glass'
  | 'ember-forge'
  | 'linear-indigo-glass'
  | 'black-opal-horizon'
  | 'alpenglow-dusk'
  | 'rosewater-editorial'
  | 'phosphor-matrix'

export type LegacyPaletteId =
  | ''
  | 'graphite'
  | 'rose'
  | 'midnight'
  | 'forest'
  | 'nordic'
  | 'espresso'
  | 'plum'
  | 'oled'
  | 'aurora'
  | 'tokyo'
  | 'abyss'
  | 'crimson'

export type PaletteId = CanonicalThemeId | LegacyPaletteId

export interface ThemeTokens {
  void: string
  inset: string
  base: string
  raised: string
  overlay: string
  float: string
  panel: string
  panel2: string
  line: string
  ls: string
  lst: string
  text: string
  t2: string
  mut: string
  faint: string
  fil: string
  onFil: string
  accent2: string
  ok: string
  warn: string
  dng: string
  glassBg?: string
}

export interface ThemeDefinition {
  id: CanonicalThemeId
  name: string
  plan: Plan
  swatch: [string, string, string]
  polarity: ThemePolarity
  blurb: string
  tokens: ThemeTokens
}

export type LivePresetId =
  | 'campfire'
  | 'pookie'
  | 'synthwave'
  | 'rain'
  | 'golden'
  | 'aurora'
  | 'space'
  | 'sakura'
  | 'ocean'
  | 'matrix'
  | 'volcano'
  | 'blizzard'
  | 'cyber-hud'
  | 'tactical-reticle'
  | 'arc-reactor'
  | 'spider-web'
  | 'mystic-mandala'
  | 'lightning-storm'
  | 'ember-dragon'
  | 'ghost-phantom'
  | 'aura-pulse'
  | 'voxel-world'
  | 'plasma-wave'
  | 'star-warp'

export const LIVE_PRESETS: readonly LivePresetId[] = [
  'campfire', 'pookie', 'synthwave', 'rain', 'golden', 'aurora',
  'space', 'sakura', 'ocean', 'matrix', 'volcano', 'blizzard',
  'cyber-hud', 'tactical-reticle', 'arc-reactor', 'spider-web',
  'mystic-mandala', 'lightning-storm', 'ember-dragon', 'ghost-phantom',
  'aura-pulse', 'voxel-world', 'plasma-wave', 'star-warp',
]

export interface LiveThemeSpec {
  edition?: string
  preset: LivePresetId
  bgTop: string
  bgBottom: string
  glowA: string
  glowB: string
  particleColor: string
  gridColor?: string
  speed?: number
  scanlines?: boolean
  wallpaperUrl?: string
}

export interface CustomThemeManifest {
  schemaVersion: number
  appMinVersion: string
  id: string
  name: string
  tier: Plan
  polarity: ThemePolarity
  blurb?: string
  author?: string
  tokens: ThemeTokens
  live?: LiveThemeSpec
  signature?: string
  marketplaceId?: string
}

const foundations: readonly ThemeDefinition[] = [
  {
    id: 'obsidian-core', name: 'Obsidian Core', plan: 'free', swatch: ['#0b0c0e', '#16191f', '#f0a24f'],
    polarity: 'dark',
    blurb: 'Linear-inspired obsidian surfaces, hairline borders and warm amber focus.',
    tokens: {
      void: '#0b0c0e', inset: '#08090b', base: '#0b0c0e', raised: '#16191f',
      overlay: '#1d2129', float: '#252a35', panel: '#111317', panel2: '#15181e',
      line: 'rgba(255, 255, 255, 0.10)', ls: 'rgba(255, 255, 255, 0.06)', lst: 'rgba(255, 255, 255, 0.18)',
      text: '#f7f8f8', t2: '#d5d8de', mut: '#8a8f98', faint: '#626771',
      fil: '#f0a24f', onFil: '#1a1008', accent2: '#5e6ad2',
      ok: '#4ef8a7', warn: '#ffcc47', dng: '#f84e4e', glassBg: 'rgba(11, 12, 14, 0.88)',
    },
  },
  {
    id: 'alabaster-daylight', name: 'Alabaster Daylight', plan: 'free', swatch: ['#fafafa', '#ffffff', '#b8651a'],
    polarity: 'light',
    blurb: 'Crisp porcelain daylight surfaces with warm copper accent and calm hierarchy.',
    tokens: {
      void: '#f4f4f5', inset: '#ececef', base: '#fafafa', raised: '#ffffff',
      overlay: '#f4f4f6', float: '#e8e8ec', panel: '#ffffff', panel2: '#f7f7f9',
      line: 'rgba(15, 23, 42, 0.09)', ls: 'rgba(15, 23, 42, 0.055)', lst: 'rgba(15, 23, 42, 0.18)',
      text: '#0f1115', t2: '#343841', mut: '#646b77', faint: '#969da8',
      fil: '#b8651a', onFil: '#ffffff', accent2: '#3478f6',
      ok: '#16a34a', warn: '#d97706', dng: '#dc2626', glassBg: 'rgba(250, 250, 250, 0.92)',
    },
  },
  {
    id: 'nordic-slate', name: 'Nordic Slate', plan: 'free', swatch: ['#1e222e', '#2a3040', '#88c0d0'],
    polarity: 'dark',
    blurb: 'Cool Scandinavian slate layers with arctic frost cyan highlights.',
    tokens: {
      void: '#1c202b', inset: '#171a24', base: '#1e222e', raised: '#2a3040',
      overlay: '#323a4d', float: '#3b455b', panel: '#232836', panel2: '#272d3c',
      line: 'rgba(216, 222, 233, 0.12)', ls: 'rgba(216, 222, 233, 0.07)', lst: 'rgba(216, 222, 233, 0.22)',
      text: '#eceff4', t2: '#d8dee9', mut: '#949cbb', faint: '#6d7591',
      fil: '#88c0d0', onFil: '#0b1820', accent2: '#81a1c1',
      ok: '#a3be8c', warn: '#ebcb8b', dng: '#bf616a', glassBg: 'rgba(28, 32, 43, 0.88)',
    },
  },
  {
    id: 'warm-parchment', name: 'Warm Parchment', plan: 'free', swatch: ['#f5ecd4', '#fffbeb', '#a34d14'],
    polarity: 'light',
    blurb: 'Editorial warm paper canvas tuned for low-glare reading and writing.',
    tokens: {
      void: '#efe5cc', inset: '#e7dac0', base: '#fdf6e3', raised: '#fffbeb',
      overlay: '#f4ebd4', float: '#eae0c6', panel: '#fffdf4', panel2: '#f7efdb',
      line: 'rgba(31, 31, 31, 0.11)', ls: 'rgba(31, 31, 31, 0.065)', lst: 'rgba(31, 31, 31, 0.21)',
      text: '#1f1f1f', t2: '#433d30', mut: '#6c664b', faint: '#978f73',
      fil: '#a34d14', onFil: '#ffffff', accent2: '#268bd2',
      ok: '#14710a', warn: '#b58900', dng: '#cb3a2a', glassBg: 'rgba(253, 246, 227, 0.94)',
    },
  },
  {
    id: 'mocha-studio', name: 'Mocha Studio', plan: 'free', swatch: ['#11111b', '#1e1e2e', '#cba6f7'],
    polarity: 'dark',
    blurb: 'Catppuccin-inspired midnight cocoa depth paired with soft mauve & peach.',
    tokens: {
      void: '#11111b', inset: '#0d0d15', base: '#11111b', raised: '#242538',
      overlay: '#313244', float: '#3d3f54', panel: '#181825', panel2: '#1e1e2e',
      line: 'rgba(205, 214, 244, 0.11)', ls: 'rgba(205, 214, 244, 0.06)', lst: 'rgba(205, 214, 244, 0.20)',
      text: '#cdd6f4', t2: '#bac2de', mut: '#9399b2', faint: '#6c7086',
      fil: '#cba6f7', onFil: '#150f22', accent2: '#fab387',
      ok: '#a6e3a1', warn: '#f9e2af', dng: '#f38ba8', glassBg: 'rgba(17, 17, 27, 0.90)',
    },
  },

  {
    id: 'vampire-neon', name: 'Vampire Neon', plan: 'free', swatch: ['#1e2029', '#282a36', '#bd93f9'],
    polarity: 'dark',
    blurb: 'Classic Dracula nocturnal contrast with electric violet and neon pink.',
    tokens: {
      void: '#181a22', inset: '#13151c', base: '#1e2029', raised: '#282a36',
      overlay: '#343746', float: '#44475a', panel: '#21232e', panel2: '#252734',
      line: 'rgba(189, 147, 249, 0.18)', ls: 'rgba(189, 147, 249, 0.09)', lst: 'rgba(255, 121, 198, 0.28)',
      text: '#f8f8f2', t2: '#dcdce6', mut: '#8d9bc8', faint: '#6272a4',
      fil: '#bd93f9', onFil: '#160d24', accent2: '#ff79c6',
      ok: '#50fa7b', warn: '#f1fa8c', dng: '#ff5555', glassBg: 'rgba(24, 26, 34, 0.90)',
    },
  },
  {
    id: 'abyssal-cyan', name: 'Abyssal Cyan', plan: 'free', swatch: ['#040b24', '#0b1d4d', '#00e2ff'],
    polarity: 'dark',
    blurb: 'Deep oceanic glass canvas illuminated by bioluminescent cyan rays.',
    tokens: {
      void: '#03081c', inset: '#020614', base: '#040b24', raised: '#0b1d4d',
      overlay: '#112863', float: '#18357d', panel: '#07143a', panel2: '#091944',
      line: 'rgba(0, 226, 255, 0.20)', ls: 'rgba(0, 226, 255, 0.08)', lst: 'rgba(0, 226, 255, 0.34)',
      text: '#ffffff', t2: '#cfeaff', mut: '#8eb8e0', faint: '#567ea8',
      fil: '#00e2ff', onFil: '#021520', accent2: '#6ab7fb',
      ok: '#63ba89', warn: '#feff7f', dng: '#f84141', glassBg: 'rgba(4, 11, 36, 0.88)',
    },
  },
  {
    id: 'solarized-amber', name: 'Solarized Amber', plan: 'free', swatch: ['#fdf6e3', '#eee8d5', '#b58900'],
    polarity: 'light',
    blurb: 'CIELAB-calibrated Solarized light canvas with golden ochre and teal balance.',
    tokens: {
      void: '#ebe4cf', inset: '#e2dac3', base: '#fdf6e3', raised: '#f6efd9',
      overlay: '#eee8d5', float: '#e3dcc5', panel: '#fbf4e1', panel2: '#f2ead4',
      line: 'rgba(88, 110, 117, 0.16)', ls: 'rgba(88, 110, 117, 0.09)', lst: 'rgba(181, 137, 0, 0.30)',
      text: '#073642', t2: '#3c565e', mut: '#586e75', faint: '#839496',
      fil: '#b58900', onFil: '#ffffff', accent2: '#2aa198',
      ok: '#859900', warn: '#cb4b16', dng: '#dc322f', glassBg: 'rgba(253, 246, 227, 0.94)',
    },
  },
  {
    id: 'glacier-glass', name: 'Glacier Glass', plan: 'free', swatch: ['#e5e9f0', '#f7f9fc', '#3478f6'],
    polarity: 'light',
    blurb: 'Frosted Scandinavian daylight glass with glacial steel borders and cobalt ink.',
    tokens: {
      void: '#dfe5ee', inset: '#d5dce7', base: '#e5e9f0', raised: '#f7f9fc',
      overlay: '#eceff4', float: '#ffffff', panel: '#f3f6fa', panel2: '#e9eef5',
      line: 'rgba(78, 85, 104, 0.14)', ls: 'rgba(78, 85, 104, 0.08)', lst: 'rgba(52, 120, 246, 0.28)',
      text: '#222732', t2: '#3b4252', mut: '#5b6376', faint: '#8790a3',
      fil: '#3478f6', onFil: '#ffffff', accent2: '#6680a9',
      ok: '#1f8f54', warn: '#c7771a', dng: '#bf616a', glassBg: 'rgba(236, 239, 244, 0.90)',
    },
  },
  {
    id: 'ember-forge', name: 'Ember Forge', plan: 'free', swatch: ['#180b08', '#311711', '#ff6b17'],
    polarity: 'dark',
    blurb: 'Volcanic charcoal and glowing magma orange built for high-energy sessions.',
    tokens: {
      void: '#140906', inset: '#0e0604', base: '#180b08', raised: '#311711',
      overlay: '#3d1c14', float: '#4c2319', panel: '#24110c', panel2: '#2a140f',
      line: 'rgba(255, 140, 90, 0.18)', ls: 'rgba(255, 140, 90, 0.08)', lst: 'rgba(255, 107, 23, 0.32)',
      text: '#fff4ef', t2: '#f0d8ce', mut: '#be988a', faint: '#8e685b',
      fil: '#ff6b17', onFil: '#1a0a03', accent2: '#f88d4e',
      ok: '#4ef8a7', warn: '#ffcc47', dng: '#f84e4e', glassBg: 'rgba(24, 11, 8, 0.90)',
    },
  },

  {
    id: 'linear-indigo-glass', name: 'Linear Indigo Glass', plan: 'free', swatch: ['#060714', '#0f1228', '#767af2'],
    polarity: 'dark',
    blurb: 'Ultra-crisp obsidian indigo glass with precision hairlines and iris glow.',
    tokens: {
      void: '#050611', inset: '#03040b', base: '#060714', raised: '#11142c',
      overlay: '#181d3d', float: '#21274f', panel: '#0b0e20', panel2: '#0f1228',
      line: 'rgba(242, 242, 242, 0.12)', ls: 'rgba(242, 242, 242, 0.06)', lst: 'rgba(118, 122, 242, 0.36)',
      text: '#f5f6ff', t2: '#d5d8f0', mut: '#8d92b8', faint: '#62678f',
      fil: '#767af2', onFil: '#ffffff', accent2: '#a78bfa',
      ok: '#4ef8a7', warn: '#ffcc47', dng: '#f84e4e', glassBg: 'rgba(8, 10, 29, 0.86)',
    },
  },
  {
    id: 'black-opal-horizon', name: 'Black Opal Horizon', plan: 'free', swatch: ['#000010', '#071642', '#ae0dff'],
    polarity: 'dark',
    blurb: 'Pure midnight OLED obsidian with ultraviolet and aqua prism edges.',
    tokens: {
      void: '#00000d', inset: '#000007', base: '#000015', raised: '#081845',
      overlay: '#0d225c', float: '#142d73', panel: '#040b29', panel2: '#071238',
      line: 'rgba(255, 255, 255, 0.15)', ls: 'rgba(255, 255, 255, 0.07)', lst: 'rgba(0, 250, 255, 0.35)',
      text: '#ffffff', t2: '#dde6ff', mut: '#90a4d6', faint: '#5c72ad',
      fil: '#ae0dff', onFil: '#ffffff', accent2: '#00faff',
      ok: '#23f893', warn: '#feff7f', dng: '#ff3b5c', glassBg: 'rgba(0, 0, 21, 0.90)',
    },
  },
  {
    id: 'alpenglow-dusk', name: 'Alpenglow Dusk', plan: 'free', swatch: ['#0c1628', '#261c2c', '#ff7c43'],
    polarity: 'dark',
    blurb: 'Twilight navy-to-plum atmosphere lit by warm coral horizon peaks.',
    tokens: {
      void: '#0a1221', inset: '#070d18', base: '#0c1628', raised: '#241b2b',
      overlay: '#312136', float: '#3f2842', panel: '#141d31', panel2: '#1d1c2e',
      line: 'rgba(238, 238, 238, 0.13)', ls: 'rgba(238, 238, 238, 0.07)', lst: 'rgba(255, 124, 67, 0.34)',
      text: '#f5f2f7', t2: '#dcd6e2', mut: '#a89eb4', faint: '#766b85',
      fil: '#ff7c43', onFil: '#1b0b04', accent2: '#9d75ff',
      ok: '#23f893', warn: '#ffc839', dng: '#ff4757', glassBg: 'rgba(12, 22, 40, 0.88)',
    },
  },
  {
    id: 'rosewater-editorial', name: 'Rosewater Editorial', plan: 'free', swatch: ['#f7f3f0', '#fcf9f7', '#8839ef'],
    polarity: 'light',
    blurb: 'Warm silk daylight surfaces with delicate rosewater tints and iris ink.',
    tokens: {
      void: '#ece4df', inset: '#e4dad4', base: '#f7f3f0', raised: '#fcf9f7',
      overlay: '#f1e9e5', float: '#ffffff', panel: '#ffffff', panel2: '#f5efec',
      line: 'rgba(59, 52, 56, 0.11)', ls: 'rgba(59, 52, 56, 0.06)', lst: 'rgba(136, 57, 239, 0.28)',
      text: '#3b3438', t2: '#544a50', mut: '#7a6e72', faint: '#a6989d',
      fil: '#8839ef', onFil: '#ffffff', accent2: '#be185d',
      ok: '#2d8a4e', warn: '#c97a16', dng: '#d20f39', glassBg: 'rgba(247, 243, 240, 0.94)',
    },
  },
  {
    id: 'phosphor-matrix', name: 'Phosphor Matrix', plan: 'free', swatch: ['#040b08', '#0e2018', '#23f893'],
    polarity: 'dark',
    blurb: 'Precision emerald carbon terminal aesthetic with crisp phosphor mint.',
    tokens: {
      void: '#030906', inset: '#020604', base: '#050c09', raised: '#0e2018',
      overlay: '#142c21', float: '#1b382b', panel: '#091510', panel2: '#0c1b15',
      line: 'rgba(35, 248, 147, 0.18)', ls: 'rgba(35, 248, 147, 0.08)', lst: 'rgba(35, 248, 147, 0.34)',
      text: '#e6fff3', t2: '#c0ebd7', mut: '#7fa895', faint: '#527a68',
      fil: '#23f893', onFil: '#02170d', accent2: '#00e2ff',
      ok: '#50fa7b', warn: '#f1fa8c', dng: '#ff5555', glassBg: 'rgba(5, 12, 9, 0.90)',
    },
  },
] as const

export const THEMES: readonly ThemeDefinition[] = foundations.map(t=>{
  const tokens=finish(t.id,t.tokens,t.polarity)
  return {...t,tokens,swatch:[tokens.base,tokens.raised,tokens.fil]}
})
export const PALETTES = THEMES

// Bundled looks use the same renderer as an installed live pack. Their IDs are reserved
// so a file on disk cannot silently replace the artwork or the palette.
const horizons = [
  ['afterglow', 'Last Light', 'alpenglow-dusk', 'golden', '#ffae69', '#ed8094', 'Ripples and swallows on a mountain lake'],
  ['arcade', 'Night market', 'linear-indigo-glass', 'synthwave', '#ffa25c', '#b993ff', 'Lanterns over the city at dusk'],
  ['summit', 'Polar lodge', 'abyssal-cyan', 'aurora', '#70e6cb', '#83bfff', 'A warm cabin in the first snowfall'],
  ['launch', 'Lunar harbour', 'nordic-slate', 'space', '#ffb67c', '#9accff', 'A launch over a moonlit bay'],
] as const

export const PIXEL_THEMES: readonly CustomThemeManifest[] = horizons.map(([key,name,palette,preset,fil,accent2,blurb]) => {
  const base = THEMES.find(t => t.id === palette)!.tokens
  const id = 'kalki-horizon-' + key
  return {
    id, name, blurb, tier:'free', polarity:'dark', schemaVersion:1, appMinVersion:'2.4.5',
    tokens: {...base, fil, onFil:'#120f1c', accent2 },
    live:{ edition:id, preset, bgTop:base.panel, bgBottom:base.base, glowA:fil, glowB:accent2, particleColor:'#fff1ca' },
  }
})
export const LAST_LIGHT_ID = 'kalki-horizon-afterglow'
export const DEFAULT_APPEARANCE = { theme: 'light', customThemeId: '', palette: 'glacier-glass', scene: '', accent: '' } as const
export type SetupLook = ThemeMode | 'last-light' | 'glacier-glass'

export function setupAppearance(look: SetupLook) {
  if (look === 'glacier-glass') return DEFAULT_APPEARANCE
  return {
    theme: look === 'last-light' ? 'dark' as const : look,
    palette: '' as const, customThemeId: look === 'last-light' ? LAST_LIGHT_ID : '',
    scene: '' as const, accent: '',
  }
}

export const bundledLook = (id: unknown) => PIXEL_THEMES.find(t => t.id === id)


export const LEGACY_PALETTE_ALIAS: Record<string, CanonicalThemeId> = {
  '': 'obsidian-core',
  graphite: 'nordic-slate',
  rose: 'alpenglow-dusk',
  midnight: 'linear-indigo-glass',
  forest: 'phosphor-matrix',
  nordic: 'nordic-slate',
  espresso: 'obsidian-core',
  plum: 'alpenglow-dusk',
  oled: 'black-opal-horizon',
  aurora: 'vampire-neon',
  tokyo: 'linear-indigo-glass',
  abyss: 'abyssal-cyan',
  crimson: 'ember-forge',
}

export function normalizeThemeId(v: unknown): CanonicalThemeId | '' {
  if (typeof v !== 'string') return ''
  const raw = v.trim()
  if (raw === '') return 'obsidian-core'
  if (raw in LEGACY_PALETTE_ALIAS) return LEGACY_PALETTE_ALIAS[raw]
  const direct = THEMES.find((t) => t.id === raw)
  return direct ? direct.id : ''
}

export function isThemeMode(v: unknown): v is ThemeMode {
  return v === 'dark' || v === 'light' || v === 'system'
}

export function isPalette(v: unknown): v is PaletteId {
  if (typeof v !== 'string') return false
  return v === '' || v in LEGACY_PALETTE_ALIAS || THEMES.some((t) => t.id === v)
}

/** True when `plan` includes this palette/theme. Unknown palettes are never allowed. */
export function paletteAllowed(id: unknown, plan: unknown): boolean {
  const canonical = normalizeThemeId(id)
  if (!canonical) return false
  const p = THEMES.find((x) => x.id === canonical)
  return !!p && hasPlan(plan, p.plan)
}

/** Canonical theme ID allowed for `plan` (upgrades legacy aliases safely, falls back cleanly on downgrade). */
export function effectivePalette(id: unknown, plan: unknown): CanonicalThemeId {
  const canonical = normalizeThemeId(id)
  if (!canonical) return 'obsidian-core'
  return paletteAllowed(canonical, plan) ? canonical : 'obsidian-core'
}

/** Resolve full built-in ThemeDefinition, honoring System/Light mode fallback if Obsidian Core is unpinned. */
export function resolveBuiltinTheme(
  id: unknown,
  plan: unknown,
  modePref: unknown,
  systemDark: boolean,
): ThemeDefinition {
  const allowedId = effectivePalette(id, plan)
  const rawProvided = typeof id === 'string' && id.trim() !== ''
  const mode = resolveMode(modePref, systemDark)
  if (!rawProvided && mode === 'light') {
    return THEMES.find((t) => t.id === 'alabaster-daylight') ?? THEMES[0]
  }
  const found = THEMES.find((t) => t.id === allowedId) ?? THEMES[0]
  if (modePref === 'light' && !rawProvided) {
    return THEMES.find((t) => t.id === 'alabaster-daylight') ?? found
  }
  return found
}

/** dark or light, after following Windows for 'system'. */
export function resolveMode(mode: unknown, systemDark: boolean): 'dark' | 'light' {
  if (mode === 'light') return 'light'
  if (mode === 'system') return systemDark ? 'dark' : 'light'
  return 'dark'
}

const SAFE_COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/i
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,12000000}$/i
const REQUIRED_TOKEN_KEYS: Array<keyof ThemeTokens> = [
  'void', 'inset', 'base', 'raised', 'overlay', 'float', 'panel', 'panel2',
  'line', 'ls', 'lst', 'text', 't2', 'mut', 'faint', 'fil', 'onFil', 'accent2',
  'ok', 'warn', 'dng',
]

function validateLiveSpec(raw: unknown, fallbackTokens: ThemeTokens): LiveThemeSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const presetRaw = typeof r.preset === 'string' ? r.preset.trim().toLowerCase() : ''
  const preset: LivePresetId = LIVE_PRESETS.includes(presetRaw as LivePresetId)
    ? (presetRaw as LivePresetId)
    : 'cyber-hud'
  const pick = (v: unknown, fallback: string) =>
    typeof v === 'string' && SAFE_COLOR_RE.test(v.trim()) ? v.trim() : fallback
  const speedRaw = typeof r.speed === 'number' && Number.isFinite(r.speed) ? r.speed : 1
  const wallpaperRaw = typeof r.wallpaperUrl === 'string' ? r.wallpaperUrl.trim() : ''
  const safeWallpaper =
    wallpaperRaw && SAFE_DATA_IMAGE_RE.test(wallpaperRaw)
      ? wallpaperRaw
      : undefined
  return {
    preset,
    ...(typeof r.edition==='string' && /^[a-z0-9-]{2,41}$/.test(r.edition) ? {edition:r.edition} : {}),
    bgTop: pick(r.bgTop, fallbackTokens.void),
    bgBottom: pick(r.bgBottom, fallbackTokens.base),
    glowA: pick(r.glowA, fallbackTokens.fil),
    glowB: pick(r.glowB, fallbackTokens.accent2),
    particleColor: pick(r.particleColor, fallbackTokens.fil),
    ...(typeof r.gridColor === 'string' && SAFE_COLOR_RE.test(r.gridColor.trim())
      ? { gridColor: r.gridColor.trim() }
      : {}),
    speed: Math.min(2, Math.max(0.4, speedRaw)),
    scanlines: r.scanlines === true,
    ...(safeWallpaper ? { wallpaperUrl: safeWallpaper } : {}),
  }
}

export function validateThemeManifest(raw: unknown): CustomThemeManifest | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id.trim().toLowerCase() : ''
  const name = typeof r.name === 'string' ? r.name.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 48) : ''
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id) || !name) return null
  const polarity: ThemePolarity = r.polarity === 'light' ? 'light' : 'dark'
  const tier: Plan = normalizePlan(r.tier ?? 'free')
  const rawTokens = r.tokens as Record<string, unknown> | undefined
  if (!rawTokens || typeof rawTokens !== 'object') return null
  const cleanTokens: Partial<ThemeTokens> = {}
  for (const key of REQUIRED_TOKEN_KEYS) {
    const val = typeof rawTokens[key] === 'string' ? rawTokens[key].trim() : ''
    if (!SAFE_COLOR_RE.test(val)) return null
    cleanTokens[key] = val
  }
  if (typeof rawTokens.glassBg === 'string' && SAFE_COLOR_RE.test(rawTokens.glassBg.trim())) {
    cleanTokens.glassBg = rawTokens.glassBg.trim()
  }
  const finalized = cleanTokens as ThemeTokens
  const live = validateLiveSpec(r.live, finalized)
  return {
    schemaVersion: typeof r.schemaVersion === 'number' ? Math.max(1, Math.floor(r.schemaVersion)) : 1,
    appMinVersion: typeof r.appMinVersion === 'string' ? r.appMinVersion.slice(0, 16) : '2.4.2',
    id,
    name,
    tier,
    polarity,
    blurb: typeof r.blurb === 'string' ? r.blurb.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 140) : undefined,
    author: typeof r.author === 'string' ? r.author.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 64) : undefined,
    tokens: finalized,
    ...(live ? { live } : {}),
    signature: typeof r.signature === 'string' ? r.signature.slice(0, 128) : undefined,
    ...(typeof r.marketplaceId === 'string' && r.marketplaceId.trim()
      ? { marketplaceId: r.marketplaceId.trim().toLowerCase().slice(0, 64) }
      : {}),
  }
}

/**
 * Scenes: an illustrated, animated backdrop behind the whole main window, with the panels
 * turned to frosted glass so the art shows through, and the scene's own accent colour.
 */
export type SceneId =
  | ''
  | 'campfire'
  | 'pookie'
  | 'synthwave'
  | 'rain'
  | 'golden'
  | 'aurora'
  | 'space'
  | 'sakura'
  | 'ocean'
  | 'matrix'
  | 'volcano'
  | 'blizzard'

export interface SceneInfo {
  id: SceneId
  name: string
  plan: Plan
  blurb: string
  /** Accent colour the scene brings (buttons, highlights). */
  accent: string
}

export const SCENES: readonly SceneInfo[] = [
  { id: '', name: 'None', plan: 'free', blurb: 'Plain surfaces.', accent: '' },
  { id: 'campfire', name: 'Campfire Night', plan: 'free', blurb: 'Pixel-art night, a full moon and a crackling fire.', accent: '#f59e42' },
  { id: 'pookie', name: 'Pookie Pink', plan: 'pro', blurb: 'Candy-pink sky, drifting clouds, floating hearts and sparkles.', accent: '#ff6fb5' },
  { id: 'synthwave', name: 'Neon Drive', plan: 'pro', blurb: 'A striped sun setting over an endless neon grid.', accent: '#ff4fd8' },
  { id: 'rain', name: 'Midnight Rain', plan: 'pro', blurb: 'Soft diagonal rainfall and glowing city reflections.', accent: '#38bdf8' },
  { id: 'golden', name: 'Amber Horizon', plan: 'pro', blurb: 'Warm sunset haze over misty hills and drifting fireflies.', accent: '#fbbf24' },
  { id: 'aurora', name: 'Northern Lights', plan: 'ultra', blurb: 'Aurora ribbons drifting over snowy peaks.', accent: '#5eead4' },
  { id: 'space', name: 'Deep Space', plan: 'ultra', blurb: 'Nebula clouds, a ringed planet and shooting stars.', accent: '#a78bfa' },
  { id: 'sakura', name: 'Sakura Dusk', plan: 'ultra', blurb: 'Pink dusk, a quiet mountain and falling petals.', accent: '#ff8fab' },
  { id: 'ocean', name: 'Bioluminescent Sea', plan: 'ultra', blurb: 'Deep abyssal currents lit by drifting sea-glow.', accent: '#2dd4bf' },
  { id: 'matrix', name: 'Cyber Matrix', plan: 'ultra', blurb: 'Cascading emerald code streams over obsidian circuitry.', accent: '#22c55e' },
  { id: 'volcano', name: 'Obsidian Forge', plan: 'ultra', blurb: 'Pulsing magma fissures and rising volcanic sparks.', accent: '#ff5a5f' },
  { id: 'blizzard', name: 'Frost Cabin', plan: 'ultra', blurb: 'Moonlit snow drifts, frosted pines and a warm window.', accent: '#7dd3fc' },
]

export function isScene(v: unknown): v is SceneId {
  return typeof v === 'string' && SCENES.some((s) => s.id === v)
}

/** True when `plan` includes this scene. Unknown scenes are never allowed. */
export function sceneAllowed(id: unknown, plan: unknown): boolean {
  const s = SCENES.find((x) => x.id === id)
  return !!s && hasPlan(plan, s.plan)
}

/** The scene to actually show: the saved one if the plan includes it, else none. */
export function effectiveScene(id: unknown, plan: unknown): SceneId {
  return isScene(id) && sceneAllowed(id, plan) ? id : ''
}

/** Main renders the SVG scene backdrop; Notch shares `data-scene` so its shell, glow and accent match live. */
export function sceneAppliesToWindow(win: string): boolean {
  return win === 'main' || win === 'notch'
}

/** True for movies/videos/cinema media that should auto-shrink after a short peek instead of locking the pill open. */
export function isVideoMediaKind(mediaKind: unknown): boolean {
  return mediaKind === 'cinema' || mediaKind === 'video'
}

/** Music (audio) always stays visible in the Notch pill while playing; video/cinema only shows during the peek window. */
export function shouldShowNotchMediaPill(playing: boolean, mediaKind: unknown, peeking: boolean): boolean {
  if (!playing) return false
  return !isVideoMediaKind(mediaKind) || peeking
}
