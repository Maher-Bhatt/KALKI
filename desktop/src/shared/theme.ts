/**
 * Appearance options shared by the main process (which validates and gates them) and the
 * renderer (which applies them).
 *
 *  - Mode: dark, light or system (follow Windows). Free on every plan.
 *  - Accent: the colour presets in renderer/src/lib/theme.ts. Free on every plan (as in v2.0).
 *  - Palette: an alternative set of dark surfaces. Pro and Ultra only; Ultra adds two more.
 *    A palette only changes dark mode; light mode always uses the Porcelain surfaces.
 *
 * The plan comes from the server (see entitlement.ts). The main process refuses a palette the
 * signed-in plan doesn't include, and the renderer shows the default surfaces if the plan no
 * longer includes the saved one (the choice is kept, so it comes back on upgrade).
 */
import { hasPlan, type Plan } from './entitlement.ts'

export type ThemeMode = 'dark' | 'light' | 'system'

export const THEME_MODES: readonly ThemeMode[] = ['dark', 'light', 'system']

export type PaletteId = '' | 'graphite' | 'midnight' | 'forest' | 'oled' | 'aurora'

export interface PaletteInfo {
  id: PaletteId
  name: string
  /** Lowest plan that includes it. */
  plan: Plan
  /** Background and raised-surface colours, for the picker swatch. */
  swatch: [string, string]
}

export const PALETTES: readonly PaletteInfo[] = [
  { id: '', name: 'Ember night', plan: 'free', swatch: ['#0c0a09', '#1a1613'] },
  { id: 'graphite', name: 'Graphite', plan: 'pro', swatch: ['#0d0e10', '#1a1c1f'] },
  { id: 'midnight', name: 'Midnight', plan: 'pro', swatch: ['#0a0d14', '#151a26'] },
  { id: 'forest', name: 'Forest', plan: 'pro', swatch: ['#0a0f0c', '#151d18'] },
  { id: 'oled', name: 'True black', plan: 'ultra', swatch: ['#000000', '#0e0e0e'] },
  { id: 'aurora', name: 'Aurora', plan: 'ultra', swatch: ['#0d0a14', '#1a1526'] },
]

export function isThemeMode(v: unknown): v is ThemeMode {
  return v === 'dark' || v === 'light' || v === 'system'
}

export function isPalette(v: unknown): v is PaletteId {
  return typeof v === 'string' && PALETTES.some((p) => p.id === v)
}

/** True when `plan` includes this palette. Unknown palettes are never allowed. */
export function paletteAllowed(id: unknown, plan: unknown): boolean {
  const p = PALETTES.find((x) => x.id === id)
  return !!p && hasPlan(plan, p.plan)
}

/** The palette to actually show: the saved one if the plan includes it, else the default. */
export function effectivePalette(id: unknown, plan: unknown): PaletteId {
  return isPalette(id) && paletteAllowed(id, plan) ? id : ''
}

/** dark or light, after following Windows for 'system'. */
export function resolveMode(mode: unknown, systemDark: boolean): 'dark' | 'light' {
  if (mode === 'light') return 'light'
  if (mode === 'system') return systemDark ? 'dark' : 'light'
  return 'dark'
}

/**
 * Scenes: an illustrated, animated backdrop behind the whole main window, with the panels
 * turned to frosted glass so the art shows through, and the scene's own accent colour.
 * Pro and Ultra only (Ultra adds three more). A scene is dark art, so it shows in dark mode;
 * choosing one in light mode switches the window to dark while the scene is on.
 */
export type SceneId = '' | 'campfire' | 'synthwave' | 'aurora' | 'space' | 'sakura'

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
  { id: 'campfire', name: 'Campfire Night', plan: 'pro', blurb: 'Pixel-art night, a full moon and a crackling fire.', accent: '#f59e42' },
  { id: 'synthwave', name: 'Neon Drive', plan: 'pro', blurb: 'A striped sun setting over an endless neon grid.', accent: '#ff4fd8' },
  { id: 'aurora', name: 'Northern Lights', plan: 'ultra', blurb: 'Aurora ribbons drifting over snowy peaks.', accent: '#5eead4' },
  { id: 'space', name: 'Deep Space', plan: 'ultra', blurb: 'Nebula clouds, a ringed planet and shooting stars.', accent: '#a78bfa' },
  { id: 'sakura', name: 'Sakura Dusk', plan: 'ultra', blurb: 'Pink dusk, a quiet mountain and falling petals.', accent: '#ff8fab' },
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
