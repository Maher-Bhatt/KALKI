// Three more edits: POV listicle, "your desktop vs mine" vibe roulette, and "a day with KALKI".
import React, { type ReactNode } from 'react'
import { AbsoluteFill, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, Easing } from 'remotion'
import { B, BODY, BrandMark, Clip, Cover, CORAL, type Cta, DISPLAY, FPS, INK, Kicker, Line, Pet, Punch, Slam, Stage, Sun, SUN, SUN_SOFT, useLayout, usePulse } from './kit'
import { Keycap, NotchPill, SCENES } from './shots'

const center = { alignItems: 'center', justifyContent: 'center' } as const

/** A zoomed, framed crop of a real 1600x1000 app capture (fractions of the window), with an optional lit ring. */
export function Zoom({ dir, n = 36, x0, y0, x1, y1, width: wanted, at = 0, ring, loop = 'hold', maxH }: {
  dir: string; n?: number; x0: number; y0: number; x1: number; y1: number; width: number; at?: number; ring?: [number, number, number, number]; loop?: 'hold' | 'pingpong'; maxH?: number
}) {
  const natural = wanted * ((y1 - y0) / (x1 - x0)) * 0.625
  const width = maxH && natural > maxH ? wanted * maxH / natural : wanted
  const frame = useCurrentFrame()
  const { u } = useLayout()
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 16, stiffness: 170, mass: 0.7 } })
  const cw = x1 - x0
  const ch = y1 - y0
  const k = width / cw // px per window-fraction
  const height = ch * k * 0.625 // window is 1600x1000 -> y fraction scales by 0.625 of x
  const full = k // full window width in px
  const push = 1 + (frame - at) / 900
  const rp = interpolate(frame - at, [10, 22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  return (
    <div style={{ width, height, borderRadius: 26 * u, overflow: 'hidden', position: 'relative', opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 120 * u}px) scale(${0.92 + 0.08 * p})`,
      boxShadow: `0 ${40 * u}px ${110 * u}px rgba(0,0,0,.7), 0 0 0 ${2 * u}px rgba(255,236,210,.16), 0 0 ${80 * u}px rgba(240,162,79,.14)` }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width, height, transform: `scale(${push})`, transformOrigin: '50% 50%' }}>
        <Clip dir={dir} n={n} loop={loop} offset={-at} style={{ position: 'absolute', left: -x0 * full, top: -y0 * full * 0.625, width: full, height: full * 0.625 }} />
        {ring && (
          <div style={{ position: 'absolute', left: (ring[0] - x0) * full - 8 * u, top: (ring[1] - y0) * full * 0.625 - 8 * u, width: (ring[2] - ring[0]) * full + 16 * u, height: (ring[3] - ring[1]) * full * 0.625 + 16 * u,
            borderRadius: 18 * u, border: `${3 * u}px solid ${SUN}`, boxShadow: `0 0 ${40 * u * rp}px ${SUN}, inset 0 0 ${30 * u * rp}px rgba(240,162,79,.25)`, opacity: rp, transform: `scale(${1.15 - 0.15 * rp})` }} />
        )}
      </div>
    </div>
  )
}

/* ═════════════ A · "POV: your PC after one app" — 5 things, wait for #5 (56 beats) ═════════════ */

/** Hook: readable on frame 0. Bolt dancing on Neon Drive, the POV line, and the open loop. */
export function PovHook() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const pulse = usePulse(B, 6)
  return (
    <AbsoluteFill>
      <Cover dir="scene-synthwave" dim={0.2} fx={0.62} fy={0.62} scale={1.05 + frame / 900} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,4,8,.85) 0%, rgba(5,4,8,.2) 38%, transparent 60%, rgba(5,4,8,.75) 100%)' }} />
      <Pet id="bolt-dance" size={tall ? w * 0.9 : h * 0.75} x={tall ? w / 2 : w * 0.72} y={tall ? h * 0.66 : h * 0.58} />
      <div style={{ position: 'absolute', left: tall ? w * 0.06 : w * 0.06, right: tall ? w * 0.06 : w * 0.45, top: tall ? h * 0.08 : h * 0.16, display: 'flex', flexDirection: 'column', gap: 14 * u, alignItems: tall ? 'center' : 'flex-start', textAlign: tall ? 'center' : 'left' }}>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 150 : 130) * u, color: SUN, lineHeight: 1, transform: `scale(${1 + pulse * 0.04})`, textShadow: `0 0 ${40 * u}px rgba(240,162,79,.6)` }}>POV:</div>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 104 : 88) * u, color: INK, lineHeight: 0.98, textTransform: 'uppercase', textShadow: '0 6px 30px rgba(0,0,0,.6)' }}>Your PC after you<br />install one app</div>
        {frame >= 2 * B && <Line at={2 * B} size={tall ? 46 : 40} style={{ textAlign: tall ? 'center' : 'left', color: SUN_SOFT, fontWeight: 700 }}>5 things it does now. Wait for #5.</Line>}
      </div>
    </AbsoluteFill>
  )
}

/** Item frame: the number and title stay pinned at the top while the footage plays below. */
export function Item({ n, title, children, hue = 'warm', scene }: { n: number; title: ReactNode; children: ReactNode; hue?: 'warm' | 'violet' | 'teal' | 'pink'; scene?: string }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const p = spring({ frame, fps: FPS, config: { damping: 12, stiffness: 220, mass: 0.6 } })
  return (
    <AbsoluteFill>
      {scene ? <Cover dir={`scene-${scene}`} blur={8 * u} dim={0.35} scale={1.08} /> : <Stage hue={hue} />}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,4,8,.8) 0%, transparent 34%)' }} />
      {children}
      <div style={{ position: 'absolute', left: tall ? w * 0.06 : w * 0.05, top: tall ? h * 0.05 : h * 0.07, display: 'flex', alignItems: 'center', gap: 26 * u, transform: `translateX(${(1 - p) * -80 * u}px)`, opacity: p }}>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 200 : 170) * u, lineHeight: 0.85, color: SUN, textShadow: `0 0 ${50 * u}px rgba(240,162,79,.55)` }}>#{n}</div>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 82 : 74) * u, lineHeight: 0.95, color: INK, textTransform: 'uppercase', maxWidth: tall ? w * 0.62 : w * 0.5, textShadow: '0 6px 30px rgba(0,0,0,.6)' }}>{title}</div>
      </div>
    </AbsoluteFill>
  )
}

/** #1 voice: hold the key, the notch listens, then answers. */
export function VoiceBare({ sub = true }: { sub?: boolean }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const speak = frame >= 4 * B
  return (
    <>
      <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.3 : h * 0.36 }}>
        <NotchPill key={speak ? 's' : 'l'} dir={speak ? 'notch-speak' : 'notch-listen'} width={tall ? w * 1.0 : w * 0.62} at={speak ? 4 * B : 6} />
      </AbsoluteFill>
      <AbsoluteFill style={{ ...center, paddingTop: tall ? h * 0.2 : h * 0.3, flexDirection: 'column', gap: 40 * u }}>
        <Keycap size={(tall ? 180 : 140) * u} />
        {sub && <Line at={8} size={tall ? 46 : 40}>{speak ? 'It answers at the top of your screen.' : 'Hold your talk key and ask.'}</Line>}
      </AbsoluteFill>
    </>
  )
}

/** #2 the notch with music, zoomed onto the player. */
export function NotchMusic({ zoomAt = 2 * B }: { zoomAt?: number }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const panel = { x: 440, w: 1120, h: 460 }
  const p = spring({ frame: frame - zoomAt, fps: FPS, config: { damping: 16, stiffness: 160 } })
  const fx = 0.5
  const fy = 0.5 - 0.23 * p
  const z = 1 + 0.75 * p
  const baseW = tall ? w * 0.96 : w * 0.6
  const k = (baseW / panel.w) * z
  const boxH = panel.h * (baseW / panel.w)
  return (
    <>
      <div style={{ position: 'absolute', left: (w - baseW) / 2, top: tall ? h * 0.33 : h * 0.34, width: baseW, height: boxH * 1.2, overflow: p > 0.02 ? 'hidden' : 'visible', borderRadius: 34 * u, background: p > 0.02 ? 'rgba(10,7,6,.5)' : 'transparent', boxShadow: p > 0.02 ? `0 0 0 ${2 * u}px rgba(255,236,210,.18)` : 'none' }}>
        <div style={{ position: 'absolute', left: baseW / 2 - fx * panel.w * k - panel.x * k, top: (boxH * 1.2) / 2 - fy * panel.h * k, width: 2000 * k, height: 1120 * k }}>
          <Clip dir="notch-open" n={45} ext="png" loop={frame < 44 ? 'hold' : 'pingpong'} start={20} offset={frame < 44 ? 0 : -44} style={{ width: '100%', height: '100%' }} />
        </div>
      </div>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.16 : h * 0.1 }}>
        <Line at={6} size={tall ? 46 : 40}>{frame < zoomAt ? 'Move your mouse to the top. It opens.' : 'Now playing, with live lyrics.'}</Line>
      </AbsoluteFill>
    </>
  )
}

/** #3 the scenes, fast: one every `step` frames, number and name only. */
export function SceneFlip({ step = 10, label = true }: { step?: number; label?: boolean }) {
  const frame = useCurrentFrame()
  const { u, tall, h } = useLayout()
  const i = Math.min(11, Math.floor(frame / step))
  const [id, name, plan, color] = SCENES[i]
  return (
    <AbsoluteFill>
      <Punch key={id} zoom={0.1} flash={0.35} drift={0.04} dur={step}><Cover dir={`scene-${id}`} fx={0.62} fy={0.6} /></Punch>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, transparent 55%, rgba(5,4,8,.9) 100%)' }} />
      {label && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.1 : h * 0.08, gap: 14 * u }}>
          <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 110 : 90) * u, color: INK, textTransform: 'uppercase', textShadow: `0 0 ${40 * u}px ${color}` }}>{name}</div>
          <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: 26 * u, letterSpacing: 4 * u, padding: `${8 * u}px ${18 * u}px`, borderRadius: 999, background: color, color: '#0b0908' }}>{plan}</div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

const PLANNER_TALL = { x0: 0.29, y0: 0.05, x1: 0.62, y1: 0.47 }
const PLANNER_WIDE = { x0: 0.29, y0: 0.06, x1: 0.86, y1: 0.52 }
const SHIELD_TALL = { x0: 0.27, y0: 0.6, x1: 0.68, y1: 0.8 }
const SHIELD_WIDE = { x0: 0.26, y0: 0.2, x1: 0.88, y1: 0.78 }
const HOME_TALL = { x0: 0.28, y0: 0.31, x1: 0.72, y1: 0.51 }
const HOME_WIDE = { x0: 0.27, y0: 0.3, x1: 0.87, y1: 0.52 }

/** #4 planner then Shield, real pages zoomed in. */
export function PlanAndShield() {
  const frame = useCurrentFrame()
  const { tall, w, h } = useLayout()
  const shield = frame >= 4 * B
  const width = tall ? w * 0.94 : w * 0.62
  return (
    <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.3 : h * 0.3 }}>
      {!shield
        ? <Zoom key="p" dir="page-planner" {...(tall ? PLANNER_TALL : PLANNER_WIDE)} width={width} ring={[0.3, 0.355, 0.6, 0.44]} />
        : <Zoom key="s" dir="page-shield-links" {...(tall ? SHIELD_TALL : SHIELD_WIDE)} width={width} at={4 * B} ring={[0.475, 0.645, 0.67, 0.76]} />}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.14 : h * 0.08 }}>
        <Line key={shield ? 's' : 'p'} at={shield ? 4 * B + 6 : 6} size={tall ? 46 : 40}>{shield ? 'Checks shady links before you open them.' : 'Your tasks, from one sentence.'}</Line>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** The open loop before #5: drums drop, the number throbs. */
export function Tease() {
  const frame = useCurrentFrame()
  const { u, tall } = useLayout()
  const s = 1 + Math.sin(frame / 3) * 0.03 + frame / 200
  return (
    <AbsoluteFill style={{ background: '#050407', ...center, flexDirection: 'column', gap: 20 * u }}>
      <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 420 : 320) * u, color: SUN, transform: `scale(${s})`, textShadow: `0 0 ${80 * u}px rgba(240,162,79,.6)` }}>#5</div>
      <Line at={8} size={tall ? 52 : 44}>is the best part.</Line>
    </AbsoluteFill>
  )
}

/** The end: question for the comments, and the loop back to the first frame. */
export function CommentCta({ cta, question = 'Which pet are you?', hint = 'Fox, Bolt, cat, dog, bunny or panda. Tell me below.' }: { cta: Cta; question?: string; hint?: string }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  return (
    <AbsoluteFill>
      <Cover dir="scene-synthwave" dim={0.35} fx={0.62} fy={0.62} />
      <Pet id="bolt-dance" size={tall ? w * 0.9 : h * 0.75} x={tall ? w / 2 : w * 0.72} y={tall ? h * 0.66 : h * 0.58} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,4,8,.88) 0%, rgba(5,4,8,.3) 40%, transparent 60%)' }} />
      <div style={{ position: 'absolute', left: w * 0.06, right: tall ? w * 0.06 : w * 0.45, top: tall ? h * 0.07 : h * 0.14, display: 'flex', flexDirection: 'column', gap: 18 * u, alignItems: tall ? 'center' : 'flex-start', textAlign: tall ? 'center' : 'left' }}>
        <Slam at={0} size={tall ? 120 : 100} from={1.5} style={{ textAlign: tall ? 'center' : 'left' }}>{question}</Slam>
        <Line at={6} size={tall ? 42 : 36} style={{ textAlign: tall ? 'center' : 'left' }}>{hint}</Line>
        {frame >= 10 && (
          <div style={{ marginTop: 10 * u, display: 'flex', alignItems: 'center', gap: 16 * u, opacity: interpolate(frame, [10, 18], [0, 1], { extrapolateRight: 'clamp' }) }}>
            <BrandMark size={64 * u} />
            <span style={{ fontFamily: BODY, fontWeight: 800, fontSize: (tall ? 38 : 32) * u, color: INK }}>{cta === 'store' ? 'KALKI · free on Microsoft Store' : 'KALKI · free at getkalki.xyz'}</span>
          </div>
        )}
      </div>
    </AbsoluteFill>
  )
}

/* ═════════════ B · "Your desktop vs mine" → stop on your vibe (48 beats) ═════════════ */

/** A plain, generic grey desktop (no real OS artwork). */
function PlainDesktop({ width, height }: { width: number; height: number }) {
  const { u } = useLayout()
  return (
    <div style={{ width, height, position: 'relative', background: 'linear-gradient(160deg, #5b6470, #3d434c)', overflow: 'hidden', filter: 'saturate(.4)' }}>
      {[0, 1, 2, 3].map((i) => <div key={i} style={{ position: 'absolute', left: 24 * u, top: 24 * u + i * 92 * u, width: 56 * u, height: 56 * u, borderRadius: 10 * u, background: 'rgba(255,255,255,.18)' }} />)}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 54 * u, background: 'rgba(30,32,36,.85)' }} />
    </div>
  )
}

export function VsHook() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const half = tall ? { w, h: h / 2 } : { w: w / 2, h }
  const reveal = interpolate(frame, [4, 14], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  const label = (t: string, c: string) => <div style={{ position: 'absolute', left: 28 * u, top: 24 * u, fontFamily: DISPLAY, fontSize: (tall ? 92 : 80) * u, color: c, textTransform: 'uppercase', textShadow: '0 4px 24px rgba(0,0,0,.6)' }}>{t}</div>
  return (
    <AbsoluteFill style={{ flexDirection: tall ? 'column' : 'row' }}>
      <div style={{ position: 'relative', width: half.w, height: half.h, overflow: 'hidden' }}>
        <PlainDesktop width={half.w} height={half.h} />
        {label('Your desktop', '#d7d7d7')}
      </div>
      <div style={{ position: 'relative', width: half.w, height: half.h, overflow: 'hidden', clipPath: tall ? `inset(0 ${(1 - reveal) * 100}% 0 0)` : `inset(${(1 - reveal) * 100}% 0 0 0)` }}>
        <div style={{ position: 'absolute', inset: 0 }}><Cover dir="scene-aurora" fx={0.62} fy={0.6} /></div>
        <Pet id="bolt-walk" size={half.h * 0.55} x={((frame * 6) % (half.w + 300)) - 150} y={half.h * 0.78} />
        {label('Mine', SUN)}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: tall ? h / 2 - 3 * u : 0, bottom: tall ? undefined : 0, height: tall ? 6 * u : undefined, width: tall ? undefined : 6 * u, marginLeft: tall ? 0 : w / 2 - 3 * u, background: SUN, boxShadow: `0 0 ${30 * u}px ${SUN}` }} />
      {frame >= 4 * B && (
        <AbsoluteFill style={center}>
          <div style={{ padding: `${26 * u}px ${44 * u}px`, borderRadius: 30 * u, background: 'rgba(8,6,10,.78)', boxShadow: `0 0 0 ${2 * u}px rgba(240,162,79,.4)` }}>
            <Slam at={4 * B} size={tall ? 110 : 96} from={1.5}>Want the <Sun>glow-up?</Sun></Slam>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

/** Roulette: scenes spin every `tick` frames with their number; the viewer pauses on one. */
export function Spin({ tick = 5 }: { tick?: number }) {
  const frame = useCurrentFrame()
  const { u, tall, h } = useLayout()
  const i = Math.floor(frame / tick) % 12
  const [id, , , color] = SCENES[i]
  return (
    <AbsoluteFill>
      <Cover key={id} dir={`scene-${id}`} fx={0.62} fy={0.6} />
      <AbsoluteFill style={{ background: 'rgba(5,4,8,.25)' }} />
      <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.08 : h * 0.06 }}>
        <Slam at={0} size={tall ? 140 : 110} from={1.4} glow="rgba(0,0,0,.6)">Pause on{'\n'}your vibe</Slam>
      </AbsoluteFill>
      <AbsoluteFill style={center}>
        <div style={{ fontFamily: DISPLAY, fontSize: (tall ? 520 : 380) * u, color: INK, lineHeight: 1, textShadow: `0 0 ${70 * u}px ${color}, 0 10px 40px rgba(0,0,0,.6)` }}>{i + 1}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** All twelve on one wall with their numbers, and the comment prompt. */
export function NumberWall() {
  const { u, tall, w, h } = useLayout()
  const frame = useCurrentFrame()
  const cols = tall ? 3 : 4
  const rows = 12 / cols
  const gap = 14 * u
  const top = tall ? h * 0.25 : h * 0.24
  const tw = (w * 0.94 - gap * (cols - 1)) / cols
  const th = Math.min(tw / 1.25, (h * (tall ? 0.66 : 0.72) - gap * (rows - 1)) / rows)
  return (
    <AbsoluteFill style={{ background: '#07050a' }}>
      <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.07 : h * 0.05 }}>
        <Slam at={0} size={tall ? 96 : 80} from={1.4}>Got yours? <Sun>Comment it.</Sun></Slam>
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: w * 0.03, top, display: 'grid', gridTemplateColumns: `repeat(${cols}, ${tw}px)`, gap }}>
        {SCENES.map(([id, name, , color], i) => {
          const p = spring({ frame: frame - i, fps: FPS, config: { damping: 14, stiffness: 220 } })
          return (
            <div key={id} style={{ position: 'relative', width: tw, height: th, borderRadius: 16 * u, overflow: 'hidden', transform: `scale(${0.6 + 0.4 * p})`, opacity: p, boxShadow: `0 0 0 ${1.5 * u}px rgba(255,236,210,.16)` }}>
              <Img src={staticFile(`scene-${id}/010.jpg`)} style={{ position: 'absolute', height: '100%', left: -th * 0.55, top: 0 }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.1), rgba(0,0,0,.7))' }} />
              <div style={{ position: 'absolute', left: 12 * u, top: 4 * u, fontFamily: DISPLAY, fontSize: 64 * u, color: INK, textShadow: `0 0 ${24 * u}px ${color}` }}>{i + 1}</div>
              <div style={{ position: 'absolute', left: 12 * u, bottom: 10 * u, fontFamily: BODY, fontWeight: 750, fontSize: 20 * u, color: INK }}>{name}</div>
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

const PET_PICKS = [['fox-dance', 'Fox'], ['bolt-dance', 'Bolt'], ['cat-dance', 'Cat'], ['dog-dance', 'Dog'], ['bunny-dance', 'Bunny'], ['panda-dance', 'Panda']]

/** Now pick a pet: one per beat, numbered A–F. */
export function PetPick() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const cols = tall ? 2 : 6
  const size = tall ? w * 0.46 : w * 0.2
  const rows = 6 / cols
  return (
    <AbsoluteFill>
      <Stage hue="pink" />
      <AbsoluteFill style={{ alignItems: 'center', paddingTop: tall ? h * 0.06 : h * 0.06 }}>
        <Slam at={0} size={tall ? 120 : 100} from={1.4}>Now pick <Sun>a pet.</Sun></Slam>
      </AbsoluteFill>
      {PET_PICKS.map(([id, name], k) => {
        const x = (w / cols) * ((k % cols) + 0.5)
        const y = (tall ? h * 0.27 : h * 0.4) + ((tall ? h * 0.66 : h * 0.45) / rows) * (Math.floor(k / cols) + 0.5)
        const show = frame >= k * B * 0.75
        return (
          <React.Fragment key={id}>
            <Pet id={id} size={size} x={x} y={y} at={Math.round(k * B * 0.75)} />
            {show && <div style={{ position: 'absolute', left: x - size * 0.45, top: y - size * 0.48, fontFamily: DISPLAY, fontSize: 64 * u, color: SUN, textShadow: '0 4px 20px rgba(0,0,0,.6)' }}>{String.fromCharCode(65 + k)}</div>}
            {show && <div style={{ position: 'absolute', left: x - 120 * u, width: 240 * u, top: y + size * 0.4, textAlign: 'center', fontFamily: BODY, fontWeight: 800, fontSize: 28 * u, color: INK }}>{name}</div>}
          </React.Fragment>
        )
      })}
      {frame >= 6 * B && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.03 : h * 0.04 }}>
          <div style={{ padding: `${18 * u}px ${36 * u}px`, borderRadius: 999, background: 'rgba(8,6,10,.8)', boxShadow: `0 0 0 ${2 * u}px ${SUN}` }}>
            <Line at={6 * B} size={tall ? 44 : 38} style={{ color: INK, fontWeight: 800 }}>Comment your combo: like “7 + B”</Line>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

/* ═════════════ C · "A day with KALKI": how it actually helps (110 beats, 55 s) ═════════════ */

/** Hook: the question that makes it personal, then the promise. */
export function DayHook() {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  return (
    <AbsoluteFill>
      <Cover dir="scene-rain" blur={10 * u} dim={0.6} scale={1.06 + frame / 600} />
      <AbsoluteFill style={{ ...center, flexDirection: 'column', gap: 30 * u, padding: `0 ${w * 0.07}px` }}>
        {frame < 4 * B ? (
          <>
            <Slam at={0} size={tall ? 116 : 100} from={1.3}>Your PC can do{'\n'}a lot.</Slam>
            {frame >= 2 * B && <Slam at={2 * B} size={tall ? 116 : 100} from={1.3}>So why are <Sun>you</Sun>{'\n'}doing everything?</Slam>}
          </>
        ) : (
          <>
            <Kicker at={4 * B}>A day with KALKI</Kicker>
            <Slam at={4 * B} size={tall ? 150 : 130} from={1.4}>Let it <Sun>help.</Sun></Slam>
            <Line at={4 * B + 8} size={tall ? 44 : 38}>Seven moments. All real. All on your PC.</Line>
          </>
        )}
      </AbsoluteFill>
      {void h}
    </AbsoluteFill>
  )
}

type Moment = { time: string; problem: string; say?: string; win: string; scene: string; visual: ReactNode }

/** One moment of the day: the clock, the problem, what you say, the real screen, what you got back. */
export function DayMoment({ m }: { m: Moment }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const sayAt = 2 * B
  const winAt = 8 * B
  return (
    <AbsoluteFill>
      <Cover dir={`scene-${m.scene}`} blur={8 * u} dim={0.4} scale={1.08 + frame / 1200} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(5,4,8,.85) 0%, rgba(5,4,8,.2) 30%, rgba(5,4,8,.2) 70%, rgba(5,4,8,.88) 100%)' }} />
      <div style={{ position: 'absolute', left: w * 0.06, right: w * 0.06, top: tall ? h * 0.05 : h * 0.06, display: 'flex', flexDirection: 'column', gap: 12 * u, alignItems: tall ? 'flex-start' : 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 * u }}>
          <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: (tall ? 40 : 34) * u, color: '#0b0908', background: SUN, padding: `${6 * u}px ${18 * u}px`, borderRadius: 999, boxShadow: `0 0 ${30 * u}px rgba(240,162,79,.5)` }}>{m.time}</div>
        </div>
        <Line at={4} size={tall ? 54 : 46} style={{ textAlign: 'left', color: INK, fontWeight: 650 }}>{m.problem}</Line>
        {m.say && frame >= sayAt && (
          <div style={{ fontFamily: BODY, fontWeight: 800, fontStyle: 'italic', fontSize: (tall ? 62 : 54) * u, color: SUN_SOFT, opacity: interpolate(frame - sayAt, [0, 6], [0, 1], { extrapolateRight: 'clamp' }), textShadow: '0 4px 24px rgba(0,0,0,.6)' }}>
            {m.say.slice(0, Math.floor(interpolate(frame - sayAt, [0, 14], [0, m.say.length], { extrapolateRight: 'clamp' })))}
          </div>
        )}
      </div>
      {m.visual}
      {frame >= winAt && (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-end', paddingBottom: tall ? h * 0.06 : h * 0.07 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 * u, padding: `${18 * u}px ${34 * u}px`, borderRadius: 24 * u, background: 'rgba(10,8,6,.82)', boxShadow: `0 0 0 ${2 * u}px rgba(143,207,159,.5), 0 ${20 * u}px ${60 * u}px rgba(0,0,0,.5)`,
            transform: `translateY(${(1 - spring({ frame: frame - winAt, fps: FPS, config: { damping: 14, stiffness: 200 } })) * 80 * u}px)` }}>
            <span style={{ fontFamily: BODY, fontWeight: 900, fontSize: (tall ? 44 : 38) * u, color: '#8fcf9f' }}>✓</span>
            <span style={{ fontFamily: BODY, fontWeight: 750, fontSize: (tall ? 42 : 36) * u, color: INK }}>{m.win}</span>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

/** Visual slot for moments: the real UI in the middle band. */
export function Band({ children, at = 3 * B }: { children: ReactNode; at?: number }) {
  const frame = useCurrentFrame()
  const { tall, h } = useLayout()
  if (frame < at) return null
  return <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingTop: tall ? h * 0.06 : h * 0.12 }}>{children}</AbsoluteFill>
}

export function useMoments(): Moment[] {
  const { tall, w, h } = useLayout()
  const width = tall ? w * 0.94 : w * 0.56
  const maxH = h * (tall ? 0.46 : 0.56)
  return [
    { time: '8:00 AM', problem: 'Woke up late. What’s even on today?', say: '“Brief me.”', scene: 'golden', win: 'Your day in one look.',
      visual: <Band><Zoom dir="scene-golden" n={30} loop="pingpong" {...(tall ? HOME_TALL : HOME_WIDE)} width={width} maxH={maxH} at={3 * B} ring={tall ? [0.28, 0.375, 0.71, 0.495] : [0.28, 0.375, 0.86, 0.495]} /></Band> },
    { time: '9:30 AM', problem: 'Exam in two days. Phone won’t stop buzzing.', say: '“Focus for 25 minutes.”', scene: 'blizzard', win: 'Do Not Disturb on. Timer at the top of your screen.',
      visual: <Band><Zoom dir="scene-blizzard" n={30} loop="pingpong" x0={0.27} y0={0.355} x1={tall ? 0.5 : 0.62} y1={0.51} width={width} maxH={maxH} at={3 * B} ring={[0.285, 0.375, 0.425, 0.495]} /></Band> },
    { time: '11:00 AM', problem: 'Ten things to remember. Zero memory left.', say: '“Remind me to call Riya.”', scene: 'sakura', win: 'Tasks and reminders from one sentence.',
      visual: <Band><Zoom dir="page-planner" {...(tall ? PLANNER_TALL : PLANNER_WIDE)} width={width} maxH={maxH} at={3 * B} ring={[0.3, 0.395, tall ? 0.6 : 0.85, 0.44]} /></Band> },
    { time: '1:30 PM', problem: 'A “friend” sends you a weird link.', say: '“Is this link safe?”', scene: 'matrix', win: 'Checked before you click.',
      visual: <Band><Zoom dir="page-shield-links" {...(tall ? SHIELD_TALL : SHIELD_WIDE)} width={width} maxH={maxH} at={3 * B} ring={[0.475, 0.645, 0.67, 0.76]} /></Band> },
    { time: '4:00 PM', problem: 'Heading out. Hands full.', say: '“What’s the weather?”', scene: 'rain', win: 'It answers out loud. No typing.',
      visual: <Band at={2 * B}><VoiceBare sub={false} /></Band> },
    { time: '7:00 PM', problem: 'Long day. Need a reset.', scene: 'synthwave', win: 'Your music, your scene, and a pet that vibes along.',
      visual: <Band at={2 * B}><NotchMusic zoomAt={4 * B} /><Pet id="fox-dance" size={tall ? w * 0.5 : h * 0.45} x={tall ? w * 0.72 : w * 0.86} y={tall ? h * 0.72 : h * 0.7} at={2 * B} /></Band> },
    { time: '11:30 PM', problem: 'You finally step away.', scene: 'campfire', win: 'Your pet naps. Your PC stays calm.',
      visual: <Band at={2 * B}><Pet id="cat-sleep" size={tall ? w * 0.95 : h * 0.8} x={w / 2} y={tall ? h * 0.55 : h * 0.55} at={2 * B} /></Band> },
  ]
}

export function DayMoments() {
  const moments = useMoments()
  const frame = useCurrentFrame()
  const i = Math.min(moments.length - 1, Math.floor(frame / (12 * B)))
  const local = frame - i * 12 * B
  return (
    <AbsoluteFill>
      <SeqShift by={i * 12 * B}><DayMoment key={i} m={moments[i]} /></SeqShift>
      {local < 6 && <AbsoluteFill style={{ background: '#fff', opacity: 0.35 * (1 - local / 6), mixBlendMode: 'screen' }} />}
    </AbsoluteFill>
  )
}

/** Shifts the frame for children (a tiny local Sequence). */
function SeqShift({ by, children }: { by: number; children: ReactNode }) {
  return <Sequence from={by} layout="none">{children}</Sequence>
}

/** End of the day film: the promise, then logo and call to action. */
export function DayOutro({ cta }: { cta: Cta }) {
  const frame = useCurrentFrame()
  const { u, tall, w, h } = useLayout()
  const logoAt = 4 * B
  const p = spring({ frame: frame - logoAt, fps: FPS, config: { damping: 12, stiffness: 160 } })
  return (
    <AbsoluteFill>
      <Cover dir="scene-golden" dim={0.35} scale={1.12 - frame / 2400} blur={3 * u} />
      <AbsoluteFill style={{ ...center, flexDirection: 'column', gap: 22 * u, padding: `0 ${w * 0.07}px` }}>
        {frame < logoAt ? (
          <>
            <Slam at={0} size={tall ? 100 : 86} from={1.3}>KALKI doesn’t add{'\n'}to your day.</Slam>
            {frame >= 2 * B && <Slam at={2 * B} size={tall ? 100 : 86} from={1.3}>It takes things <Sun>off it.</Sun></Slam>}
          </>
        ) : (
          <>
            <div style={{ transform: `scale(${p})` }}><BrandMark size={(tall ? 200 : 160) * u} /></div>
            <Slam at={logoAt} size={tall ? 230 : 190}><Sun>KALKI</Sun></Slam>
            <Line at={logoAt + 6} size={tall ? 46 : 40}>Your desktop assistant for Windows 10 and 11.</Line>
            {frame >= logoAt + 14 && (
              <div style={{ marginTop: 14 * u, borderRadius: 999, padding: `${24 * u}px ${52 * u}px`, background: `linear-gradient(100deg, ${SUN_SOFT}, ${SUN} 50%, ${CORAL})`, boxShadow: `0 ${20 * u}px ${70 * u}px rgba(240,162,79,.45)`, transform: `scale(${spring({ frame: frame - logoAt - 14, fps: FPS, config: { damping: 12, stiffness: 200 } })})` }}>
                <span style={{ fontFamily: BODY, fontWeight: 800, fontSize: (tall ? 46 : 40) * u, color: '#1d1008' }}>{cta === 'store' ? 'Get it free on Microsoft Store' : 'Try it free · getkalki.xyz'}</span>
              </div>
            )}
            {frame >= logoAt + 20 && <Line at={logoAt + 20} size={tall ? 28 : 24} style={{ opacity: 0.75 }}>Some scenes and pets need Pro or Ultra</Line>}
          </>
        )}
      </AbsoluteFill>
      {void h}
    </AbsoluteFill>
  )
}
