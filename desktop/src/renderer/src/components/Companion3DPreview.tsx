import { useState } from 'react'
import { Bolt } from '../pet/Bolt'
import { speciesOf, type PetOutfit } from '../../../shared/pets'
import type { Pose } from '../pet/Mascot'

const poses: Pose[] = ['idle', 'wave', 'dance', 'head-bob', 'air-guitar', 'walk', 'sleep', 'wake', 'yawn', 'stretch', 'listen', 'think', 'speak',
  'happy', 'celebrate', 'laugh', 'surprised', 'shrug', 'sad', 'annoyed', 'rage', 'work', 'inspect', 'clean', 'groom', 'check-watch',
  'paw-tap', 'ear-twitch', 'tail-chase', 'sit-chair', 'watch-movie', 'perch', 'peek', 'point', 'nod', 'smirk', 'drag', 'drop', 'dash',
  'teleport-out', 'teleport-in']

/** Settings preview of the desktop companion: every animation, on demand. */
export function Companion3DPreview({ name = 'Bolt', eyeColor, species, outfit }: { name?: string; eyeColor?: string; species?: string; outfit?: PetOutfit }) {
  const [pose, setPose] = useState<Pose>('wave')
  const [paused, setPaused] = useState(false)
  return <div className="mb-4 rounded-xl border border-line bg-inset p-4">
    <div className="flex flex-wrap items-center gap-5">
      <Bolt pose={pose} size={200} paused={paused} eyeColor={eyeColor} species={species} outfit={outfit} />
      <div className="flex-1 space-y-3">
        <div className="text-lg font-semibold">{name}</div>
        <p className="text-sm text-mut">{speciesOf(species).blurb} Every pet dances to your music, naps in a corner when you're away, and gets grumpy if you keep poking it.</p>
        <button type="button" className="rounded border border-line px-3 py-1 text-sm" onClick={() => setPaused(!paused)}>{paused ? 'Play animation' : 'Pause animation'}</button>
        <div className="flex flex-wrap gap-1.5">{poses.map(p => <button type="button" key={p} aria-pressed={pose === p} onClick={() => setPose(p)} className={`rounded px-2 py-1 text-xs ${pose === p ? 'bg-fil text-on-fil' : 'bg-raised text-mut'}`}>{p.replaceAll('-', ' ')}</button>)}</div>
      </div>
    </div>
  </div>
}
