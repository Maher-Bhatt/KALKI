// Building blocks for the KALKI reels: real captures (../captures), kinetic type, beat punches.
import '@fontsource/anton/400.css'
import '@fontsource-variable/inter/index.css'
import React, { type CSSProperties, type ReactNode } from 'react'
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion'

export const FPS = 30
/** One beat at 120 BPM, in frames. Every cut in the edit lands on this grid. */
export const B = 15
export const SUN = '#f0a24f'
export const SUN_SOFT = '#ffc98a'
export const CORAL = '#ff8f6b'
export const INK = '#f8efe2'
export const DISPLAY = 'Anton, Impact, sans-serif'
export const BODY = '"Inter Variable", "Segoe UI", sans-serif'

export type Cta = 'web' | 'store'

export function useLayout() {
  const { width: w, height: h } = useVideoConfig()
  const u = Math.min(w, h) / 1080
  return { w, h, u, tall: h > w * 1.2, wide: w > h * 1.2, square: !(h > w * 1.2) && !(w > h * 1.2) }
}

const pad = (i: number) => String(i).padStart(3, '0')

/** A captured frame sequence. `loop`: wrap, bounce back and forth, or hold the last frame. */
export function Clip({ dir, n = 30, ext = 'jpg', loop = 'pingpong', offset = 0, speed = 1, start = 0, style }: {
  dir: string; n?: number; ext?: 'jpg' | 'png'; loop?: 'wrap' | 'pingpong' | 'hold'; offset?: number; speed?: number; start?: number; style?: CSSProperties
}) {
  const f = Math.floor(useCurrentFrame() * speed + offset)
  const len = n - start
  let i: number
  if (loop === 'hold') i = Math.min(Math.max(f, 0), n - 1)
  else if (loop === 'wrap') i = start + (((f % len) + len) % len)
  else { const p = 2 * (len - 1); const m = ((f % p) + p) % p; i = start + (m < len ? m : p - m) }
  return <Img src={staticFile(`${dir}/${pad(i)}.${ext}`)} style={style} />
}

/** Spring in 0..1 starting at `at` frames. */
export function useIn(at = 0, cfg: { damping?: number; stiffness?: number; mass?: number } = {}) {
  const frame = useCurrentFrame()
  return spring({ frame: frame - at, fps: FPS, config: { damping: 14, stiffness: 180, mass: 0.7, ...cfg } })
}

/** Decays from 1 to 0 over the beat after each beat boundary (for punches and flashes). */
export function usePulse(every = B, sharp = 6) {
  const f = useCurrentFrame()
  return Math.exp(-(f % every) / sharp)
}

/** Big display words that slam in at `at` (frames): scale down from huge, unblur, small shake. */
export function Slam({ children, at = 0, size = 200, color = INK, style, from = 2.2, glow }: {
  children: ReactNode; at?: number; size?: number; color?: string; style?: CSSProperties; from?: number; glow?: string
}) {
  const frame = useCurrentFrame()
  const { u } = useLayout()
  if (frame < at) return null
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 13, stiffness: 260, mass: 0.6 } })
  const s = interpolate(p, [0, 1], [from, 1])
  const blur = interpolate(frame - at, [0, 5], [18, 0], { extrapolateRight: 'clamp' })
  const shake = frame - at < 8 ? Math.sin((frame - at) * 2.7) * (8 - (frame - at)) * 1.6 * u : 0
  return (
    <div style={{
      fontFamily: DISPLAY, fontSize: size * u, lineHeight: 0.92, color, textTransform: 'uppercase', letterSpacing: 0.5 * u,
      transform: `translate(${shake}px, ${-shake * 0.4}px) scale(${s})`, filter: `blur(${blur}px)`, opacity: Math.min(1, p * 1.6),
      textShadow: glow ? `0 0 ${40 * u}px ${glow}, 0 ${6 * u}px ${30 * u}px rgba(0,0,0,.55)` : `0 ${6 * u}px ${30 * u}px rgba(0,0,0,.55)`,
      whiteSpace: 'pre', textAlign: 'center', ...style,
    }}>{children}</div>
  )
}

/** Gradient text in the KALKI sun colours. */
export function Sun({ children }: { children: ReactNode }) {
  return <span style={{ background: `linear-gradient(100deg, ${SUN_SOFT} 0%, ${SUN} 45%, ${CORAL} 100%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent', textShadow: 'none', filter: 'drop-shadow(0 4px 18px rgba(240,162,79,.35))' }}>{children}</span>
}

/** Small caps label with a lit line, for section names. */
export function Kicker({ children, at = 0, color = SUN, style }: { children: ReactNode; at?: number; color?: string; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { u } = useLayout()
  const p = interpolate(frame - at, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 * u, fontFamily: BODY, fontWeight: 700, fontSize: 30 * u, letterSpacing: 6 * u, color, textTransform: 'uppercase', opacity: p, transform: `translateY(${(1 - p) * 20 * u}px)`, ...style }}>
      <span style={{ width: 46 * u * p, height: 3 * u, background: color, borderRadius: 3 * u, boxShadow: `0 0 ${14 * u}px ${color}` }} />
      {children}
    </div>
  )
}

/** Body copy line that rises in. */
export function Line({ children, at = 0, size = 40, style }: { children: ReactNode; at?: number; size?: number; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { u } = useLayout()
  const p = interpolate(frame - at, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  return <div style={{ fontFamily: BODY, fontWeight: 560, fontSize: size * u, color: 'rgba(248,239,226,.86)', opacity: p, transform: `translateY(${(1 - p) * 24 * u}px)`, textAlign: 'center', textShadow: '0 4px 24px rgba(0,0,0,.6)', ...style }}>{children}</div>
}

/** White flash + zoom punch at the start of a shot. */
export function Punch({ children, zoom = 0.14, flash = 0.55, drift = 0.05, dur }: { children: ReactNode; zoom?: number; flash?: number; drift?: number; dur?: number }) {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const d = dur ?? durationInFrames
  const p = spring({ frame, fps: FPS, config: { damping: 18, stiffness: 220, mass: 0.6 } })
  const s = 1 + zoom * (1 - p) + drift * (frame / Math.max(d, 1))
  const fl = interpolate(frame, [0, 5], [flash, 0], { extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${s})` }}>{children}</AbsoluteFill>
      {fl > 0 && <AbsoluteFill style={{ background: '#fff', opacity: fl, mixBlendMode: 'screen' }} />}
    </AbsoluteFill>
  )
}

/** A capture filling the frame (cover), focused on a point of the 1600x1000 app window. */
export function Cover({ dir, n = 30, ext = 'jpg', fx = 0.56, fy = 0.45, scale = 1, blur = 0, dim = 0, loop, style }: {
  dir: string; n?: number; ext?: 'jpg' | 'png'; fx?: number; fy?: number; scale?: number; blur?: number; dim?: number; loop?: 'wrap' | 'pingpong' | 'hold'; style?: CSSProperties
}) {
  const { w, h } = useLayout()
  const ar = 1.6
  const cw = Math.max(w, h * ar) * scale
  const ch = cw / ar
  const x = Math.min(0, Math.max(w - cw, w / 2 - fx * cw))
  const y = Math.min(0, Math.max(h - ch, h / 2 - fy * ch))
  return (
    <AbsoluteFill style={{ overflow: 'hidden', ...style }}>
      <Clip dir={dir} n={n} ext={ext} loop={loop} style={{ position: 'absolute', left: x, top: y, width: cw, height: ch, filter: `${blur ? `blur(${blur}px) ` : ''}saturate(1.35) contrast(1.06) brightness(1.08)` }} />
      {dim > 0 && <AbsoluteFill style={{ background: `rgba(6,4,10,${dim})` }} />}
    </AbsoluteFill>
  )
}

/** The real app window as a floating, slightly tilted device with a big soft shadow. */
export function Window({ dir, n = 30, width, x, y, rx = 0, ry = 0, rz = 0, at = 0, loop }: {
  dir: string; n?: number; width: number; x: number; y: number; rx?: number; ry?: number; rz?: number; at?: number; loop?: 'wrap' | 'pingpong' | 'hold'
}) {
  const frame = useCurrentFrame()
  const { u } = useLayout()
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 16, stiffness: 160, mass: 0.8 } })
  const sway = Math.sin(frame / 40) * 1.5
  return (
    <div style={{ position: 'absolute', left: x, top: y, width, height: width / 1.6, perspective: 2400 * u,
      transform: `translateY(${(1 - p) * 220 * u}px) scale(${0.9 + 0.1 * p})`, opacity: Math.min(1, p * 1.5) }}>
      <div style={{ width: '100%', height: '100%', borderRadius: 22 * u, overflow: 'hidden', transform: `rotateX(${rx}deg) rotateY(${ry + sway}deg) rotateZ(${rz}deg)`,
        boxShadow: `0 ${50 * u}px ${120 * u}px rgba(0,0,0,.7), 0 0 0 ${1.5 * u}px rgba(255,236,210,.16), 0 0 ${80 * u}px rgba(240,162,79,.12)` }}>
        <Clip dir={dir} n={n} loop={loop} style={{ width: '100%', height: '100%' }} />
      </div>
    </div>
  )
}

/** A dancing pet (transparent 960x960 capture, 60 frames). */
export function Pet({ id, size, x, y, at = 0, speed = 1, drop = false }: { id: string; size: number; x: number; y: number; at?: number; speed?: number; drop?: boolean }) {
  const frame = useCurrentFrame()
  if (frame < at) return null
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 9, stiffness: 200, mass: 0.7 } })
  const ty = drop ? (1 - p) * -900 : (1 - p) * 120
  const sq = drop ? 1 + Math.max(0, Math.sin(Math.min(1, (frame - at) / 14) * Math.PI)) * 0 : 1
  const pop = drop ? 1 : 0.4 + 0.6 * p
  return (
    <div style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, transform: `translateY(${ty}px) scale(${pop * sq})`, opacity: Math.min(1, p * 2) }}>
      <Clip dir={`pet-${id}`} n={60} ext="png" loop="wrap" speed={speed} offset={-at} style={{ width: '100%', height: '100%' }} />
    </div>
  )
}

/** The KALKI mark (same drawing as the app's BrandMark). */
export function BrandMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#120e0b" stroke="#3a312a" strokeWidth="1.2" />
      <path d="M 4.5 10 V 7 H 6.5 V 5 H 10" fill="none" stroke="#d5d7de" strokeWidth="1.2" strokeLinecap="square" />
      <path d="M 9 11 H 13 V 17 L 9 19 Z M 9 20.5 L 13 18.5 V 23 H 9 Z" fill="#f7f7f9" />
      <path d="M 18 11 H 22 L 14.8 18 H 11.2 Z M 14.5 17.5 L 18 17.5 L 22.5 23 H 18.5 L 13.5 18.5 Z" fill="#f7f7f9" />
      <g fill={SUN}><rect x="23" y="6" width="2" height="2" /><rect x="21" y="8" width="2" height="2" /><rect x="25" y="8" width="2" height="2" /><rect x="23" y="10" width="2" height="2" /></g>
    </svg>
  )
}

/** Film finish: vignette and fine grain over everything. */
export function Finish({ vignette = 0.55 }: { vignette?: number }) {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 46%, transparent 52%, rgba(0,0,0,${vignette}) 100%)` }} />
      <AbsoluteFill style={{ opacity: 0.07, mixBlendMode: 'overlay' }}>
        <svg width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 8} /></filter><rect width="100%" height="100%" filter="url(#g)" /></svg>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** Dark stage with warm and violet light, for type-led shots. */
export function Stage({ hue = 'warm', children }: { hue?: 'warm' | 'violet' | 'teal' | 'pink'; children?: ReactNode }) {
  const c = { warm: ['rgba(240,162,79,.30)', 'rgba(185,164,255,.14)'], violet: ['rgba(167,139,250,.32)', 'rgba(240,162,79,.12)'], teal: ['rgba(94,234,212,.24)', 'rgba(167,139,250,.14)'], pink: ['rgba(255,111,181,.30)', 'rgba(240,162,79,.14)'] }[hue]
  const frame = useCurrentFrame()
  const a = 50 + Math.sin(frame / 50) * 8
  return (
    <AbsoluteFill style={{ background: `radial-gradient(60% 45% at ${a}% 38%, ${c[0]}, transparent 70%), radial-gradient(50% 40% at ${100 - a}% 85%, ${c[1]}, transparent 70%), #07050a` }}>
      {children}
    </AbsoluteFill>
  )
}
