// Posters and store screenshots, rendered as single frames (frame 50, after every entrance settles).
import React, { type ReactNode } from 'react'
import { AbsoluteFill, Img, staticFile } from 'remotion'
import { BODY, BrandMark, Clip, Cover, DISPLAY, INK, Kicker, Pet, Stage, Sun, SUN, useLayout } from './kit'
import { Keycap, SceneWall } from './shots'

export type Visual =
  | { type: 'window'; dir: string; scene?: string }
  | { type: 'notch' }
  | { type: 'voice' }
  | { type: 'pets' }
  | { type: 'scenes'; count?: number }
  | { type: 'pet'; id: string; scene: string }

export type CardProps = { kicker: string; title: ReactNode; sub?: string; visual: Visual; footer?: string; hue?: 'warm' | 'violet' | 'teal' | 'pink' }

function Visual({ v, box }: { v: Visual; box: { x: number; y: number; w: number; h: number } }) {
  const { u } = useLayout()
  const frame: React.CSSProperties = { position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h }
  if (v.type === 'window') {
    const ww = Math.min(box.w, box.h * 1.6)
    return (
      <div style={{ ...frame, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: ww, height: ww / 1.6, borderRadius: 20 * u, overflow: 'hidden', boxShadow: `0 ${40 * u}px ${110 * u}px rgba(0,0,0,.7), 0 0 0 ${1.5 * u}px rgba(255,236,210,.18), 0 0 ${90 * u}px rgba(240,162,79,.15)` }}>
          <Img src={staticFile(`${v.dir}/${v.dir.startsWith('page') ? '035' : '015'}.jpg`)} style={{ width: '100%', height: '100%' }} />
        </div>
      </div>
    )
  }
  if (v.type === 'voice') {
    const crop = { x: 645, y: 0, w: 710, h: 110 }
    const k = box.w / crop.w
    return (
      <div style={{ ...frame, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 70 * u }}>
        <div style={{ width: crop.w * k, height: crop.h * k, position: 'relative', overflow: 'hidden' }}>
          <Img src={staticFile('notch-speak/030.png')} style={{ position: 'absolute', left: -crop.x * k, top: 0, width: 2000 * k, height: 1120 * k }} />
        </div>
        <Keycap size={Math.min(box.h * 0.28, 220 * u)} />
      </div>
    )
  }
  if (v.type === 'notch') {
    const crop = { x: 430, y: 0, w: 1140, h: 470, dir: 'notch-open', f: 40 }
    const k = Math.min(box.w / crop.w, box.h / crop.h)
    return (
      <div style={{ ...frame, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: crop.w * k, height: crop.h * k, position: 'relative', overflow: 'hidden', filter: `drop-shadow(0 ${30 * u}px ${60 * u}px rgba(0,0,0,.6))` }}>
          <Img src={staticFile(`${crop.dir}/0${crop.f}.png`)} style={{ position: 'absolute', left: -crop.x * k, top: -crop.y * k, width: 2000 * k, height: 1120 * k }} />
        </div>
      </div>
    )
  }
  if (v.type === 'pets') {
    const ids = ['fox-dance', 'bolt-air-guitar', 'cat-dance', 'dog-celebrate', 'bunny-wave', 'panda-head-bob']
    const cols = box.w > box.h * 1.6 ? 6 : 3
    const rows = Math.ceil(6 / cols)
    const s = Math.min(box.w / cols, box.h / rows) * 1.15
    return <>{ids.map((id, i) => <Pet key={id} id={id} size={s} x={box.x + (box.w / cols) * ((i % cols) + 0.5)} y={box.y + (box.h / rows) * (Math.floor(i / cols) + 0.5)} />)}</>
  }
  if (v.type === 'pet') return <Pet id={v.id} size={Math.min(box.w, box.h) * 1.1} x={box.x + box.w / 2} y={box.y + box.h / 2} />
  const count = v.count ?? 6
  return <div style={frame}><SceneWall count={count} cols={count > 6 ? 4 : 3} width={box.w} height={box.h} /></div>
}

/** Poster/screenshot layout: copy on top (tall) or left (wide), the real visual in the rest. */
export function Card({ kicker, title, sub, visual, footer = 'getkalki.xyz', hue = 'warm' }: CardProps) {
  const { u, w, h } = useLayout()
  const tall = h >= w
  const bgScene = visual.type === 'pet' ? visual.scene : visual.type === 'window' ? visual.scene : undefined
  const box = tall ? { x: w * 0.05, y: h * 0.38, w: w * 0.9, h: h * 0.52 } : { x: w * 0.42, y: h * 0.08, w: w * 0.55, h: h * 0.84 }
  return (
    <AbsoluteFill>
      {bgScene ? <><Cover dir={`scene-${bgScene}`} blur={10 * u} dim={0.35} /></> : <Stage hue={hue} />}
      <Visual v={visual} box={box} />
      <div style={{ position: 'absolute', left: tall ? w * 0.07 : w * 0.06, top: tall ? h * 0.07 : 0, bottom: tall ? undefined : 0, width: tall ? w * 0.86 : w * 0.36, display: 'flex', flexDirection: 'column', justifyContent: tall ? 'flex-start' : 'center', gap: 22 * u }}>
        <Kicker>{kicker}</Kicker>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 118 : 104) * u, lineHeight: 0.98, color: INK, textTransform: 'uppercase', textShadow: '0 6px 30px rgba(0,0,0,.5)' }}>{title}</div>
        {sub && <div style={{ fontFamily: BODY, fontWeight: 520, fontSize: (tall ? 38 : 34) * u, lineHeight: 1.35, color: 'rgba(248,239,226,.82)' }}>{sub}</div>}
      </div>
      <div style={{ position: 'absolute', left: tall ? w * 0.07 : w * 0.06, bottom: h * 0.04, display: 'flex', alignItems: 'center', gap: 14 * u }}>
        <BrandMark size={44 * u} />
        <span style={{ fontFamily: BODY, fontWeight: 800, fontSize: 28 * u, letterSpacing: 4 * u, color: INK }}>KALKI</span>
        <span style={{ fontFamily: BODY, fontWeight: 600, fontSize: 24 * u, color: SUN, marginLeft: 10 * u }}>{footer}</span>
      </div>
    </AbsoluteFill>
  )
}

export const CAROUSEL: CardProps[] = [
  { kicker: 'KALKI for Windows', title: <>Your PC is boring.<br /><Sun>Not anymore.</Sun></>, sub: 'Voice, a top-edge notch, live scenes and a pet that dances to your music.', visual: { type: 'pet', id: 'bolt-air-guitar', scene: 'synthwave' } },
  { kicker: 'Voice', title: <>Hold a key.<br /><Sun>Just talk.</Sun></>, sub: 'English, Hinglish or Hindi. “awaaz 40 kar do” works too.', visual: { type: 'voice' }, hue: 'teal' },
  { kicker: 'The notch', title: <>Look <Sun>up.</Sun></>, sub: 'Music with live lyrics, focus timers and one-tap modes at the top of your screen.', visual: { type: 'notch' } },
  { kicker: 'Live scenes', title: <>12 scenes.<br /><Sun>Pick a mood.</Sun></>, sub: 'Campfire Night is free. Pro and Ultra add the rest.', visual: { type: 'scenes', count: 6 }, hue: 'violet' },
  { kicker: 'Your desktop pet', title: <>It dances to<br /><Sun>your music.</Sun></>, sub: 'Free for Windows 10 and 11. Link in bio.', visual: { type: 'pets' }, hue: 'pink' },
]

export const STORE: CardProps[] = [
  { kicker: 'Voice', title: <>Hold a key.<br /><Sun>Just talk.</Sun></>, sub: 'Ask anything, run PC commands, in English, Hinglish or Hindi.', visual: { type: 'window', dir: 'scene-sakura', scene: 'sakura' }, footer: '' },
  { kicker: 'The notch', title: <>Everything at<br /><Sun>the top edge.</Sun></>, sub: 'Now playing with live lyrics, focus timers, quick modes and PC stats.', visual: { type: 'notch' }, footer: '' },
  { kicker: 'Live scenes', title: <>12 live<br /><Sun>scenes.</Sun></>, sub: 'Animated backdrops from Campfire Night to Deep Space. Some need Pro or Ultra.', visual: { type: 'scenes', count: 12 }, hue: 'violet', footer: '' },
  { kicker: 'Desktop pets', title: <>A pet with<br /><Sun>moves.</Sun></>, sub: 'It walks your taskbar, dances to your music and naps when you’re away.', visual: { type: 'pets' }, hue: 'pink', footer: '' },
  { kicker: 'Planner', title: <>Plan <Sun>your day.</Sun></>, sub: 'Tasks, notes and reminders from one quick-capture bar.', visual: { type: 'window', dir: 'page-planner', scene: 'golden' }, footer: '' },
  { kicker: 'Shield', title: <>Stay <Sun>safe.</Sun></>, sub: 'Microsoft Defender scans, link checks and a clipboard guard, in plain words.', visual: { type: 'window', dir: 'page-system-security', scene: 'matrix' }, hue: 'teal', footer: '' },
]

export function Hero({ cta }: { cta: 'web' | 'store' }) {
  // LinkedIn / thumbnail: the app on a scene, Bolt beside it, one line.
  const { u, w, h } = useLayout()
  return (
    <AbsoluteFill>
      <Cover dir="scene-aurora" blur={12 * u} dim={0.5} />
      <div style={{ position: 'absolute', left: w * 0.43, top: h * 0.14, width: w * 0.62, height: w * 0.62 / 1.6, borderRadius: 18 * u, overflow: 'hidden', transform: 'perspective(2000px) rotateY(-12deg) rotateX(4deg)', boxShadow: `0 ${40 * u}px ${110 * u}px rgba(0,0,0,.7), 0 0 0 ${1.5 * u}px rgba(255,236,210,.18)` }}>
        <Clip dir="scene-aurora" loop="hold" offset={15} style={{ width: '100%', height: '100%' }} />
      </div>
      <Pet id="bolt-air-guitar" size={h * 0.56} x={w * 0.5} y={h * 0.74} />
      <div style={{ position: 'absolute', left: w * 0.05, top: 0, bottom: 0, width: w * 0.34, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18 * u }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 * u }}><BrandMark size={70 * u} /><span style={{ fontFamily: DISPLAY, fontSize: 70 * u, color: INK }}>KALKI</span></div>
        <div style={{ fontFamily: DISPLAY, fontSize: 92 * u, lineHeight: 0.98, color: INK, textTransform: 'uppercase' }}>Your desktop,<br /><Sun>alive.</Sun></div>
        <div style={{ fontFamily: BODY, fontWeight: 560, fontSize: 30 * u, color: 'rgba(248,239,226,.85)' }}>{cta === 'store' ? 'Free on Microsoft Store · Windows 10 and 11' : 'Voice, notch, live scenes and pets for Windows. Free at getkalki.xyz'}</div>
      </div>
    </AbsoluteFill>
  )
}

/** Microsoft Store logo art: 2:3 poster, 1:1 box art, 16:9 super hero art (no text; the Store overlays its own). */
export function StoreArt({ kind }: { kind: 'poster' | 'box' | 'hero' }) {
  const { u, w, h } = useLayout()
  if (kind === 'hero') {
    return (
      <AbsoluteFill>
        <Cover dir="scene-synthwave" blur={22 * u} dim={0.25} />
        <Pet id="fox-dance" size={h * 0.5} x={w * 0.3} y={h * 0.42} />
        <Pet id="bolt-dance" size={h * 0.62} x={w * 0.5} y={h * 0.4} />
        <Pet id="bunny-dance" size={h * 0.5} x={w * 0.7} y={h * 0.42} />
      </AbsoluteFill>
    )
  }
  const poster = kind === 'poster'
  return (
    <AbsoluteFill>
      <Cover dir={poster ? 'scene-aurora' : 'scene-golden'} blur={16 * u} dim={0.42} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: poster ? h * 0.07 : h * 0.1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 26 * u }}>
        <BrandMark size={(poster ? 210 : 250) * u} />
        <div style={{ fontFamily: DISPLAY, fontSize: (poster ? 210 : 190) * u, lineHeight: 0.9, color: INK, letterSpacing: 2 * u }}>KALKI</div>
        {poster && <div style={{ fontFamily: DISPLAY, fontSize: 92 * u, color: INK, textTransform: 'uppercase' }}>Your desktop, <Sun>alive.</Sun></div>}
      </div>
      {poster
        ? <Pet id="bolt-dance" size={w * 0.95} x={w / 2} y={h * 0.72} />
        : <Pet id="bolt-dance" size={w * 0.42} x={w / 2} y={h * 0.79} />}
    </AbsoluteFill>
  )
}
