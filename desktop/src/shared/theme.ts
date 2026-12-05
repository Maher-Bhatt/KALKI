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

export type PaletteId =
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
  { id: 'graphite', name: 'Graphite', plan: 'free', swatch: ['#0d0e10', '#1a1c1f'] },
  { id: 'rose', name: 'Rose Quartz', plan: 'free', swatch: ['#160b12', '#26131f'] },
  { id: 'midnight', name: 'Midnight', plan: 'pro', swatch: ['#0a0d14', '#151a26'] },
  { id: 'forest', name: 'Forest', plan: 'pro', swatch: ['#0a0f0c', '#151d18'] },
  { id: 'nordic', name: 'Arctic Slate', plan: 'pro', swatch: ['#11161f', '#1c2432'] },
  { id: 'espresso', name: 'Warm Espresso', plan: 'pro', swatch: ['#120e0c', '#201915'] },
  { id: 'plum', name: 'Velvet Plum', plan: 'pro', swatch: ['#130e1b', '#20182d'] },
  { id: 'oled', name: 'True black', plan: 'ultra', swatch: ['#000000', '#0e0e0e'] },
  { id: 'aurora', name: 'Aurora', plan: 'ultra', swatch: ['#0d0a14', '#1a1526'] },
  { id: 'tokyo', name: 'Neon Nocturne', plan: 'ultra', swatch: ['#0d0f1a', '#171a2b'] },
  { id: 'abyss', name: 'Abyssal Teal', plan: 'ultra', swatch: ['#051318', '#0b2129'] },
  { id: 'crimson', name: 'Obsidian Crimson', plan: 'ultra', swatch: ['#12090c', '#211116'] },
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
