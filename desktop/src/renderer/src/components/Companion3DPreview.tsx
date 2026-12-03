import { useState } from 'react'
import { Riff3D } from '../pet/Riff3D'
import type { Pose } from '../pet/Mascot'

const poses: Pose[] = ['watch-movie', 'head-bob', 'air-guitar', 'check-watch', 'yawn', 'groom', 'paw-tap', 'ear-twitch', 'tail-chase', 'surprised', 'laugh', 'shrug', 'idle', 'dance', 'wave', 'walk', 'clean', 'stretch', 'sleep', 'wake', 'listen', 'think', 'speak', 'work', 'happy', 'sad', 'annoyed', 'rage', 'celebrate', 'point', 'inspect', 'nod', 'smirk', 'sit-chair', 'perch', 'peek', 'look-left', 'look-right', 'drag', 'drop', 'dash', 'enter', 'teleport-in', 'teleport-out']

export function Companion3DPreview(_props: { accentColor?: string }) {
  const [pose, setPose] = useState<Pose>('idle')
  const [paused, setPaused] = useState(false)
  return <div className="mb-4 rounded-xl border border-line bg-inset p-4">
    <div className="flex flex-wrap items-center gap-5">
      <Riff3D pose={pose} size={240} interactive paused={paused} />
      <div className="flex-1 space-y-3">
        <div className="text-lg font-semibold">Riff</div>
        <p className="text-sm text-mut">Your music-loving midnight cat. Drag to orbit, scroll to zoom.</p>
        <button type="button" className="rounded border border-line px-3 py-1 text-sm" onClick={() => setPaused(!paused)}>{paused ? 'Play animation' : 'Pause animation'}</button>
        <div className="flex flex-wrap gap-1.5">{poses.map(p => <button type="button" key={p} aria-pressed={pose === p} onClick={() => setPose(p)} className={`rounded px-2 py-1 text-xs ${pose === p ? 'bg-fil text-on-fil' : 'bg-raised text-mut'}`}>{p.replaceAll('-', ' ')}</button>)}</div>
      </div>
    </div>
  </div>
}
