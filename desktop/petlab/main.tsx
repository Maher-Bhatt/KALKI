// Dev-only gallery: every Bolt pose animating side by side. `npm --prefix desktop run petlab`
import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { Bolt } from '@/pet/Bolt'
import type { Pose } from '@/pet/Mascot'
import '@/pet/pet.css'

const POSES: Pose[] = ['idle', 'walk', 'dance', 'head-bob', 'air-guitar', 'sleep', 'wake', 'yawn', 'stretch', 'wave', 'happy',
  'celebrate', 'listen', 'think', 'speak', 'dash', 'drag', 'drop', 'annoyed', 'rage', 'sad', 'surprised', 'laugh', 'shrug',
  'point', 'nod', 'smirk', 'enter', 'teleport-out', 'work', 'inspect', 'clean', 'groom', 'check-watch', 'paw-tap',
  'ear-twitch', 'tail-chase', 'sit-chair', 'watch-movie', 'perch', 'peek', 'look-left', 'look-right']

function Cell({ pose }: { pose: Pose }) {
  const [k, setK] = useState(0)
  const [m, setM] = useState(0)
  useEffect(() => {
    const once = ['drop', 'enter', 'teleport-out', 'wake', 'surprised'].includes(pose)
    const a = once ? setInterval(() => setK((x) => x + 1), 1800) : undefined
    const b = pose === 'speak' ? setInterval(() => setM(Math.random()), 90) : undefined
    return () => { clearInterval(a); clearInterval(b) }
  }, [pose])
  return <div className="cell"><Bolt key={k} pose={pose} size={150} mouth={m} /><span>{pose}</span></div>
}
const params = new URLSearchParams(location.search)
const only = params.get('pose') as Pose | null
const SPECIES = ['bolt', 'cat', 'dog', 'fox', 'bunny', 'panda']
const OUTFIT_POSES: Pose[] = ['idle', 'wave', 'dance', 'check-watch', 'sleep']
// ?outfits: every animal in its default outfit across a few poses (and bare, for comparison).
const outfits = params.has('outfits')
createRoot(document.getElementById('root')!).render(
  outfits ? <div className="grid">{SPECIES.flatMap((s) => [
    ...OUTFIT_POSES.map((p) => <div key={s + p} className="cell"><Bolt pose={p} size={150} species={s} /><span>{s} · {p}</span></div>),
    <div key={s + 'bare'} className="cell"><Bolt pose="idle" size={150} species={s} outfit={null} /><span>{s} · bare</span></div>,
    <div key={s + 'head'} className="cell"><Bolt pose="idle" size={150} species={s} headOnly /><span>{s} · head</span></div>,
  ])}</div>
  : only ? <div style={{ padding: 30 }}><Bolt pose={only} size={420} species={params.get('species') ?? undefined} /></div>
    : <div className="grid">{POSES.map((p) => <Cell key={p} pose={p} />)}</div>,
)
