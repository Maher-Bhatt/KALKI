/**
 * The illustrated backdrops behind the main window (Pro and Ultra scenes; see shared/theme.ts).
 * Pure SVG drawn here, no image files. Motion is CSS (twinkle, flicker, drift) on a few dozen
 * elements, paused for reduced motion and throttled by Chromium when the window is hidden.
 * `mini` draws the same art small, for the picker in Settings.
 */
import { memo, type ReactNode } from 'react'
import type { SceneId } from '../../../shared/theme'
import { Aurora, Campfire, Matrix, Rain, Space, Synthwave } from './scenes/NightScenes'
import { Blizzard, Golden, Ocean, Pookie, Sakura, Volcano } from './scenes/NatureScenes'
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

/** The full-window backdrop. Rendered once, behind the shell. */
export function SceneBackdrop({ scene }: { scene: SceneId }) {
  if (!scene) return null
  return (
    <div className="kl-scene pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <SceneArt scene={scene} className="size-full" />
      <div className="kl-scene-veil absolute inset-0" />
    </div>
  )
}
