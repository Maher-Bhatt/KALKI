// The shots. Each one starts at frame 0 of its own <Sequence>; B = one beat (15 frames, 120 BPM).
import React from 'react'
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, Easing } from 'remotion'
import { B, BODY, BrandMark, Clip, Cover, CORAL, type Cta, DISPLAY, FPS, INK, Kicker, Line, Pet, Punch, Slam, Stage, Sun, SUN, SUN_SOFT, useLayout, usePulse, Window } from './kit'

export const SCENES: Array<[string, string, 'FREE' | 'PRO' | 'ULTRA', string]> = [
  ['campfire', 'Campfire Night', 'FREE', '#f59e42'], ['pookie', 'Pookie Pink', 'PRO', '#ff6fb5'], ['synthwave', 'Neon Drive', 'PRO', '#ff4fd8'],
  ['rain', 'Midnight Rain', 'PRO', '#38bdf8'], ['golden', 'Amber Horizon', 'PRO', '#fbbf24'], ['aurora', 'Northern Lights', 'ULTRA', '#5eead4'],
  ['space', 'Deep Space', 'ULTRA', '#a78bfa'], ['sakura', 'Sakura Dusk', 'ULTRA', '#ff8fab'], ['ocean', 'Bioluminescent Sea', 'ULTRA', '#2dd4bf'],
  ['matrix', 'Cyber Matrix', 'ULTRA', '#22c55e'], ['volcano', 'Obsidian Forge', 'ULTRA', '#ff5a5f'], ['blizzard', 'Frost Cabin', 'ULTRA', '#7dd3fc'],
]

const center = { alignItems: 'center', justifyContent: 'center' } as const

/* 1 ─ Hook: "YOUR PC IS BORING." one word per beat, then it glitches out. */
export function Hook() {
  const frame = useCurrentFrame()
  const { u, tall, w } = useLayout()
  const size = tall ? 250 : 220
  const g = frame >= 3 * B ? (frame - 3 * B) : -1
  const glitch = g >= 0 ? Math.sin(g * 9.1) * 22 * u : 0
  const out = g >= 0 ? interpolate(g, [8, 15], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1
  const words = (
    <div style={{ display: 'flex', flexDirection: tall ? 'column' : 'row', gap: tall ? 10 * u : 40 * u, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', maxWidth: w * 0.94 }}>
      <Slam at={0} size={size}>Your PC</Slam>
      <Slam at={B} size={size}>is</Slam>
      <Slam at={2 * B} size={size} color="#8d8680" from={3}>boring.</Slam>
    </div>
  )
  return (
    <AbsoluteFill style={{ background: '#050407' }}>
      <Cover dir="scene-campfire" blur={14 * u} dim={0.7} scale={1 + frame / 400} />
      <AbsoluteFill style={{ ...center, opacity: out, transform: `scale(${1 + Math.max(0, g) * 0.02})` }}>
        {g >= 0 && <AbsoluteFill style={{ ...center, transform: `translateX(${glitch}px)`, mixBlendMode: 'screen', opacity: 0.8 }}><div style={{ opacity: 0.7, color: '#ff2e63' }}>{words}</div></AbsoluteFill>}
        {g >= 0 && <AbsoluteFill style={{ ...center, transform: `translateX(${-glitch}px)`, mixBlendMode: 'screen', opacity: 0.7 }}><div style={{ color: '#2ee6ff' }}>{words}</div></AbsoluteFill>}
        <AbsoluteFill style={center}>{words}</AbsoluteFill>
      </AbsoluteFill>
      {g >= 0 && g < 12 && <AbsoluteFill style={{ background: `repeating-linear-gradient(0deg, rgba(255,255,255,.06) 0 ${2 * u}px, transparent ${2 * u}px ${6 * u}px)`, transform: `translateY(${(g * 37) % 40}px)` }} />}
    </AbsoluteFill>
  )
}

/* 2 ─ Reveal: "NOT ANYMORE." Bolt drops in shredding, scenes flip behind him on every beat. */
export function Reveal() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const beat = Math.min(3, Math.floor(frame / B))
  const bg = ['campfire', 'synthwave', 'pookie', 'aurora'][beat]
  const pet = tall ? w * 0.95 : h * 0.72
  return (
    <AbsoluteFill>
      <Punch key={bg} zoom={0.12} flash={0.6}><Cover dir={`scene-${bg}`} dim={0.15} fx={0.6} fy={0.55} /></Punch>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,4,8,.75) 0%, transparent 35%, transparent 60%, rgba(5,4,8,.85) 100%)' }} />
      <Pet id="bolt-air-guitar" size={pet} x={tall ? w / 2 : w * 0.68} y={tall ? h * 0.6 : h * 0.56} drop />
      <AbsoluteFill style={{ alignItems: tall ? 'center' : 'flex-start', justifyContent: tall ? 'flex-start' : 'center', paddingTop: tall ? h * 0.12 : 0, paddingLeft: tall ? 0 : w * 0.07 }}>
        {frame < 2 * B
          ? <Slam at={0} size={tall ? 190 : 170} glow="rgba(240,162,79,.5)">Not{'\n'}anymore.</Slam>
          : <div style={{ display: 'flex', flexDirection: 'column', alignItems: tall ? 'center' : 'flex-start', gap: 18 * u }}>
              <Kicker at={2 * B}>Meet</Kicker>
              <div style={{ display: 'flex', alignItems: 'center', gap: 28 * u }}>
                <div style={{ transform: `scale(${spring({ frame: frame - 2 * B, fps: FPS, config: { damping: 10, stiffness: 220 } })})` }}><BrandMark size={(tall ? 170 : 150) * u} /></div>
                <Slam at={2 * B} size={tall ? 230 : 210}><Sun>KALKI</Sun></Slam>
              </div>
              <Line at={2 * B + 6} size={tall ? 44 : 40} style={{ textAlign: tall ? 'center' : 'left' }}>The desktop assistant with a personality.</Line>
            </div>}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** The voice key: a big keycap that presses on the beat. */
export function Keycap({ size }: { size: number }) {
  const frame = useCurrentFrame()
  const down = frame % (2 * B) < B * 1.2 && frame > 3
  const press = down ? 1 : 0
  const glow = usePulse(2 * B, 10)
  return (
    <div style={{ width: size * 1.9, height: size, borderRadius: size * 0.2, position: 'relative', transform: `translateY(${press * size * 0.08}px)` }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: size * 0.2, background: '#1b1512', transform: `translateY(${size * (0.12 - press * 0.08)}px)`, boxShadow: `0 ${size * 0.3}px ${size * 0.6}px rgba(0,0,0,.7)` }} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: size * 0.2, background: down ? `linear-gradient(180deg, ${SUN_SOFT}, ${SUN})` : 'linear-gradient(180deg, #3a302a, #241d19)',
        border: `${size * 0.02}px solid rgba(255,236,210,.25)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: BODY, fontWeight: 800, fontSize: size * 0.26, letterSpacing: size * 0.02,
        color: down ? '#2a1606' : INK, boxShadow: down ? `0 0 ${size * 0.9 * (0.5 + glow)}px rgba(240,162,79,.8)` : 'none' }}>HOLD</div>
    </div>
  )
}

/** The notch pill (listening / speaking), cropped from the 2000x1120 capture. */
export function NotchPill({ dir, width, at = 0 }: { dir: string; width: number; at?: number }) {
  const frame = useCurrentFrame()
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 14, stiffness: 200 } })
  const crop = { x: 645, y: 0, w: 710, h: 110 }
  const k = width / crop.w
  return (
    <div style={{ width, height: crop.h * k, overflow: 'hidden', position: 'relative', transform: `translateY(${(1 - p) * -200}px) scale(${0.7 + 0.3 * p})`, opacity: p }}>
      <Clip dir={dir} n={45} ext="png" loop="pingpong" start={8} offset={12}style={{ position: 'absolute', left: -crop.x * k, top: -crop.y * k, width: 2000 * k, height: 1120 * k }} />
    </div>
  )
}

/* 3 ─ Voice: hold a key, talk (Hinglish too), it answers in the notch. */
export function Voice() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const speak = frame >= 5 * B
  const pillW = tall ? w : w * 0.62
  const typed = '“awaaz 40 kar do”'
  const chars = Math.floor(interpolate(frame - 4 * B, [0, 12], [0, typed.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))
  return (
    <AbsoluteFill>
      <Cover dir="scene-rain" blur={6 * u} dim={0.3} scale={1.05 + frame / 600} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: tall ? h * 0.07 : h * 0.03 }}>
        {frame >= B && <NotchPill key={speak ? 's' : 'l'} dir={speak ? 'notch-speak' : 'notch-listen'} width={pillW} at={speak ? 5 * B : B} />}
      </AbsoluteFill>
      <AbsoluteFill style={{ ...center, flexDirection: 'column', gap: 40 * u, paddingTop: tall ? h * 0.1 : h * 0.12 }}>
        <Keycap size={(tall ? 190 : 150) * u} />
        <div style={{ height: (tall ? 400 : 300) * u, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 * u }}>
          {frame < 2 * B && <Slam at={0} size={tall ? 170 : 150}>Hold a key.</Slam>}
          {frame >= 2 * B && frame < 4 * B && <Slam at={2 * B} size={tall ? 170 : 150}><Sun>Just talk.</Sun></Slam>}
          {frame >= 4 * B && frame < 6 * B && <>
            <div style={{ fontFamily: BODY, fontWeight: 700, fontStyle: 'italic', fontSize: (tall ? 84 : 70) * u, color: INK, textShadow: '0 4px 30px rgba(0,0,0,.6)' }}>{typed.slice(0, chars)}<span style={{ opacity: frame % 10 < 5 ? 1 : 0, color: SUN }}>|</span></div>
            <Line at={4 * B + 8} size={tall ? 40 : 36}>English · Hinglish · Hindi</Line>
          </>}
          {frame >= 6 * B && <Slam at={6 * B} size={tall ? 150 : 130}>It gets{'\n'}it <Sun>done.</Sun></Slam>}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/* 4 ─ Notch: "LOOK UP." the panel opens, then punch-zooms onto music, focus and quick modes. */
export function Notch() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  // Panel area inside the 2000x1120 capture.
  const panel = { x: 440, y: 0, w: 1120, h: 460 }
  const focus = [
    { at: 0, x: 0.5, y: 0.5, z: 1, label: '' },
    { at: 2 * B, x: 0.5, y: 0.27, z: 1.75, label: 'Music + live lyrics' },
    { at: 4 * B, x: 0.86, y: 0.27, z: 2.2, label: 'Focus timer' },
    { at: 6 * B, x: 0.21, y: 0.73, z: 2.1, label: 'One-tap modes' },
  ]
  const cur = [...focus].reverse().find((f) => frame >= f.at)!
  const prev = focus[Math.max(0, focus.indexOf(cur) - 1)]
  const p = spring({ frame: frame - cur.at, fps: FPS, config: { damping: 16, stiffness: 170 } })
  const fx = prev.x + (cur.x - prev.x) * p
  const fy = prev.y + (cur.y - prev.y) * p
  const z = prev.z + (cur.z - prev.z) * p
  const baseW = tall ? w * 0.96 : w * 0.62
  const k = (baseW / panel.w) * z
  const boxH = panel.h * (baseW / panel.w)
  const top = tall ? h * 0.34 : h * 0.3
  return (
    <AbsoluteFill>
      <Cover dir="scene-sakura" blur={8 * u} dim={0.25} scale={1.1} />
      <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.1 : h * 0.06 }}>
        {frame < 2 * B ? <Slam at={0} size={tall ? 200 : 160}>Look <Sun>up.</Sun></Slam> : <Slam key={cur.label} at={cur.at} size={tall ? 120 : 100} from={1.6}>{cur.label}</Slam>}
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: tall ? w * 0.02 : (w - baseW) / 2, top, width: tall ? w * 0.96 : baseW, height: boxH * 1.25, overflow: z > 1.05 ? 'hidden' : 'visible', borderRadius: 36 * u, boxShadow: z > 1.05 ? `0 0 0 ${2 * u}px rgba(255,236,210,.18), 0 ${40 * u}px ${100 * u}px rgba(0,0,0,.6)` : 'none', background: z > 1.05 ? 'rgba(10,7,6,.55)' : 'transparent' }}>
        <div style={{ position: 'absolute', left: baseW / 2 - fx * panel.w * k, top: boxH / 2 - fy * panel.h * k, width: 2000 * k, height: 1120 * k, transform: `translate(${-panel.x * k}px, 0)` }}>
          <Clip dir="notch-open" n={45} ext="png" loop={frame < 44 ? 'hold' : 'pingpong'} start={20} offset={frame < 44 ? 0 : -44} style={{ width: '100%', height: '100%', filter: 'drop-shadow(0 30px 60px rgba(0,0,0,.6))' }} />
        </div>
      </div>
      {frame < 2 * B && <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.2 : h * 0.12 }}><Line at={8} size={tall ? 44 : 38}>Music, timers and toggles at the top of your screen.</Line></AbsoluteFill>}
    </AbsoluteFill>
  )
}

/** Small plan tag. */
function Tag({ plan, color }: { plan: string; color: string }) {
  const { u } = useLayout()
  return <span style={{ fontFamily: BODY, fontWeight: 800, fontSize: 26 * u, letterSpacing: 4 * u, padding: `${8 * u}px ${18 * u}px`, borderRadius: 999, color: '#0b0908', background: color, boxShadow: `0 0 ${30 * u}px ${color}` }}>{plan}</span>
}

/* 5 ─ Themes: a different live scene on every beat, counting to 12. `step` = frames per scene. */
export function Scenes({ step = B, list = SCENES }: { step?: number; list?: typeof SCENES }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const i = Math.min(list.length - 1, Math.floor(frame / step))
  const [id, name, plan, color] = list[i]
  const local = frame - i * step
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateY(${-local * 0.6 * u}px)` }}>
        <Punch key={id} zoom={0.16} flash={0.45} drift={0.06} dur={step}><Cover dir={`scene-${id}`} fx={tall ? 0.62 : 0.55} fy={0.6} scale={tall ? 1 : 1.04} /></Punch>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,4,8,.78) 0%, transparent 30%, transparent 62%, rgba(5,4,8,.9) 100%)' }} />
      <AbsoluteFill style={{ alignItems: tall ? 'center' : 'flex-start', paddingTop: tall ? h * 0.07 : h * 0.05, paddingLeft: tall ? 0 : w * 0.04 }}>
        <Kicker at={0} color={color}>Live scenes</Kicker>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 330 : 170) * u, lineHeight: 1, color: INK, textShadow: `0 0 ${60 * u}px ${color}`, marginTop: 6 * u }}>
          <span style={{ color }}>{String(i + 1).padStart(2, '0')}</span><span style={{ opacity: 0.5, fontSize: '0.4em' }}> / 12</span>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.11 : h * 0.08, gap: 22 * u }}>
        <Slam key={id} at={i * step} size={tall ? 120 : 100} from={1.5}>{name}</Slam>
        <Tag plan={plan} color={color} />
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, bottom: 0, height: 8 * u, width: `${((i + local / step) / list.length) * 100}%`, background: color, boxShadow: `0 0 ${20 * u}px ${color}` }} />
      <div style={{ position: 'absolute', left: 0, top: 0 }} />
      {void w}
    </AbsoluteFill>
  )
}

const LINEUP = ['fox-dance', 'bolt-dance', 'cat-dance', 'dog-dance', 'bunny-dance', 'panda-dance']

/* 6 ─ Pets: the crew piles in one per beat, all dancing in sync. */
export function Pets({ step = B }: { step?: number }) {
  const frame = useCurrentFrame()
  const { u, tall, square, w, h } = useLayout()
  const cols = tall ? 2 : square ? 3 : 6
  const size = tall ? w * 0.52 : square ? w * 0.36 : w * 0.235
  const gridTop = tall ? h * 0.3 : square ? h * 0.3 : h * 0.33
  const rows = Math.ceil(6 / cols)
  const bounce = usePulse(B, 5)
  const last = 6 * step
  return (
    <AbsoluteFill>
      <Stage hue="violet" />
      <AbsoluteFill style={{ transform: `scale(${1 + bounce * 0.02})` }}>
        {LINEUP.map((id, k) => {
          const r = Math.floor(k / cols)
          const cc = k % cols
          const x = (w / cols) * (cc + 0.5)
          const y = gridTop + ((tall ? h * 0.62 : h * (square ? 0.66 : 0.5)) / rows) * (r + 0.5)
          return <Pet key={id} id={id} size={size} x={x} y={y} at={k * step} />
        })}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.08 : h * 0.07 }}>
        {frame < last ? <Slam at={0} size={tall ? 170 : 140}>It has <Sun>a pet.</Sun></Slam>
          : <Slam at={last} size={tall ? 140 : 120}>It dances{'\n'}to <Sun>your music.</Sun></Slam>}
      </AbsoluteFill>
      {void u}
    </AbsoluteFill>
  )
}

const MOMENTS: Array<[string, string, 'warm' | 'violet' | 'teal' | 'pink']> = [
  ['bolt-air-guitar', 'Shreds.', 'warm'], ['bunny-wave', 'Says hi.', 'pink'], ['cat-sleep', 'Naps when\nyou’re away.', 'teal'], ['dog-celebrate', 'Hypes you up.', 'violet'],
]

/* 7 ─ Pet moments: one per beat. */
export function Moments() {
  const frame = useCurrentFrame()
  const { tall, w, h } = useLayout()
  const i = Math.min(3, Math.floor(frame / B))
  const [id, text, hue] = MOMENTS[i]
  return (
    <AbsoluteFill>
      <Punch key={id} zoom={0.1} flash={0.35}>
        <Stage hue={hue} />
        <Pet id={id} size={tall ? w * 1.05 : h * 0.85} x={tall ? w / 2 : w * 0.66} y={tall ? h * 0.58 : h * 0.54} at={i * B} />
      </Punch>
      <AbsoluteFill style={{ alignItems: tall ? 'center' : 'flex-start', justifyContent: tall ? 'flex-start' : 'center', paddingTop: tall ? h * 0.12 : 0, paddingLeft: tall ? 0 : w * 0.08 }}>
        <Slam key={id} at={i * B} size={tall ? 170 : 150} style={{ textAlign: tall ? 'center' : 'left' }}>{text}</Slam>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

const PAGE_SCENE: Record<string, string> = { planner: 'golden', settings: 'blizzard', routines: 'aurora', music: 'synthwave', designs: 'sakura', 'system-security': 'matrix', chat: 'rain', 'kalki-ultra': 'pookie' }

export const PAGES: Array<[string, string, string]> = [
  ['planner', 'Planner', 'Tasks, notes and reminders'], ['settings', 'Settings', 'Make it yours'], ['routines', 'Routines', 'Actions on a schedule'],
  ['music', 'Music', 'Your player, built in'], ['system-security', 'Shield', 'Defender scans and link checks'], ['designs', 'Designs', 'Make posters and thumbnails'],
  ['chat', 'Chat', 'Type or talk'], ['kalki-ultra', 'Your plan', 'Free, Pro or Ultra'],
]

/* 8 ─ Everything else: a real page on every beat, the window swinging in 3D. */
export function Pages({ list = PAGES }: { list?: typeof PAGES }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const i = Math.min(list.length - 1, Math.floor(frame / B))
  const [id, title, sub] = list[i]
  const ww = tall ? w * 1.75 : w * 0.66
  const side = i % 2 ? 1 : -1
  return (
    <AbsoluteFill>
      <Cover dir={`scene-${PAGE_SCENE[id] ?? 'golden'}`} blur={8 * u} dim={0.2} />
      <Punch key={id} zoom={0.08} flash={0.3} drift={0.04}>
        <Window dir={`page-${id}`} n={36} loop="hold" width={ww} x={tall ? -ww * 0.17 + side * w * 0.04 : w * 0.3} y={tall ? h * 0.38 : h * 0.17} ry={side * -8} rx={4} at={i * B} />
      </Punch>
      <AbsoluteFill style={{ alignItems: tall ? 'center' : 'flex-start', justifyContent: tall ? 'flex-start' : 'center', paddingTop: tall ? h * 0.1 : 0, paddingLeft: tall ? 0 : w * 0.05 }}>
        <Kicker key={'k' + id} at={i * B}>{`${String(i + 1).padStart(2, '0')} · KALKI does`}</Kicker>
        <Slam key={id} at={i * B} size={tall ? 190 : 150} style={{ textAlign: tall ? 'center' : 'left' }}>{title}</Slam>
        <Line key={'l' + id} at={i * B + 3} size={tall ? 44 : 38} style={{ textAlign: tall ? 'center' : 'left', marginTop: 10 * u }}>{sub}</Line>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/* 9 ─ Outro: logo, line, call to action. */
export function Outro({ cta }: { cta: Cta }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const rise = spring({ frame, fps: FPS, config: { damping: 12, stiffness: 160 } })
  const ctaIn = spring({ frame: frame - 4 * B, fps: FPS, config: { damping: 12, stiffness: 200 } })
  const shine = interpolate((frame - 4 * B) % 45, [0, 30], [-40, 140], { extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill>
      <Cover dir="scene-golden" dim={0.25} scale={1.12 - frame / 2000} blur={3 * u} />
      <AbsoluteFill style={{ background: 'radial-gradient(60% 50% at 50% 45%, rgba(240,162,79,.25), transparent 70%)' }} />
      <Pet id="fox-dance" size={tall ? w * 0.62 : h * 0.5} x={tall ? w * 0.26 : w * 0.14} y={tall ? h * 0.83 : h * 0.72} at={B} />
      <Pet id="bunny-wave" size={tall ? w * 0.58 : h * 0.46} x={tall ? w * 0.76 : w * 0.87} y={tall ? h * 0.84 : h * 0.73} at={B + 4} />
      <AbsoluteFill style={{ ...center, flexDirection: 'column', gap: 26 * u, paddingBottom: tall ? h * 0.18 : h * 0.06 }}>
        <div style={{ transform: `scale(${rise}) rotate(${(1 - rise) * -20}deg)` }}><BrandMark size={(tall ? 220 : 170) * u} /></div>
        <Slam at={0} size={tall ? 260 : 210}><Sun>KALKI</Sun></Slam>
        {frame >= 2 * B && <Slam at={2 * B} size={tall ? 92 : 76} from={1.4}>Your desktop, alive.</Slam>}
        {frame >= 4 * B && (
          <div style={{ marginTop: 18 * u, transform: `scale(${ctaIn})`, position: 'relative', overflow: 'hidden', borderRadius: 999, padding: `${26 * u}px ${56 * u}px`, background: `linear-gradient(100deg, ${SUN_SOFT}, ${SUN} 50%, ${CORAL})`, boxShadow: `0 ${20 * u}px ${70 * u}px rgba(240,162,79,.45)` }}>
            <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: (tall ? 50 : 42) * u, color: '#1d1008', letterSpacing: 0.5 * u }}>
              {cta === 'store' ? 'Get it free on Microsoft Store' : 'Free for Windows · getkalki.xyz'}
            </div>
            <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(100deg, transparent ${shine - 20}%, rgba(255,255,255,.55) ${shine}%, transparent ${shine + 20}%)` }} />
          </div>
        )}
        {frame >= 4 * B + 6 && <Line at={4 * B + 6} size={tall ? 30 : 26} style={{ opacity: 0.75 }}>Windows 10 and 11 · Some scenes and pets need Pro or Ultra</Line>}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** For stills: a scene wall (6 or 12 tiles). */
export function SceneWall({ count = 6, cols = 3, width, height }: { count?: number; cols?: number; width?: number; height?: number }) {
  const l = useLayout()
  const u = l.u
  const w = width ?? l.w
  const h = height ?? l.h
  const list = SCENES.slice(0, count)
  const rows = Math.ceil(count / cols)
  const gap = 18 * u
  const tw = (w - gap * (cols + 1)) / cols
  const th = Math.min(tw / 1.6, (h - gap * (rows + 1)) / rows)
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${cols}, ${tw}px)`, gap, padding: gap, alignContent: 'center', justifyContent: 'center' }}>
      {list.map(([id, name, plan, color]) => (
        <div key={id} style={{ position: 'relative', width: tw, height: th, borderRadius: 18 * u, overflow: 'hidden', boxShadow: `0 ${20 * u}px ${50 * u}px rgba(0,0,0,.6), 0 0 0 ${1.5 * u}px rgba(255,236,210,.14)` }}>
          <Img src={staticFile(`scene-${id}/010.jpg`)} style={{ position: 'absolute', width: th * 1.6 * 1.25, height: th * 1.25, left: -th * 0.3, top: -th * 0.12, objectFit: 'cover' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent 55%, rgba(0,0,0,.75))' }} />
          <div style={{ position: 'absolute', left: 16 * u, bottom: 12 * u, fontFamily: BODY, fontWeight: 750, fontSize: 24 * u, color: INK }}>{name} <span style={{ color, fontSize: 18 * u, letterSpacing: 2 * u, marginLeft: 6 * u }}>{plan}</span></div>
        </div>
      ))}
    </div>
  )
}

export { Easing }
