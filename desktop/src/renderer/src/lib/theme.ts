/** Accent colour presets, palettes and the code that applies the chosen appearance to a window. */
import { effectivePalette, effectiveScene, resolveMode, sceneAppliesToWindow } from '../../../shared/theme'

export const ACCENTS: Array<{ id: string; name: string; hex: string }> = [
  { id: '', name: 'Golden hour', hex: '#f0a24f' },
  { id: '#f97316', name: 'Ember', hex: '#f97316' },
  { id: '#e8927c', name: 'Rose gold', hex: '#e8927c' },
  { id: '#d9b26f', name: 'Champagne', hex: '#d9b26f' },
  { id: '#8fc7a0', name: 'Sage', hex: '#8fc7a0' },
  { id: '#a995e6', name: 'Dusk', hex: '#a995e6' },
  { id: '#6fb3d9', name: 'Sea', hex: '#6fb3d9' },
]

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Darken a colour for the light theme so text and fills keep enough contrast. */
function shade([r, g, b]: [number, number, number], f: number): [number, number, number] {
  return [Math.round(r * f), Math.round(g * f), Math.round(b * f)]
}

/** Apply an accent (#rrggbb) to this window; '' restores the stylesheet's golden-hour default. */
export function applyAccent(accent: string | undefined, theme: 'dark' | 'light' = 'dark'): void {
  const root = document.documentElement.style
  const rgb = accent ? hexToRgb(accent) : null
  if (!rgb) {
    for (const v of ['--color-accent', '--color-fil', '--accent-rgb']) root.removeProperty(v)
    return
  }
  const [r, g, b] = theme === 'light' ? shade(rgb, 0.72) : rgb
  root.setProperty('--color-accent', `rgb(${r} ${g} ${b})`)
  root.setProperty('--color-fil', `rgb(${r} ${g} ${b})`)
  root.setProperty('--accent-rgb', `${r} ${g} ${b}`)
}

export { PALETTES, SCENES, THEME_MODES, paletteAllowed, sceneAllowed, type PaletteId, type SceneId, type ThemeMode } from '../../../shared/theme'

interface ThemeInput { theme?: string; accent?: string; palette?: string; scene?: string }

let last: { p: ThemeInput; plan: unknown } | null = null
let watching = false

const systemDark = (): boolean => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true

/**
 * Apply mode (dark / light / system), palette and accent to this window. The one place that
 * sets data-theme, so every window resolves 'system' and gates palettes the same way.
 * `plan` is the account's plan: a saved palette the plan no longer includes shows as the default.
 */
export function applyTheme(p: ThemeInput, plan: unknown = 'free'): void {
  last = { p, plan }
  const root = document.documentElement
  // Main renders the SVG scene backdrop; Notch shares `data-scene` so its shell, glow and accent match live.
  const win = new URLSearchParams(location.search).get('win') ?? 'main'
  const scene = sceneAppliesToWindow(win) ? effectiveScene(p.scene, plan) : ''
  const mode = scene ? 'dark' : resolveMode(p.theme, systemDark())
  root.dataset.theme = mode
  if (scene) root.dataset.scene = scene
  else delete root.dataset.scene
  root.dataset.themeMode = p.theme === 'light' || p.theme === 'system' ? p.theme : 'dark'
  const palette = effectivePalette(p.palette, plan)
  if (palette) root.dataset.palette = palette
  else delete root.dataset.palette
  // A scene brings its own accent (set in CSS); your accent comes back when the scene is off.
  applyAccent(scene ? undefined : p.accent, mode)
  if (!watching && window.matchMedia) {
    watching = true
    // Follow Windows when it switches between light and dark while the app is open.
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (last?.p.theme === 'system') applyTheme(last.p, last.plan)
    })
  }
}
