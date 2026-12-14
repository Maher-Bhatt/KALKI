/**
 * The illustrated & live-shader backdrops behind the main window (Built-in Scenes + Marketplace
 * Live Themes). GPU-light animated SVG/CSS transform & opacity effects plus optional custom
 * user wallpaper images.
 */
import { memo, type ReactNode } from 'react'
import type { LiveThemeSpec, SceneId } from '../../../shared/theme'
import { Aurora, Campfire, Matrix, Rain, Space, Synthwave } from './scenes/NightScenes'
import { Blizzard, Golden, Ocean, Pookie, Sakura, Volcano } from './scenes/NatureScenes'
import { LiveShaderArt } from './scenes/LiveShaderScenes'
import { Finish } from './scenes/sceneUtils'

const ART: Record<Exclude<SceneId, ''>, () => ReactNode> = {
  campfire: Campfire,
  pookie: Pookie,
  synthwave: Synthwave,
  rain: Rain,
  golden: Golden,
  aurora: Aurora,
  space: Space,
  sakura: Sakura,
  ocean: Ocean,
  matrix: Matrix,
  volcano: Volcano,
  blizzard: Blizzard,
}

export const SceneArt = memo(function SceneArt({ scene, className, align = 'xMidYMid' }: { scene: SceneId; className?: string; align?: 'xMidYMid' | 'xMaxYMid' | 'xMinYMid' }) {
  if (!scene) return null
  const Art = ART[scene]
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio={`${align} slice`} className={className} aria-hidden="true">
      <Art />
      <Finish />
    </svg>
  )
})

/** The full-window backdrop. Rendered once behind the shell for Scenes or Live Marketplace Themes. */
export function SceneBackdrop({ scene, live }: { scene: SceneId; live?: LiveThemeSpec | null }) {
  if (!scene && !live) return null
  return (
    <div className="kl-scene pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {scene ? <SceneArt scene={scene} className="size-full" /> : live ? <LiveShaderArt spec={live} className="size-full" /> : null}
      <div className="kl-scene-veil absolute inset-0" />
    </div>
  )
}
