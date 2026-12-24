import { buildLocalMarketplaceThemeManifest, resolvePack } from '../../../shared/marketplaceCatalog'
import {buttonInk, readable} from '../../../shared/finish'
/** Accent colour presets, curated 15 themes, custom synced packs, and window styling applier. */
import { hasPlan } from '../../../shared/entitlement'
import {
  bundledLook,
  effectivePalette,
  effectiveScene,
  resolveBuiltinTheme,
  resolveMode,
  sceneAppliesToWindow,
  type CustomThemeManifest,
  type LiveThemeSpec,
  type ThemeTokens,
} from '../../../shared/theme'

export const ACCENTS: Array<{ id: string; name: string; hex: string }> = [
  { id: '', name: 'Theme default', hex: '#f0a24f' },
  { id: '#f97316', name: 'Ember', hex: '#f97316' },
  { id: '#e8927c', name: 'Rose gold', hex: '#e8927c' },
  { id: '#d9b26f', name: 'Champagne', hex: '#d9b26f' },
  { id: '#8fc7a0', name: 'Sage', hex: '#8fc7a0' },
  { id: '#a995e6', name: 'Dusk', hex: '#a995e6' },
  { id: '#6fb3d9', name: 'Sea', hex: '#6fb3d9' },
]

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Apply an accent (#rrggbb) over the active theme; '' preserves the active theme's paired accent. */
export function applyAccent(
  accent: string | undefined,
  theme: 'dark' | 'light' = 'dark',
  baseFil?: string,
  surfaces: string[] = [],
): void {
  const root = document.documentElement.style
  const chosenHex = accent || baseFil || ''
  const rgb = chosenHex ? hexToRgb(chosenHex) : null
  if (!rgb) {
    for (const v of ['--color-accent', '--color-fil', '--accent-rgb']) root.removeProperty(v)
    return
  }
  const adjusted = readable(chosenHex.trim(), surfaces, theme === 'light')
  const [r,g,b] = hexToRgb(adjusted) ?? rgb
  root.setProperty('--color-on-fil',buttonInk(adjusted))
  root.setProperty('--color-accent', `rgb(${r} ${g} ${b})`)
  root.setProperty('--color-fil', `rgb(${r} ${g} ${b})`)
  root.setProperty('--accent-rgb', `${r} ${g} ${b}`)
}

const SCENE_MANAGED_INLINE_VARS = [
  '--color-void', '--color-inset', '--color-base', '--color-raised', '--color-overlay',
  '--color-float', '--color-panel', '--color-panel-2', '--color-line', '--color-ls', '--color-lst',
  '--color-accent', '--color-fil', '--color-on-fil', '--accent-rgb',
  '--surface-main', '--surface-pill', '--surface-pill-hover', '--surface-soft', '--surface-popover',
  '--border-subtle', '--rule-subtle', '--glass-bg',
] as const

function injectTokens(tokens: ThemeTokens, polarity: 'dark' | 'light', sceneActive: boolean): void {
  const s = document.documentElement.style
  s.setProperty('--color-text', tokens.text)
  s.setProperty('--color-t2', tokens.t2)
  s.setProperty('--color-mut', tokens.mut)
  s.setProperty('--color-faint', tokens.faint)
  s.setProperty('--color-accent-2', tokens.accent2)
  s.setProperty('--color-ok', tokens.ok)
  s.setProperty('--color-warn', tokens.warn)
  s.setProperty('--color-dng', tokens.dng)

  if (sceneActive) {
    // Let :root[data-scene] and :root[data-scene="<id>"] in styles.css + notch.css drive
    // glass surfaces, scene tint, notch glow, and the scene's paired accent cleanly.
    for (const v of SCENE_MANAGED_INLINE_VARS) s.removeProperty(v)
    return
  }

  s.setProperty('--color-void', tokens.void)
  s.setProperty('--color-inset', tokens.inset)
  s.setProperty('--color-base', tokens.base)
  s.setProperty('--color-raised', tokens.raised)
  s.setProperty('--color-overlay', tokens.overlay)
  s.setProperty('--color-float', tokens.float)
  s.setProperty('--color-panel', tokens.panel)
  s.setProperty('--color-panel-2', tokens.panel2)
  s.setProperty('--color-line', tokens.line)
  s.setProperty('--color-ls', tokens.ls)
  s.setProperty('--color-lst', tokens.lst)
  s.setProperty('--color-accent', tokens.fil)
  s.setProperty('--color-fil', tokens.fil)
  s.setProperty('--color-on-fil', tokens.onFil)
  s.setProperty('--surface-main', tokens.base)
  s.setProperty('--border-subtle', tokens.ls)
  s.setProperty('--rule-subtle', tokens.ls)
  if (tokens.glassBg) s.setProperty('--glass-bg', tokens.glassBg)
  else s.removeProperty('--glass-bg')
  if (polarity === 'light') {
    s.setProperty('--surface-pill', 'rgba(15, 23, 42, 0.05)')
    s.setProperty('--surface-pill-hover', 'rgba(15, 23, 42, 0.09)')
    s.setProperty('--surface-soft', 'rgba(255, 255, 255, 0.90)')
    s.setProperty('--surface-popover', tokens.panel)
  } else {
    s.setProperty('--surface-pill', 'rgba(255, 255, 255, 0.045)')
    s.setProperty('--surface-pill-hover', 'rgba(255, 255, 255, 0.085)')
    s.setProperty('--surface-soft', tokens.raised)
    s.setProperty('--surface-popover', tokens.overlay)
  }
  const rgb = hexToRgb(tokens.fil)
  if (rgb) s.setProperty('--accent-rgb', `${rgb[0]} ${rgb[1]} ${rgb[2]}`)
}

export {
  PALETTES,
  SCENES, PIXEL_THEMES,
  THEMES,
  THEME_MODES,
  paletteAllowed,
  sceneAllowed,
  type CustomThemeManifest,
  type LiveThemeSpec,
  type PaletteId,
  type SceneId,
  type ThemeDefinition,
  type ThemeMode,
} from '../../../shared/theme'

export interface ThemeInput {
  theme?: string
  accent?: string
  palette?: string
  scene?: string
  customThemeId?: string
}

let last: { p: ThemeInput; plan: unknown; installed: CustomThemeManifest[]; ownedMarketplaceIds: readonly string[] } | null = null
let watching = false
let activeLiveSpec: LiveThemeSpec | null = null
const liveListeners = new Set<(spec: LiveThemeSpec | null) => void>()

export function getActiveLiveSpec(): LiveThemeSpec | null {
  return activeLiveSpec
}

export function subscribeActiveLive(cb: (spec: LiveThemeSpec | null) => void): () => void {
  liveListeners.add(cb)
  cb(activeLiveSpec)
  return () => { liveListeners.delete(cb) }
}

const systemDark = (): boolean => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true

/**
 * Apply mode, curated theme (Free/Pro/Ultra) or installed `.kalkitheme.json` pack, scene, and accent.
 */
export function applyTheme(
  p: ThemeInput,
  plan: unknown = 'free',
  installedThemes: CustomThemeManifest[] = last?.installed ?? [],
  ownedMarketplaceIds: readonly string[] = last?.ownedMarketplaceIds ?? [],
): void {
  last = { p, plan, installed: installedThemes, ownedMarketplaceIds }
  const root = document.documentElement
  const win = new URLSearchParams(location.search).get('win') ?? 'main'
  const scene = sceneAppliesToWindow(win) ? effectiveScene(p.scene, plan) : ''

  const customMatch = p.customThemeId
    ? bundledLook(p.customThemeId)
      ?? installedThemes.find(
        (t) =>
          t.id === p.customThemeId &&
          (t.marketplaceId ? Boolean(resolvePack(t, ownedMarketplaceIds, plan)) : hasPlan(plan, t.tier)),
      )
      ?? (() => {
        const built = buildLocalMarketplaceThemeManifest(p.customThemeId)
        return built && resolvePack(built, ownedMarketplaceIds, plan) ? built : undefined
      })()
    : undefined

  const builtin = resolveBuiltinTheme(p.palette, plan, p.theme, systemDark())
  const activeTokens = customMatch ? customMatch.tokens : builtin.tokens
  const themePolarity = customMatch ? customMatch.polarity : builtin.polarity
  const mode = scene ? 'dark' : p.customThemeId || p.palette ? themePolarity : resolveMode(p.theme, systemDark())

  root.dataset.theme = mode
  if (scene) root.dataset.scene = scene
  else delete root.dataset.scene
  const nextLive = !scene && sceneAppliesToWindow(win) && customMatch?.live ? customMatch.live : null
  if (nextLive) {
    root.dataset.liveTheme = nextLive.preset
    const baseRgb = hexToRgb(activeTokens.base) ?? (mode === 'light' ? [246, 243, 236] : [12, 10, 18])
    root.style.setProperty('--scene-tint', `${baseRgb[0]} ${baseRgb[1]} ${baseRgb[2]}`)
  } else {
    delete root.dataset.liveTheme
    root.style.removeProperty('--scene-tint')
  }
  root.dataset.themeMode = p.theme === 'light' || p.theme === 'system' ? p.theme : 'dark'
  const palette = effectivePalette(p.palette, plan)
  root.dataset.palette = customMatch ? customMatch.id : palette

  injectTokens(scene ? resolveBuiltinTheme('',plan,'dark',true).tokens : activeTokens, mode, Boolean(scene))
  if (!scene) {
    applyAccent(p.accent, mode, activeTokens.fil, [activeTokens.base,activeTokens.raised,activeTokens.panel])
  }

  activeLiveSpec = nextLive
  for (const cb of liveListeners) cb(activeLiveSpec)

  if (!watching && window.matchMedia) {
    watching = true
    const pause = () => root.toggleAttribute('data-motion-paused',document.hidden)
    pause()
    document.addEventListener('visibilitychange',pause)
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (last?.p.theme === 'system') applyTheme(last.p, last.plan, last.installed, last.ownedMarketplaceIds)
    })
  }
}
