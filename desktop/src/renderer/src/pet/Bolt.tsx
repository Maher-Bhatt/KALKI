/**
 * Bolt — KALKI's original desktop robot. Flat 2D cartoon with bold outlines, drawn in SVG and
 * animated by a small procedural rig: every pose is a function of time that returns joint
 * targets, and the rig eases between them so pose changes never pop. Secondary motion
 * (antenna spring, blinks, wandering gaze, squash on landing) is layered on top.
 *
 * Performance: one requestAnimationFrame loop at ~30 fps writing transforms straight to SVG
 * nodes (no React re-render per frame), and it stops completely while `paused`.
 */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { Pose } from './Mascot'
import './pet.css'
import { Trails } from './Trails'
import { blinkHeight, dancePhase, idleGesture } from '../../../shared/companionMotion'
import { Garment, looks, Portrait } from '../../../shared/Couture'
import { defaultOutfit, hoodieOf, speciesOf, type HoodieColor, type PetOutfit, type PetSpecies } from '../../../shared/pets.ts'

type Expr =
  | 'normal' | 'happy' | 'angry' | 'sleep' | 'sleepy' | 'wide' | 'sad' | 'loading' | 'dizzy'
  | 'star' | 'focus' | 'smug' | 'heart' | 'boot' | 'closed'
type MouthKind = 'smile' | 'flat' | 'o' | 'smirk' | 'frown' | 'grin' | 'talk' | 'none'
type Prop =
  | 'headphones' | 'notes' | 'zzz' | 'mug' | 'stool' | 'cloth' | 'laptop' | 'lens' | 'guitar'
  | 'popcorn' | 'steam' | 'bigSteam' | 'confetti' | 'portal' | 'lines' | 'question' | 'bang' | 'watch'

/** Joint targets. Arm/leg angles are "outward" degrees: 0 hangs down, 180 points straight up. */
interface Rig {
  bx: number; by: number; brot: number; sq: number
  hy: number; hrot: number
  al: number; ar: number
  ll: number; lr: number; liftL: number; liftR: number
  gx: number; gy: number
  ant: number; scale: number; spin: number; alpha: number
}
const REST: Rig = {
  bx: 0, by: 0, brot: 0, sq: 1, hy: 0, hrot: 0, al: 8, ar: 8, ll: 4, lr: 4, liftL: 0, liftR: 0,
  gx: 0, gy: 0, ant: 0, scale: 1, spin: 1, alpha: 1,
}
const KEYS = Object.keys(REST) as (keyof Rig)[]
/** Poses that settle into slow breathing or swaying; drawn at a lower frame rate once settled. */
const CALM_POSES = new Set<Pose>(['idle', 'listen', 'think', 'watch-movie', 'look-left', 'look-right'])

interface Frame {
  rig: Partial<Rig>
  expr: Expr
  mouth: MouthKind
  props?: Prop[]
  /** Pose drives the gaze itself; otherwise the eyes wander. */
  lookFixed?: boolean
  led?: 'calm' | 'hot' | 'dim' | 'party'
}

const { sin, cos, abs, max, min, PI, exp } = Math
const TAU = PI * 2
/**
 * The song's real tempo, sent by the sidecar's beat tracker while music plays. When it's fresh,
 * dance moves land on the actual beats: half a turn of `b` per beat, so |sin(b)| touches 0 (feet
 * down) exactly on each beat. Otherwise each move keeps its own built-in tempo.
 */
let liveBeat: { period: number; at: number; seen: number } | null = null
export function setLiveBeat(bpm: number, beatAtMs: number): void {
  liveBeat = bpm >= 30 && bpm <= 300 && beatAtMs > 0 && Number.isFinite(beatAtMs) ? { period: 60_000 / bpm, at: beatAtMs, seen: Date.now() } : null
}
const beat = (t: number, bpm = 120) => {
  if (liveBeat && Date.now() - liveBeat.seen < 6000) return ((Date.now() - liveBeat.at) / liveBeat.period) * PI
  return dancePhase(t, bpm)
}
const pos = (v: number) => max(0, v)
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

function frameFor(pose: Pose, t: number): Frame {
  const breathe = sin(t * 2.1)
  switch (pose) {
    case 'look-left':
      return { rig: { hrot: -9, gx: -6, by: breathe }, expr: 'normal', mouth: 'smile', lookFixed: true }
    case 'look-right':
      return { rig: { hrot: 9, gx: 6, by: breathe }, expr: 'normal', mouth: 'smile', lookFixed: true }
    case 'wave':
    case 'happy': {
      const waving = pose === 'wave'
      return {
        rig: {
          by: -abs(sin(t * 6)) * (waving ? 2 : 6), hrot: 5 + sin(t * 3) * 3,
          ar: waving ? 150 + sin(t * 10) * 20 : 45, al: waving ? 12 : 45,
        },
        expr: 'happy', mouth: 'grin',
      }
    }
    case 'celebrate':
      return {
        rig: { by: -abs(sin(t * 5)) * 18, sq: 1 + sin(t * 10) * 0.04, al: 160 + sin(t * 10) * 8, ar: 160 - sin(t * 10) * 8, ll: 14, lr: 14 },
        expr: 'star', mouth: 'grin', props: ['confetti'], led: 'party',
      }
    case 'dance': {
      const b = beat(t, 124)
      const step = sin(b)
      const bounce = abs(step)
      const lift = 0.5 - 0.5 * cos(b / 4)
      return {
        rig: {
          bx: -step * 4, by: -bounce * (4 + 3 * lift), sq: 0.967 + 0.054 * bounce,
          brot: sin(b - 0.25) * 7, hrot: -sin(b - 0.62) * 9, hy: 2 * cos(2 * b - 0.5),
          al: 43 + 43 * lift + step * 37, ar: 43 + 43 * lift - step * 37,
          liftL: pos(step) * 9, liftR: pos(-step) * 9,
          ll: 8 + pos(sin(b)) * 10, lr: 8 + pos(-sin(b)) * 10,
        },
        expr: 'happy', mouth: 'grin', props: ['headphones', 'notes'], led: 'party',
      }
    }
    case 'head-bob': {
      const b = beat(t, 104)
      return {
        rig: { hy: abs(sin(b)) * 4, hrot: sin(b / 2) * 6, by: abs(sin(b)) * 1.5, al: 14, ar: 14, liftR: pos(sin(b)) * 4 },
        expr: 'closed', mouth: 'smile', props: ['headphones', 'notes'], led: 'party',
      }
    }
    case 'air-guitar': {
      const b = beat(t, 140)
      return {
        rig: { brot: -6 + sin(b / 2) * 4, hrot: sin(b) * 9, by: -abs(sin(b)) * 3, al: 64, ar: 36 + sin(b * 2) * 16, liftL: pos(sin(b / 2)) * 6 },
        expr: 'happy', mouth: 'o', props: ['guitar', 'headphones', 'notes'], led: 'party',
      }
    }
    case 'sleep':
      return {
        rig: { by: 10, brot: -4, hrot: -12, hy: 3, sq: 0.97 + sin(t * 1.3) * 0.015, al: 4, ar: 4, ll: 22, lr: 22, ant: 34 },
        expr: 'sleep', mouth: 'none', props: ['zzz'], lookFixed: true, led: 'dim',
      }
    case 'wake': {
      const booting = t < 0.55
      return {
        rig: { by: booting ? 4 : -2, hy: booting ? 2 : -2, al: booting ? 20 : 150, ar: booting ? 20 : 150, ant: booting ? 20 : -10 },
        expr: booting ? 'boot' : 'wide', mouth: booting ? 'none' : 'o', lookFixed: true,
      }
    }
    case 'yawn':
      return {
        rig: { al: 150 + sin(t * 2) * 10, ar: 150 + sin(t * 2) * 10, hrot: -6, hy: -2, sq: 1.03, ant: 18 },
        expr: 'sleepy', mouth: 'o', lookFixed: true, led: 'dim',
      }
    case 'stretch':
      return {
        rig: { al: 168, ar: 168, brot: sin(t * 2.2) * 8, hrot: sin(t * 2.2) * 5, sq: 1.05 + sin(t * 4.4) * 0.02 },
        expr: 'closed', mouth: 'o',
      }
    case 'listen':
      return {
        rig: { hrot: 11, ar: 128, al: 10, by: breathe * 0.6, gy: -2, ant: -6 + sin(t * 6) * 4 },
        expr: 'wide', mouth: 'flat', lookFixed: true,
      }
    case 'think':
      return {
        rig: { hrot: -7, ar: 112, al: 30, gy: -3, by: breathe * 0.6 },
        expr: 'loading', mouth: 'flat', lookFixed: true,
      }
    case 'speak':
      return {
        rig: { al: 22 + sin(t * 3.1) * 14, ar: 26 + sin(t * 2.3 + 1) * 18, hrot: sin(t * 2.6) * 4, by: breathe * 0.8 },
        expr: 'normal', mouth: 'talk',
      }
    case 'walk': {
      const s = t * 3.3 * TAU
      return {
        rig: {
          by: -abs(sin(s)) * 3, brot: 4, hrot: 2, liftL: pos(sin(s)) * 8, liftR: pos(-sin(s)) * 8,
          al: 16 + sin(s) * 16, ar: 16 - sin(s) * 16,
        },
        expr: 'normal', mouth: 'smile', lookFixed: true,
      }
    }
    case 'dash': {
      const s = t * 7 * TAU
      return {
        rig: { brot: 13, hrot: 4, gx: 5, liftL: pos(sin(s)) * 9, liftR: pos(-sin(s)) * 9, al: 50, ar: 50, ant: -24 },
        expr: 'focus', mouth: 'flat', props: ['lines'], lookFixed: true,
      }
    }
    case 'drag':
      return {
        rig: {
          al: 150 + sin(t * 5) * 6, ar: 150 - sin(t * 5) * 6, ll: 10 + sin(t * 4.6) * 12, lr: 10 - sin(t * 4.6) * 12,
          hrot: sin(t * 4) * 6, sq: 1.04, ant: sin(t * 7) * 18,
        },
        expr: 'wide', mouth: 'o', lookFixed: true,
      }
    case 'drop': {
      const k = ease(t / 0.45)
      return {
        rig: { sq: 0.8 + 0.2 * k + sin(k * PI) * 0.06, by: (1 - k) * 6, al: 40 * (1 - k) + 8, ar: 40 * (1 - k) + 8 },
        expr: t < 0.5 ? 'dizzy' : 'normal', mouth: t < 0.5 ? 'o' : 'smile', lookFixed: true,
      }
    }
    case 'annoyed':
      return {
        rig: { hrot: -7, al: 38, ar: 38, liftR: pos(sin(t * 11)) * 4, by: breathe * 0.5 },
        expr: 'angry', mouth: 'frown', props: ['steam'], lookFixed: true, led: 'hot',
      }
    case 'rage':
      return {
        rig: {
          bx: sin(t * 55) * 2.2, sq: 1 + abs(sin(t * 9)) * 0.04, al: 120 + sin(t * 30) * 8, ar: 120 - sin(t * 30) * 8,
          hrot: sin(t * 40) * 2, ant: sin(t * 35) * 16,
        },
        expr: 'angry', mouth: 'grin', props: ['bigSteam'], lookFixed: true, led: 'hot',
      }
    case 'sad':
      return { rig: { hy: 4, hrot: -6, al: 2, ar: 2, ant: 28, by: 2 }, expr: 'sad', mouth: 'frown', lookFixed: true, led: 'dim' }
    case 'surprised':
      return { rig: { by: -8 * (1 - ease(t / 0.4)), al: 60, ar: 60, hy: -2 }, expr: 'wide', mouth: 'o', props: ['bang'], lookFixed: true }
    case 'laugh':
      return { rig: { by: sin(t * 14) * 2, hrot: sin(t * 7) * 7, al: 30, ar: 30, sq: 1 + sin(t * 14) * 0.02 }, expr: 'closed', mouth: 'grin' }
    case 'shrug':
      return { rig: { al: 70, ar: 70, hy: -3 + abs(sin(t * 3)) * 2, hrot: 6 }, expr: 'normal', mouth: 'flat', props: ['question'] }
    case 'point':
      return { rig: { ar: 96, al: 10, hrot: 7, gx: 6 }, expr: 'normal', mouth: 'smile', lookFixed: true }
    case 'nod':
      return { rig: { hy: abs(sin(t * 7)) * 3, hrot: 0 }, expr: 'happy', mouth: 'smile' }
    case 'smirk':
      return { rig: { hrot: -7, al: 34, ar: 34 }, expr: 'smug', mouth: 'smirk', lookFixed: true }
    case 'enter':
    case 'teleport-in': {
      const k = ease(t / 0.5)
      return {
        rig: { scale: 0.15 + 0.85 * k + sin(k * PI) * 0.12, sq: 1.25 - 0.25 * k, alpha: min(1, t * 4) },
        expr: 'happy', mouth: 'grin', props: t < 0.7 ? ['portal'] : undefined,
      }
    }
    case 'teleport-out': {
      const k = ease(t / 0.36)
      return { rig: { scale: 1 - 0.85 * k, sq: 1 + 0.3 * k, alpha: 1 - k }, expr: 'closed', mouth: 'o', props: ['portal'] }
    }
    case 'work':
      return {
        rig: { al: 54 + sin(t * 15) * 5, ar: 54 + sin(t * 13 + 1) * 5, gy: 3, hrot: sin(t * 0.8) * 3, by: breathe * 0.4 },
        expr: 'focus', mouth: 'flat', props: ['laptop'], lookFixed: true,
      }
    case 'inspect':
      return { rig: { ar: 108 + sin(t * 2) * 6, al: 14, hrot: 9, gx: 5, gy: -1 }, expr: 'wide', mouth: 'o', props: ['lens'], lookFixed: true }
    case 'clean':
      return { rig: { ar: 140 + sin(t * 9) * 22, al: 10, hrot: -4 + sin(t * 9) * 2 }, expr: 'closed', mouth: 'smile', props: ['cloth'], lookFixed: true }
    case 'groom':
      return { rig: { ar: 46 + sin(t * 9) * 12, al: 20, gy: 4, hrot: 4 }, expr: 'happy', mouth: 'smile', props: ['cloth'], lookFixed: true }
    case 'check-watch':
      return { rig: { al: 84, ar: 62 + abs(sin(t * 8)) * 6, gx: -5, gy: 3, hrot: -5 }, expr: 'normal', mouth: 'flat', props: ['watch'], lookFixed: true }
    case 'paw-tap':
      return { rig: { al: 32, ar: 32, liftR: pos(sin(t * 10)) * 5, gx: sin(t * 0.9) * 5 }, expr: 'sleepy', mouth: 'flat', lookFixed: true }
    case 'ear-twitch':
      return { rig: { ant: sin(t * 24) * 24 * exp(-t * 1.2), hrot: sin(t * 2) * 3, gy: -3 }, expr: 'normal', mouth: 'smile', lookFixed: true }
    case 'tail-chase':
      return { rig: { spin: (cos(t * 5.5) < 0 ? -1 : 1) * (0.3 + 0.7 * abs(cos(t * 5.5))), hy: -2, ant: sin(t * 11) * 20 }, expr: 'dizzy', mouth: 'grin', lookFixed: true }
    case 'sit-chair': {
      const sip = (t % 5) > 3.6
      return {
        rig: { by: 18, ll: 64, lr: 64, ar: sip ? 128 : 78, al: 18, hrot: sip ? -8 : 3, gy: sip ? -2 : 1, sq: 1 + sin(t * 1.6) * 0.01 },
        expr: sip ? 'closed' : 'sleepy', mouth: sip ? 'o' : 'smile', props: ['stool', 'mug'], lookFixed: true,
      }
    }
    case 'watch-movie': {
      const munch = (t % 3) > 2.2
      return {
        rig: { by: 18, ll: 64, lr: 64, al: 46, ar: munch ? 122 : 60, gy: -1 },
        expr: 'wide', mouth: munch ? 'o' : 'smile', props: ['stool', 'popcorn'], lookFixed: true,
      }
    }
    case 'perch':
      return {
        rig: { by: 18, ll: 40 + sin(t * 2.2) * 16, lr: 40 - sin(t * 2.2) * 16, al: 24, ar: 24, hrot: sin(t * 0.7) * 5 },
        expr: 'happy', mouth: 'smile',
      }
    case 'peek':
      return { rig: { bx: -14, brot: -18, hrot: -10, gx: 6, al: 60, ar: 8 }, expr: 'wide', mouth: 'smile', lookFixed: true }
    case 'idle':
    default:
      return { rig: { by: breathe, sq: 1 + breathe * 0.012, al: 8 + sin(t * 1.3) * 3, ar: 8 + sin(t * 1.3 + 1) * 3, hrot: sin(t * 0.6) * 2 }, expr: 'normal', mouth: 'smile' }
  }
}

// ── Drawing ────────────────────────────────────────────────────────────────────
const INK = '#1c1e2b'
/** Which animal is drawn, with its colours; see shared/pets.ts. Bolt is the robot. */
const SpeciesCtx = createContext<PetSpecies>(speciesOf('bolt'))
const SW = 3.4
/** What the pet wears; the hoodie colour is resolved (null: no hoodie). */
interface Wear { hoodie: HoodieColor | null; goggles: boolean; watch: boolean; kicks: boolean }
const OutfitCtx = createContext<Wear>({ hoodie: null, goggles: false, watch: false, kicks: false })
const SNEAKER = '#f7f6f2'

/** Hoodie over the torso: the hood bunched behind the neck, ribbed hem, kangaroo pocket, drawstrings. */
function Hoodie({ H, robot, led }: { H: HoodieColor; robot: boolean; led: string }) {
  return (
    <g strokeLinejoin="round">
      <path d="M66 126 Q60 102 80 98 Q100 92 120 98 Q140 102 134 126 Z" fill={H.shade} stroke={INK} strokeWidth={SW} />
      <path d="M72 128 Q72 112 88 110.5 H112 Q128 112 128 128 V152 Q128 165 113 165 H87 Q72 165 72 152 Z" fill={H.main} stroke={INK} strokeWidth={SW} />
      <path d="M116 112.5 Q126.5 115.5 126.5 128 V152 Q126.5 163 114 163.5 Q122 148 116 112.5 Z" fill={H.shade} opacity={0.85} />
      <path d="M77 124 Q78 116 86 114" stroke="#fff" strokeOpacity={0.28} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <rect x={74} y={156.5} width={52} height={7.5} rx={3.6} fill={H.shade} stroke={INK} strokeWidth={2.2} />
      <path d="M80 158.5 V162 M86 158.5 V162 M92 158.5 V162 M98 158.5 V162 M104 158.5 V162 M110 158.5 V162 M116 158.5 V162 M121 158.5 V162" stroke={INK} strokeOpacity={0.28} strokeWidth={1.2} strokeLinecap="round" />
      <path d="M84 142 Q84 139 87.5 139 H112.5 Q116 139 116 142 L119.5 155 H80.5 Z" fill={H.shade} stroke={INK} strokeWidth={2.3} />
      <path d="M86.5 142.5 H113.5" stroke={H.trim} strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="2.2 2" />
      <path d="M86 112.5 Q100 121 114 112.5" stroke={INK} strokeOpacity={0.45} strokeWidth={2} fill="none" strokeLinecap="round" />
      <g stroke={H.trim} strokeWidth={2} fill="none" strokeLinecap="round">
        <path d="M94.5 116 Q93.5 123 92.5 131" />
        <path d="M105.5 116 Q106.5 123 107.5 131" />
      </g>
      <g fill={INK}><rect x={91} y={130} width={3} height={4.2} rx={1.2} /><rect x={106} y={130} width={3} height={4.2} rx={1.2} /></g>
      {robot
        ? <g><circle cx={100} cy={128} r={4.4} fill={INK} /><circle cx={100} cy={128} r={3} fill={led} className="bolt-led" /></g>
        : <path d="M101.5 121.5 L96.5 129 H100 L98.5 135 L103.8 127.2 H100.3 Z" fill={H.trim} stroke={INK} strokeWidth={1} />}
    </g>
  )
}

/** Sleeve from the shoulder to a ribbed cuff above the paw. */
function Sleeve({ H }: { H: HoodieColor }) {
  return (
    <g>
      <path d="M0 0 L0 16" stroke={INK} strokeWidth={15.5} strokeLinecap="round" />
      <path d="M0 0 L0 16" stroke={H.main} strokeWidth={9.6} strokeLinecap="round" />
      <rect x={-6.8} y={14} width={13.6} height={6.4} rx={3} fill={H.shade} stroke={INK} strokeWidth={2.2} />
      <path d="M-3 15.4 V19 M0 15.4 V19 M3 15.4 V19" stroke={INK} strokeOpacity={0.3} strokeWidth={1} strokeLinecap="round" />
    </g>
  )
}

/** A smartwatch on the wrist with a lit face. */
function Watch() {
  return (
    <g>
      <rect x={-7.4} y={19} width={14.8} height={6.6} rx={2.4} fill="#262a3c" stroke={INK} strokeWidth={2} />
      <rect x={-5.2} y={17.4} width={10.4} height={9.8} rx={3} fill="#c9d2e3" stroke={INK} strokeWidth={1.8} />
      <rect x={-3.6} y={19} width={7.2} height={6.6} rx={2} fill="#0e1424" />
      <path d="M-2 22.6 H0 V20.4" stroke="#62f3ff" strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <circle cx={2} cy={24} r={0.8} fill="#5ff0a0" />
      <rect x={5} y={20.5} width={1.6} height={2.6} rx={0.6} fill="#9aa5ba" stroke={INK} strokeWidth={0.8} />
    </g>
  )
}

/** Front-view sneaker: white upper, coloured toe cap and laces over a chunky sole. */
function Sneaker({ H }: { H: HoodieColor | null }) {
  const accent = H?.main ?? '#ff5a4e'
  return (
    <g strokeLinejoin="round">
      <path d="M-10.5 26 Q-10.5 14.5 0 14.5 Q10.5 14.5 10.5 26 Z" fill={SNEAKER} stroke={INK} strokeWidth={SW} />
      <path d="M-7.6 26 Q-7.6 20.5 0 20.5 Q7.6 20.5 7.6 26 Z" fill={accent} />
      <path d="M-3.4 17.4 H3.4 M-4 19.4 H4" stroke={INK} strokeWidth={1.2} strokeLinecap="round" />
      <rect x={-11.6} y={24.4} width={23.2} height={5} rx={2.4} fill="#ece6da" stroke={INK} strokeWidth={2.2} />
      <path d="M-8 27 H8" stroke={accent} strokeWidth={1.3} strokeLinecap="round" />
    </g>
  )
}

/** Goggles: strap round the head, two mirrored lenses with a shine, pushed up on the forehead. */
function Goggles({ robot, gradientId }: { robot: boolean; gradientId: string }) {
  const y = robot ? 52 : 63
  const xs = robot ? [84, 116] : [86, 114]
  const strap = robot
    ? `M59 62 Q60 51 ${xs[0] - 12} ${y} M${xs[1] + 12} ${y} Q140 51 141 62`
    : `M58.5 75 Q60 62 ${xs[0] - 12} ${y} M${xs[1] + 12} ${y} Q140 62 141.5 75`
  return (
    <g strokeLinejoin="round">
      <path d={strap} stroke={INK} strokeWidth={6.4} fill="none" strokeLinecap="round" />
      <path d={strap} stroke="#3a3f58" strokeWidth={3.2} fill="none" strokeLinecap="round" />
      <path d={`M${xs[0] + 10} ${y} Q100 ${y - 4.5} ${xs[1] - 10} ${y}`} stroke={INK} strokeWidth={3.6} fill="none" />
      {xs.map((cx) => (
        <g key={cx}>
          <rect x={cx - 12.5} y={y - 9} width={25} height={18} rx={8.5} fill="#2a2e42" stroke={INK} strokeWidth={SW} />
          <rect x={cx - 9.5} y={y - 6} width={19} height={12} rx={6} fill={`url(#${gradientId}-pet-lens)`} />
          <path d={`M${cx - 6.5} ${y - 0.5} Q${cx - 6} ${y - 4} ${cx - 1.5} ${y - 4}`} stroke="#fff" strokeOpacity={0.85} strokeWidth={1.8} fill="none" strokeLinecap="round" />
          <circle cx={cx + 5} cy={y + 2.6} r={1.1} fill="#fff" opacity={0.6} />
        </g>
      ))}
    </g>
  )
}

function Eyes({ expr, color }: { expr: Expr; color: string }) {
  const hot = '#ff5a4e'
  const eye = (cx: number, flip: 1 | -1) => {
    switch (expr) {
      case 'happy':
        return <path d={`M${cx - 7} 86 Q${cx} 74 ${cx + 7} 86`} stroke={color} strokeWidth={4.2} fill="none" strokeLinecap="round" />
      case 'closed':
        return <path d={`M${cx - 7} 82 Q${cx} 88 ${cx + 7} 82`} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
      case 'sleep':
        return <path d={`M${cx - 7} 84 H${cx + 7}`} stroke={color} strokeOpacity={0.55} strokeWidth={3.6} strokeLinecap="round" />
      case 'sleepy':
        return <rect x={cx - 6} y={80} width={12} height={7} rx={3.5} fill={color} />
      case 'angry':
        return <path d={flip === 1 ? `M${cx - 8} 75 L${cx + 7} 81 L${cx + 6} 90 L${cx - 7} 90 Z` : `M${cx + 8} 75 L${cx - 7} 81 L${cx - 6} 90 L${cx + 7} 90 Z`} fill={hot} stroke={hot} strokeWidth={1.5} strokeLinejoin="round" />
      case 'wide':
        return <g><circle cx={cx} cy={82} r={8.5} fill={color} /><circle cx={cx + 2.5} cy={79} r={2.6} fill="#fff" /></g>
      case 'sad':
        return <path d={flip === 1 ? `M${cx - 7} 80 L${cx + 6} 77 L${cx + 6} 89 L${cx - 6} 89 Z` : `M${cx + 7} 80 L${cx - 6} 77 L${cx - 6} 89 L${cx + 6} 89 Z`} fill={color} opacity={0.85} strokeLinejoin="round" />
      case 'dizzy':
        return <g stroke={color} strokeWidth={3.6} strokeLinecap="round"><path d={`M${cx - 6} 76 L${cx + 6} 88 M${cx + 6} 76 L${cx - 6} 88`} /></g>
      case 'star':
        return <path d={`M${cx} 73 L${cx + 2.8} 79.5 L${cx + 9} 80 L${cx + 4.2} 84.3 L${cx + 5.8} 91 L${cx} 87.4 L${cx - 5.8} 91 L${cx - 4.2} 84.3 L${cx - 9} 80 L${cx - 2.8} 79.5 Z`} fill="#ffd34e" />
      case 'heart':
        return <path d={`M${cx} 90 C${cx - 12} 81 ${cx - 7} 72 ${cx} 78 C${cx + 7} 72 ${cx + 12} 81 ${cx} 90 Z`} fill="#ff6b9a" />
      case 'focus':
        return <rect x={cx - 7} y={79} width={14} height={8} rx={2} fill={color} />
      case 'smug':
        return flip === 1
          ? <rect x={cx - 6} y={81} width={12} height={6} rx={3} fill={color} />
          : <path d={`M${cx - 7} 86 Q${cx} 75 ${cx + 7} 86`} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
      case 'boot':
        return <rect x={cx - 7} y={83} width={14} height={2.4} rx={1.2} fill={color} className="bolt-boot" />
      case 'loading':
        return null
      case 'normal':
      default:
        return <rect x={cx - 5.5} y={74} width={11} height={17} rx={5.5} fill={color} />
    }
  }
  if (expr === 'loading') {
    return (
      <g className="bolt-loading" style={{ transformOrigin: '100px 82px' }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={100 + cos((i / 6) * TAU) * 11} cy={82 + sin((i / 6) * TAU) * 11} r={2.8} fill={color} opacity={0.3 + i * 0.12} />
        ))}
      </g>
    )
  }
  return <g>{eye(86, 1)}{eye(114, -1)}</g>
}

function Mouth({ kind, mouthRef, color }: { kind: MouthKind; mouthRef: RefObject<SVGEllipseElement | null>; color: string }) {
  switch (kind) {
    case 'smile': return <path d="M94 95 Q100 100 106 95" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" />
    case 'grin': return <path d="M92 94 Q100 104 108 94 Z" fill={color} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
    case 'flat': return <path d="M95 97 H105" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
    case 'o': return <ellipse cx={100} cy={97} rx={3.6} ry={3.8} fill="none" stroke={color} strokeWidth={2.4} />
    case 'smirk': return <path d="M94 97 Q102 98 107 93" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" />
    case 'frown': return <path d="M94 99 Q100 94 106 99" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" />
    case 'talk': return <ellipse ref={mouthRef} cx={100} cy={97} rx={5} ry={1.4} fill={color} />
    default: return null
  }
}

/** Arm drawn hanging from its shoulder at (0,0). Props in the hand ride along. */
function Arm({ side, children }: { side: 1 | -1; children?: ReactNode }) {
  const C = useContext(SpeciesCtx)
  const W = useContext(OutfitCtx)
  const sleeve = W.hoodie && <Sleeve H={W.hoodie} />
  const watch = W.watch && side === 1 && <Watch />
  if (C.id !== 'bolt') {
    return (
      <g>
        <path d="M0 0 L0 26" stroke={INK} strokeWidth={13} strokeLinecap="round" />
        <path d="M0 0 L0 26" stroke={C.limb} strokeWidth={7.4} strokeLinecap="round" />
        {sleeve}
        <ellipse cx={0} cy={31} rx={7.6} ry={7} fill={C.limb} stroke={INK} strokeWidth={SW} />
        <ellipse cx={0} cy={33} rx={3.6} ry={2.8} fill={C.id === 'panda' ? '#4a4a52' : C.belly} />
        {watch}
        {children}
      </g>
    )
  }
  return (
    <g>
      <path d="M0 0 L0 26" stroke={INK} strokeWidth={10.5} strokeLinecap="round" />
      <path d="M0 0 L0 26" stroke={C.fur} strokeWidth={4.6} strokeLinecap="round" />
      {sleeve}
      <circle cx={0} cy={31} r={7.4} fill={C.inner} stroke={INK} strokeWidth={SW} />
      <path d={`M${-3 * side} 28.5 a3 3 0 0 1 ${3 * side} -2`} stroke="#fff" strokeOpacity={0.55} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      {watch}
      {children}
    </g>
  )
}

function Leg() {
  const C = useContext(SpeciesCtx)
  const W = useContext(OutfitCtx)
  if (W.kicks) {
    return (
      <g>
        <path d="M0 0 L0 17" stroke={INK} strokeWidth={C.id === 'bolt' ? 11 : 14} strokeLinecap="round" />
        <path d="M0 0 L0 17" stroke={C.id === 'bolt' ? C.shade : C.limb} strokeWidth={C.id === 'bolt' ? 5 : 8.4} strokeLinecap="round" />
        <Sneaker H={W.hoodie} />
      </g>
    )
  }
  if (C.id !== 'bolt') {
    return (
      <g>
        <path d="M0 0 L0 18" stroke={INK} strokeWidth={14} strokeLinecap="round" />
        <path d="M0 0 L0 18" stroke={C.limb} strokeWidth={8.4} strokeLinecap="round" />
        <ellipse cx={0} cy={23} rx={10} ry={6.4} fill={C.limb} stroke={INK} strokeWidth={SW} />
        <path d="M-4 22 V25 M0 22 V25.5 M4 22 V25" stroke={INK} strokeOpacity={0.35} strokeWidth={1.4} strokeLinecap="round" />
      </g>
    )
  }
  return (
    <g>
      <path d="M0 0 L0 20" stroke={INK} strokeWidth={11} strokeLinecap="round" />
      <path d="M0 0 L0 20" stroke={C.shade} strokeWidth={5} strokeLinecap="round" />
      <path d="M-9 26 Q-9 18 0 18 Q9 18 9 26 Z" fill={C.fur} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
    </g>
  )
}

function ChestCore({ C, ledColor }: { C: PetSpecies; ledColor: string }) {
  const core = C.chestCore ?? 'led'
  if (core === 'none') return null
  if (core === 'arc') {
    return (
      <g>
        <circle cx={100} cy={135} r={8.5} fill="#0e1726" stroke="#38bdf8" strokeWidth={2.2} />
        <polygon points="100,128 106,139 94,139" fill="#67e8f9" stroke="#ffffff" strokeWidth={1.1} className="bolt-led" />
      </g>
    )
  }
  if (core === 'spider') {
    return (
      <g stroke="#0e1017" strokeWidth={1.6} fill="#0e1017">
        <ellipse cx={100} cy={136} rx={3.6} ry={5} />
        <path d="M96 134 L90 128 M96 137 L89 138 M96 140 L91 145 M104 134 L110 128 M104 137 L111 138 M104 140 L109 145" fill="none" strokeLinecap="round" />
      </g>
    )
  }
  if (core === 'volt') {
    return <path d="M102 126 L94 137 H100 L97 147 L107 135 H101 Z" fill="#fde047" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
  }
  if (core === 'mystic') {
    return (
      <g>
        <circle cx={100} cy={135} r={7.5} fill="none" stroke={C.crestColor || '#fbbf24'} strokeWidth={2} />
        <circle cx={100} cy={135} r={3.5} fill={C.eye} className="bolt-led" />
      </g>
    )
  }
  if (core === 'emerald' || core === 'matrix') {
    return <polygon points="100,127 107,135 100,143 93,135" fill={C.crestColor || '#4ade80'} stroke={INK} strokeWidth={1.8} className="bolt-led" />
  }
  if (core === 'triforce') {
    return (
      <g fill="#facc15" stroke={INK} strokeWidth={1.2}>
        <polygon points="100,127 104,134 96,134" />
        <polygon points="96,135 100,142 92,142" />
        <polygon points="104,135 108,142 100,142" />
      </g>
    )
  }
  return <circle cx={100} cy={134} r={4.6} fill={ledColor} className="bolt-led" />
}

/** Animal / hero ears behind or atop the head, matched by species id or trait earStyle. */
function Ears({ C }: { C: PetSpecies }) {
  const style = C.earStyle ?? C.id
  switch (style) {
    case 'cat':
    case 'cat-hood':
      return <g strokeLinejoin="round">
        <path d="M63 70 L67 34 L92 54 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M137 70 L133 34 L108 54 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M70 62 L72 44 L85 55 Z" fill={C.inner} />
        <path d="M130 62 L128 44 L115 55 Z" fill={C.inner} />
      </g>
    case 'fox':
    case 'kitsune-ears':
      return <g strokeLinejoin="round">
        <path d="M60 74 L60 26 L94 54 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M140 74 L140 26 L106 54 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M60 26 L60 40 L71 36 Z" fill={C.crestColor || C.inner} />
        <path d="M140 26 L140 40 L129 36 Z" fill={C.crestColor || C.inner} />
        <path d="M67 64 L66 42 L84 56 Z" fill={C.belly} opacity={0.9} />
        <path d="M133 64 L134 42 L116 56 Z" fill={C.belly} opacity={0.9} />
      </g>
    case 'panda':
    case 'psychic-ears':
      return <g>
        <circle cx={66} cy={57} r={12} fill={C.inner} stroke={INK} strokeWidth={SW} />
        <circle cx={134} cy={57} r={12} fill={C.inner} stroke={INK} strokeWidth={SW} />
      </g>
    case 'bunny':
      return <g>
        <circle cx={76} cy={60} r={6} fill={C.fur} stroke={INK} strokeWidth={SW} />
        <circle cx={124} cy={60} r={6} fill={C.fur} stroke={INK} strokeWidth={SW} />
      </g>
    case 'shiba':
    case 'panther-ears':
    case 'aura-ears':
      return <g strokeLinejoin="round">
        <path d="M62 72 L64 26 L94 54 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M138 72 L136 26 L106 54 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M68 63 L70 39 L86 55 Z" fill={C.inner} />
        <path d="M132 63 L130 39 L114 55 Z" fill={C.inner} />
      </g>
    case 'volt-ears':
      return <g strokeLinejoin="round">
        <path d="M68 68 L54 18 L88 52 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M132 68 L146 18 L112 52 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M54 18 L66 36 L59 38 Z" fill={C.crestColor || '#18181b'} />
        <path d="M146 18 L134 36 L141 38 Z" fill={C.crestColor || '#18181b'} />
      </g>
    case 'dragon':
    case 'flame-horn':
    case 'oni-horns':
      return <g strokeLinejoin="round">
        <path d="M74 58 L58 24 L86 48 Z" fill={C.crestColor || '#f59e0b'} stroke={INK} strokeWidth={SW} />
        <path d="M126 58 L142 24 L114 48 Z" fill={C.crestColor || '#f59e0b'} stroke={INK} strokeWidth={SW} />
        <circle cx={100} cy={46} r={5} fill={C.crestColor || '#f59e0b'} stroke={INK} strokeWidth={2.4} />
      </g>
    case 'knight-horns':
      return <g strokeLinejoin="round">
        <path d="M74 56 Q56 26 70 12 Q84 30 88 52 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M126 56 Q144 26 130 12 Q116 30 112 52 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
      </g>
    case 'ghost-spikes':
      return <g strokeLinejoin="round">
        <polygon points="74,56 80,26 94,50" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <polygon points="94,52 102,22 110,52" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <polygon points="108,52 122,28 128,56" fill={C.fur} stroke={INK} strokeWidth={SW} />
      </g>
    case 'viking-wings':
      return <g strokeLinejoin="round">
        <path d="M62 66 L36 32 L54 58 L42 64 L64 76 Z" fill={C.crestColor || '#e2e8f0'} stroke={INK} strokeWidth={SW} />
        <path d="M138 66 L164 32 L146 58 L158 64 L136 76 Z" fill={C.crestColor || '#e2e8f0'} stroke={INK} strokeWidth={SW} />
      </g>
    case 'mystic-halo':
      return <g>
        <circle cx={100} cy={44} r={22} fill="none" stroke={C.crestColor || '#fbbf24'} strokeWidth={3} strokeDasharray="6 4" />
      </g>
    case 'shell-crest':
      return <g>
        <path d="M84 54 Q100 32 116 54" fill={C.crestColor || '#fbbf24'} stroke={INK} strokeWidth={SW} />
      </g>
    case 'crown-crest':
      return <polygon points="76,56 82,28 96,42 100,24 104,42 118,28 124,56" fill={C.crestColor || '#facc15'} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
    case 'leaf':
      return <g strokeLinejoin="round">
        <path d="M98 52 Q95 28 118 28 Q116 48 98 52 Z" fill={C.crestColor || '#9ef8c8'} stroke={INK} strokeWidth={SW} />
        <circle cx={68} cy={61} r={8} fill={C.shade} stroke={INK} strokeWidth={SW} />
        <circle cx={132} cy={61} r={8} fill={C.shade} stroke={INK} strokeWidth={SW} />
      </g>
    default:
      return null
  }
}

/** Face details drawn over the head, under the eyes. */
function Face({ C }: { C: PetSpecies }) {
  return (
    <g>
      {C.id === 'panda' && (
        <g fill={C.inner}>
          <ellipse cx={85} cy={83} rx={11} ry={13.5} transform="rotate(18 85 83)" />
          <ellipse cx={115} cy={83} rx={11} ry={13.5} transform="rotate(-18 115 83)" />
        </g>
      )}
      {C.id === 'fox' && <path d="M60 86 Q72 112 100 114 Q128 112 140 86 Q122 98 100 98 Q78 98 60 86 Z" fill={C.belly} />}
      {C.id === 'dog' && <ellipse cx={100} cy={100} rx={17} ry={11} fill={C.belly} />}
      {(C.id === 'cat' || C.id === 'bunny') && <ellipse cx={100} cy={101} rx={13} ry={8} fill={C.belly} opacity={0.85} />}
      {C.cheekColor && (
        <g fill={C.cheekColor} opacity={0.85}>
          <circle cx={72} cy={95} r={6} stroke={INK} strokeWidth={1.6} />
          <circle cx={128} cy={95} r={6} stroke={INK} strokeWidth={1.6} />
        </g>
      )}
      {C.earStyle === 'spider-mask' && (
        <g stroke={INK} strokeWidth={1.4} opacity={0.35}>
          <path d="M100 54 V116 M64 85 H136 M70 66 L130 104 M130 66 L70 104" />
        </g>
      )}
      <path d="M95.5 90.5 H104.5 Q104 94 100 95 Q96 94 95.5 90.5 Z" fill={C.id === 'bunny' || C.id === 'cat' ? C.inner : INK} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      {C.id === 'cat' && (
        <g stroke={INK} strokeOpacity={0.55} strokeWidth={1.4} strokeLinecap="round">
          <path d="M80 96 L64 93 M80 100 L64 102 M120 96 L136 93 M120 100 L136 102" />
        </g>
      )}
      {C.id === 'cat' && <path d="M92 54 L95 62 M100 52 V61 M108 54 L105 62" stroke={C.shade} strokeWidth={2.6} strokeLinecap="round" />}
    </g>
  )
}

/** Floppy dog ears hang over the sides of the head. */
function DogEars({ C }: { C: PetSpecies }) {
  if (C.id !== 'dog') return null
  return <g fill="#7a4f2c" stroke={INK} strokeWidth={SW} strokeLinejoin="round">
    <path d="M66 60 Q46 62 47 94 Q50 110 62 104 Q68 88 74 64 Z" />
    <path d="M134 60 Q154 62 153 94 Q150 110 138 104 Q132 88 126 64 Z" />
  </g>
}

/** The tail sits behind the body and wags (CSS, so it rests with reduced motion). */
function Tail({ C }: { C: PetSpecies }) {
  const style = C.tailStyle ?? C.id
  switch (style) {
    case 'volt':
      return <g className="pet-tail pet-tail-fast" style={{ transformOrigin: '122px 150px' }} strokeLinejoin="round">
        <path d="M120 152 L144 136 L136 124 L164 102 L152 128 L158 138 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
      </g>
    case 'flame':
      return <g className="pet-tail" style={{ transformOrigin: '122px 152px' }} strokeLinejoin="round">
        <path d="M118 154 Q156 156 158 122" stroke={INK} strokeWidth={11} fill="none" strokeLinecap="round" />
        <path d="M118 154 Q156 156 158 122" stroke={C.fur} strokeWidth={6} fill="none" strokeLinecap="round" />
        <path d="M158 122 Q150 104 162 96 Q172 108 164 124 Z" fill="#fde047" stroke="#ea580c" strokeWidth={2.4} />
      </g>
    case 'ghost':
    case 'aura':
      return <g className="pet-tail" style={{ transformOrigin: '122px 150px' }}>
        <path d="M118 152 Q154 146 158 118" stroke={C.auraColor || C.fur} strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.85} />
      </g>
    case 'cat':
      return <g className="pet-tail" style={{ transformOrigin: '122px 152px' }}>
        <path d="M120 152 Q150 152 148 128 Q147 114 156 108" stroke={INK} strokeWidth={11} fill="none" strokeLinecap="round" />
        <path d="M120 152 Q150 152 148 128 Q147 114 156 108" stroke={C.fur} strokeWidth={6} fill="none" strokeLinecap="round" />
      </g>
    case 'dog':
      return <g className="pet-tail pet-tail-fast" style={{ transformOrigin: '122px 146px' }}>
        <path d="M120 146 Q140 140 142 120" stroke={INK} strokeWidth={11} fill="none" strokeLinecap="round" />
        <path d="M120 146 Q140 140 142 120" stroke={C.fur} strokeWidth={6} fill="none" strokeLinecap="round" />
      </g>
    case 'fox':
    case 'fluffy':
      return <g className="pet-tail" style={{ transformOrigin: '122px 150px' }} strokeLinejoin="round">
        <path d="M118 154 Q166 160 164 122 Q162 102 146 108 Q154 136 120 140 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <path d="M164 122 Q162 102 146 108 Q150 116 151 124 Q158 126 164 122 Z" fill={C.belly} />
      </g>
    case 'bunny':
      return <circle cx={126} cy={154} r={8} fill={C.belly} stroke={INK} strokeWidth={SW} />
    case 'panda':
      return <circle cx={124} cy={156} r={6} fill={C.inner} stroke={INK} strokeWidth={SW} />
    case 'kuro':
      return <g className="pet-tail pet-tail-fast" style={{ transformOrigin: '122px 150px' }}>
        <path d="M119 152 Q156 152 152 124 Q148 110 136 116" stroke={INK} strokeWidth={11} fill="none" strokeLinecap="round" />
        <path d="M119 152 Q156 152 152 124 Q148 110 136 116" stroke={C.fur} strokeWidth={6} fill="none" strokeLinecap="round" />
      </g>
    case 'draco':
      return <g className="pet-tail" style={{ transformOrigin: '122px 152px' }} strokeLinejoin="round">
        <path d="M118 156 Q162 158 164 126 Q152 134 122 142 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
        <polygon points="164,126 172,118 158,118" fill={C.crestColor || '#f59e0b'} stroke={INK} strokeWidth={2.2} />
      </g>
    default:
      return null
  }
}

export interface BoltProps {
  pose: Pose
  size?: number
  mouth?: number
  tilt?: number
  facing?: 1 | -1
  paused?: boolean
  headOnly?: boolean
  eyeColor?: string
  /** An animal from shared/pets.ts; Bolt when missing or unknown. */
  species?: string
  /** What the pet wears; its species' default outfit when missing, nothing when null. */
  outfit?: PetOutfit | null
}

export function Bolt({ pose, size = 160, mouth = 0, tilt = 0, facing = 1, paused = false, headOnly = false, eyeColor, species, outfit }: BoltProps) {
  const C = speciesOf(species)
  const gradientId = useId()
  const style = looks[C.id]
  const fit = outfit === undefined ? defaultOutfit(C.id) : outfit
  const dye = style && fit?.hoodie === defaultOutfit(C.id).hoodie ? style[3] : undefined
  const wear = useMemo<Wear>(() => ({
    hoodie: style && dye && fit ? {id:fit.hoodie,name:style[0],main:dye,shade:style[6],trim:style[4]} : fit ? hoodieOf(fit.hoodie) : null, goggles: !!fit?.goggles, watch: !!fit?.watch, kicks: !!fit?.kicks,
  }), [style, dye, fit?.hoodie, fit?.goggles, fit?.watch, fit?.kicks]) // eslint-disable-line react-hooks/exhaustive-deps
  const robot = C.bodyStyle === 'robot' || C.bodyStyle === 'mecha' || C.id === 'bolt' || C.id === 'nova'
  const live = useRef({ pose, mouth, tilt, facing, paused })
  live.current = { pose, mouth, tilt, facing, paused }
  const [look, setLook] = useState<Pick<Frame, 'expr' | 'mouth' | 'props' | 'led'>>(() => {
    const f = frameFor(pose, 0)
    return { expr: f.expr, mouth: f.mouth, props: f.props, led: f.led }
  })
  const n = {
    root: useRef<SVGGElement>(null), shadow: useRef<SVGEllipseElement>(null), body: useRef<SVGGElement>(null),
    head: useRef<SVGGElement>(null), ant: useRef<SVGGElement>(null), eyes: useRef<SVGGElement>(null),
    armL: useRef<SVGGElement>(null), armR: useRef<SVGGElement>(null), legL: useRef<SVGGElement>(null), legR: useRef<SVGGElement>(null),
    mouth: useRef<SVGEllipseElement>(null),
  }

  useEffect(() => {
    const motionOff = window.matchMedia('(prefers-reduced-motion: reduce)')
    const cur: Rig = { ...REST }
    let poseName: Pose | '' = ''
    let poseStart = performance.now()
    let last = performance.now()
    let raf = 0
    let timer = 0
    let alive = false
    // Wait with a timer until the next frame is nearly due, then take one animation frame.
    // (Re-requesting every display frame and skipping most still runs Chromium's frame
    // pipeline at the monitor's rate, 165 times a second on a fast screen.)
    const next = (delay: number) => {
      if (delay > 6) timer = window.setTimeout(() => { timer = 0; raf = requestAnimationFrame(tick) }, delay)
      else raf = requestAnimationFrame(tick)
    }
    const halt = () => { cancelAnimationFrame(raf); clearTimeout(timer); raf = 0; timer = 0; alive = false }
    let blinkAt = last + 2500
    let gazeAt = last + 1500
    let gaze = { x: 0, y: 0 }
    let antAngle = 0
    let antVel = 0
    let prevHrot = 0
    let shown = ''
    const apply = () => {
      const S = cur
      const f = live.current.facing
      n.root.current?.setAttribute('opacity', String(S.alpha))
      n.root.current?.setAttribute('transform',
        `translate(${S.bx} 0) rotate(${-(live.current.tilt ?? 0)} 100 188) translate(100 188) scale(${S.scale * f * S.spin} ${S.scale}) translate(-100 -188)`)
      const lift = min(1, max(0, -S.by / 22))
      n.shadow.current?.setAttribute('transform', `translate(100 189) scale(${(1 - lift * 0.4) * S.scale} ${S.scale})`)
      n.body.current?.setAttribute('transform',
        `translate(0 ${S.by}) translate(100 186) scale(${1 + (1 - S.sq) * 0.6} ${S.sq}) rotate(${S.brot} 0 -40) translate(-100 -186)`)
      n.head.current?.setAttribute('transform', `translate(0 ${S.hy}) rotate(${S.hrot} 100 116)`)
      n.ant.current?.setAttribute('transform', `rotate(${antAngle} 100 54)`)
      n.armL.current?.setAttribute('transform', `translate(76 124) rotate(${S.al})`)
      n.armR.current?.setAttribute('transform', `translate(124 124) rotate(${-S.ar})`)
      n.legL.current?.setAttribute('transform', `translate(89 158) translate(0 ${-S.liftL}) rotate(${S.ll})`)
      n.legR.current?.setAttribute('transform', `translate(111 158) translate(0 ${-S.liftR}) rotate(${-S.lr})`)
    }
    const tick = (now: number) => {
      raf = 0
      // Idle CPU: a sleeping robot only breathes and a resting one only sways, so they redraw
      // less often; moves with real motion get the full rate. Every redraw repaints the window.
      const pose = live.current.pose
      const resting = CALM_POSES.has(pose) && now - poseStart > 700
      const light = document.documentElement.dataset.lowEnd === 'true'
      const fps = pose === 'sleep' ? 8 : resting ? (light ? 12 : 20) : (light && pose !== 'drag' ? 24 : 32)
      const frameMs = 1000 / fps
      if (now - last < frameMs - 4) { next(frameMs - (now - last) - 4); return }
      next(frameMs - 6)
      const dt = min(0.1, (now - last) / 1000)
      last = now
      const L = live.current
      if (L.pose !== poseName) { poseName = L.pose; poseStart = now }
      const t = (now - poseStart) / 1000
      const fr = frameFor(L.pose, t)
      const target: Rig = { ...REST, ...fr.rig, ...(L.pose === 'idle' && !L.paused && !motionOff.matches ? idleGesture(C.id, t) : {}) }
      if (!fr.lookFixed) {
        if (now > gazeAt) {
          gaze = Math.random() < 0.45 ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 4 }
          gazeAt = now + 1400 + Math.random() * 2800
        }
        target.gx += gaze.x
        target.gy += gaze.y
      }
      // Eyes lead the head, the body follows, then the arms settle.
      const body = 1 - exp(-dt * 16)
      const eyes = 1 - exp(-dt * 30)
      const arms = 1 - exp(-dt * 13)
      const head = 1 - exp(-dt * 20)
      for (const k of KEYS) {
        const a = k === 'gx' || k === 'gy' ? eyes : k === 'al' || k === 'ar' ? arms
          : k === 'hrot' || k === 'hy' ? head : body
        cur[k] += (target[k] - cur[k]) * a
      }
      // Snappy keys: squash and teleport scale shouldn't lag behind the beat.
      cur.sq += (target.sq - cur.sq) * 0.5
      cur.scale += (target.scale - cur.scale) * 0.5
      cur.alpha = target.alpha
      cur.spin = target.spin
      // Antenna: damped spring pushed by head rotation speed.
      const headVel = (cur.hrot - prevHrot) / dt
      prevHrot = cur.hrot
      antVel += ((cur.ant - antAngle) * 120 - antVel * 9 - headVel * 1.6) * dt
      antAngle = max(-50, min(50, antAngle + antVel * dt))
      apply()
      // Blink + eye gaze
      let blink = 1
      if (now > blinkAt) {
        const into = now - blinkAt
        if (into < 190) blink = blinkHeight(into)
        else blinkAt = now + 2200 + Math.random() * 3600
      }
      const blinkable = fr.expr === 'normal' || fr.expr === 'wide' || fr.expr === 'focus' || fr.expr === 'sleepy'
      n.eyes.current?.setAttribute('transform', `translate(${cur.gx} ${cur.gy}) translate(100 82) scale(1 ${blinkable ? blink : 1}) translate(-100 -82)`)
      if (n.mouth.current) n.mouth.current.setAttribute('ry', String(1.4 + min(1, L.mouth) * 5.5))
      // LED pulse (2.4 s) and the sleep Zzz drifting up (2.6 s, staggered), at this loop's pace.
      const secs = now / 1000
      const svg = n.root.current?.ownerSVGElement
      svg?.querySelector('.bolt-led')?.setAttribute('opacity', (0.775 + 0.225 * cos((secs / 2.4) * TAU)).toFixed(3))
      svg?.querySelectorAll('.bolt-zzz text').forEach((el, i) => {
        const p = (((secs - i * 0.5) % 2.6) + 2.6) % 2.6 / 2.6
        el.setAttribute('transform', `translate(0 ${(6 - 20 * ease(p)).toFixed(2)})`)
        el.setAttribute('opacity', (p < 0.3 ? p / 0.3 : 1 - (p - 0.3) / 0.7).toFixed(3))
      })
      const key = `${fr.expr}|${fr.mouth}|${(fr.props ?? []).join(',')}|${fr.led ?? ''}`
      if (key !== shown) { shown = key; setLook({ expr: fr.expr, mouth: fr.mouth, props: fr.props, led: fr.led }) }
      if (L.paused || document.hidden || motionOff.matches) {
        // Render the pose's settled end state once, then idle without burning CPU.
        const end = frameFor(L.pose, 10)
        const still: Rig = { ...REST, ...end.rig }
        for (const k of KEYS) cur[k] = still[k]
        antAngle = cur.ant
        antVel = 0
        prevHrot = cur.hrot
        n.eyes.current?.setAttribute('transform', `translate(${cur.gx} ${cur.gy})`)
        apply()
        const endKey = `${end.expr}|${end.mouth}|${(end.props ?? []).join(',')}|${end.led ?? ''}`
        if (endKey !== shown) { shown = endKey; setLook({ expr: end.expr, mouth: end.mouth, props: end.props, led: end.led }) }
        halt()
      }
    }
    alive = true
    next(0)
    const wake = () => { if (!alive && !live.current.paused && !document.hidden && !motionOff.matches) { alive = true; last = performance.now(); next(0) } }
    document.addEventListener('visibilitychange', wake)
    motionOff.addEventListener('change', wake)
    return () => { halt(); motionOff.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, species, headOnly, paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? pose : null])

  const props = useMemo(() => new Set(look.props ?? []), [look.props])
  const has = (p: Prop) => props.has(p)
  const ledColor = look.led === 'hot' ? '#ff5a4e' : look.led === 'dim' ? '#4a6a7a' : look.led === 'party' ? '#ffd34e' : '#5ff0a0'
  const eyes = look.expr === 'angry' ? '#ff5a4e' : (eyeColor ?? (style ? INK : C.eye))
  const label = style ? C.name + ", " + style[0] + ", " + pose : `KALKI ${robot ? 'robot' : C.name.toLowerCase()} companion, ${pose}`

  return (
    <SpeciesCtx.Provider value={C}>
    <OutfitCtx.Provider value={wear}>
    <svg
      width={size}
      height={size}
      viewBox={headOnly ? (style ? '28 0 144 134' : '52 30 96 92') : '0 0 200 200'}
      role="img"
      aria-label={label}
      className="bolt" data-pose={pose} data-species={C.id}
      data-paused={paused || undefined}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <radialGradient id={gradientId+"-bolt-portal"} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#62f3ff" stopOpacity="0" />
          <stop offset="70%" stopColor="#62f3ff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.95" />
        </radialGradient>
        <linearGradient id={gradientId+"-bolt-screen"} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d2742" />
          <stop offset="100%" stopColor={C.belly} />
        </linearGradient>
        <linearGradient id={gradientId+"-pet-lens"} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#62f3ff" />
          <stop offset="45%" stopColor="#7c5cff" />
          <stop offset="100%" stopColor="#ff6fb5" />
        </linearGradient>
      </defs>

      {!headOnly && has('portal') && (
        <g className="bolt-portal"><ellipse cx={100} cy={186} rx={62} ry={12} fill={`url(#${gradientId}-bolt-portal)`} stroke="#a78bfa" strokeWidth={3} /></g>
      )}
      {!headOnly && <ellipse ref={n.shadow} transform="translate(100 189)" cx={0} cy={0} rx={38} ry={6} fill="#000" opacity={0.22} />}

      <g ref={n.root}>
        {!headOnly && has('stool') && (
          <g>
            <rect x={76} y={166} width={48} height={8} rx={4} fill={C.inner} stroke={INK} strokeWidth={SW} />
            <path d="M82 174 L78 190 M118 174 L122 190" stroke={INK} strokeWidth={4} strokeLinecap="round" />
          </g>
        )}
        {!headOnly && style && !paused && pose === 'idle' && <Trails id={C.id}/>}
        <g ref={n.body}>
          {!headOnly && (
            <>
              <g ref={n.legL} transform="translate(89 158) rotate(4)"><Leg /></g>
              <g ref={n.legR} transform="translate(111 158) rotate(-4)"><Leg /></g>
              {style && wear.hoodie ? <Garment look={style} dye={wear.hoodie.main}/> : robot ? (
                <>
              {/* Torso */}
              <path d="M74 118 Q74 112 80 112 H120 Q126 112 126 118 V152 Q126 162 116 162 H84 Q74 162 74 152 Z" fill={C.fur} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
              <path d="M112 113 H120 Q125 113 125 118 V152 Q125 160 117 161 H108 Q118 150 112 113 Z" fill={C.shade} />
              <rect x={87} y={124} width={26} height={20} rx={6} fill={C.belly} stroke={INK} strokeWidth={2.6} />
              {C.chestCore ? <ChestCore C={C} ledColor={ledColor} /> : <circle cx={100} cy={134} r={4.6} fill={ledColor} className="bolt-led" />}
              <path d="M82 150 H90 M82 155 H90" stroke={INK} strokeOpacity={0.35} strokeWidth={2} strokeLinecap="round" />
              <path d="M79 118 Q80 115 84 115" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" fill="none" />
                </>
              ) : (
                <>
                  <Tail C={C} />
                  <path d="M76 124 Q74 110 88 110 H112 Q126 110 124 124 V150 Q124 162 110 162 H90 Q76 162 76 150 Z" fill={C.fur} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
                  {C.id === 'panda' && <path d="M77 122 Q78 112 90 112 H110 Q122 112 123 122 V128 H77 Z" fill={C.inner} />}
                  <ellipse cx={100} cy={142} rx={15} ry={15} fill={C.belly} />
                  {C.chestCore && C.chestCore !== 'none' && C.chestCore !== 'led' && <ChestCore C={C} ledColor={ledColor} />}
                </>
              )}
              {!style && wear.hoodie && <Hoodie H={wear.hoodie} robot={robot} led={ledColor} />}
              {C.id === 'bolt' && wear.hoodie && <g strokeLinejoin="round">
                <path d="M80 117 Q100 126 120 117 L117 123 Q100 132 83 123Z" fill="#316be6" stroke={INK} strokeWidth="2"/>
                <path d="M101 122L91 138H99L96 149L110 132H102L107 122Z" fill="#76f6ff" stroke={INK} strokeWidth="2"/>
              </g>}
              {has('guitar') && (
                <g transform="translate(100 140) rotate(-28)">
                  <path d="M-8 -8 L44 -8" stroke={INK} strokeWidth={6} strokeLinecap="round" />
                  <path d="M-8 -8 L44 -8" stroke="#a46b3c" strokeWidth={2.4} strokeLinecap="round" />
                  <path d="M-22 -16 Q-6 -22 -6 -8 Q-6 6 -22 2 Q-34 -2 -34 -8 Q-34 -14 -22 -16 Z" fill="#ff5a4e" stroke={INK} strokeWidth={SW} />
                  <circle cx={-18} cy={-8} r={3.4} fill={INK} />
                </g>
              )}
              {has('laptop') && (
                <g>
                  <path d="M72 140 L80 118 H120 L128 140 Z" fill="#c9d2e3" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
                  <circle cx={100} cy={129} r={3} fill="#fff" opacity={0.7} />
                  <rect x={66} y={139} width={68} height={6} rx={3} fill="#aeb8cc" stroke={INK} strokeWidth={SW} />
                </g>
              )}
            </>
          )}

          {/* Head */}
          <g ref={n.head}>
            {style ? <Portrait look={style} goggles={wear.goggles}/> : robot ? (
              <>
            <Ears C={C} />
            {C.id === 'bolt' && <g stroke={INK} strokeWidth={SW} strokeLinejoin="round">
              <path d="M60 79 Q52 77 52 50 L75 64 M140 79 Q148 77 148 50 L125 64" fill="#304f8c"/>
              <path d="M55 57 L60 64 M145 57 L140 64" stroke="#62f3ff" strokeWidth={3} strokeLinecap="round"/>
            </g>}
            <g ref={n.ant}>
              <path d="M100 54 Q99 46 100 38" stroke={INK} strokeWidth={3.2} fill="none" strokeLinecap="round" />
              <circle cx={100} cy={35} r={6} fill={look.led === 'hot' ? '#ff5a4e' : C.inner} stroke={INK} strokeWidth={SW} />
              <circle cx={98} cy={33} r={1.8} fill="#fff" opacity={0.8} />
            </g>
            <circle cx={57} cy={84} r={9} fill={C.inner} stroke={INK} strokeWidth={SW} />
            <circle cx={143} cy={84} r={9} fill={C.inner} stroke={INK} strokeWidth={SW} />
            {C.id === 'bolt' && <g fill="#224478" stroke={INK} strokeWidth={3}>
              <rect x={47} y={71} width={16} height={27} rx={7}/>
              <rect x={137} y={71} width={16} height={27} rx={7}/>
              <path d="M53 79V89 M147 79V89" stroke="#68f7ff" strokeLinecap="round"/>
            </g>}
            <rect x={60} y={53} width={80} height={62} rx={24} fill={C.fur} stroke={INK} strokeWidth={SW} />
            <path d="M120 56 Q138 60 138 84 Q138 108 118 113 Q132 96 128 72 Q126 62 120 56 Z" fill={C.shade} />
            <rect x={68} y={62} width={64} height={44} rx={15} fill={`url(#${gradientId}-bolt-screen)`} stroke={INK} strokeWidth={2.8} />
            {C.id === 'bolt' && <g>
              <path d="M72 81Q72 66 83 66H118L111 73Q92 69 72 81" fill="#608ad4" opacity=".32"/>
              <path d="M74 93l2-3m2 3 2-3m40 3 2-3m2 3 2-3" stroke="#ff9b64" strokeWidth="2" strokeLinecap="round"/>
              <path d="M90 110H110" stroke="#4773de" strokeWidth={2.5} strokeLinecap="round"/>
            </g>}
            <path d="M74 70 Q76 66 82 66" stroke="#fff" strokeOpacity={0.35} strokeWidth={2.6} fill="none" strokeLinecap="round" />
            <path d="M68 60 Q70 56 76 56" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <Ears C={C} />
                <g ref={n.ant}>
                  {C.id === 'bunny' && (
                    <g strokeLinejoin="round">
                      <path d="M88 58 Q76 22 85 6 Q98 12 97 56 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
                      <path d="M112 58 Q124 22 115 6 Q102 12 103 56 Z" fill={C.fur} stroke={INK} strokeWidth={SW} />
                      <path d="M89 50 Q82 26 87 14 Q93 18 93 50 Z" fill={C.inner} />
                      <path d="M111 50 Q118 26 113 14 Q107 18 107 50 Z" fill={C.inner} />
                    </g>
                  )}
                </g>
                <ellipse cx={100} cy={85} rx={42} ry={34} fill={C.fur} stroke={INK} strokeWidth={SW} />
                <path d="M124 58 Q142 70 141 88 Q138 110 116 118 Q132 100 130 80 Q128 66 124 58 Z" fill={C.shade} opacity={0.7} />
                <DogEars C={C} />
                <Face C={C} />
                <path d="M68 70 Q72 60 82 57" stroke="#fff" strokeOpacity={0.6} strokeWidth={2.4} fill="none" strokeLinecap="round" />
              </>
            )}
            {!style && wear.goggles && <Goggles robot={robot} gradientId={gradientId} />}
            <g ref={n.eyes}>
              <Eyes expr={look.expr} color={eyes} />
            </g>
            {(look.expr === 'happy' || look.expr === 'star' || look.expr === 'closed') && (
              <g fill="#ff7aa8" opacity={0.55}><ellipse cx={77} cy={96} rx={5} ry={2.6} /><ellipse cx={123} cy={96} rx={5} ry={2.6} /></g>
            )}
            <Mouth kind={look.mouth} mouthRef={n.mouth} color={robot && !style ? eyes : INK} />
            {has('headphones') && (
              <g>
                <path d="M56 80 Q56 44 100 44 Q144 44 144 80" stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" />
                <path d="M56 80 Q56 44 100 44 Q144 44 144 80" stroke="#7c5cff" strokeWidth={3.6} fill="none" strokeLinecap="round" />
                <rect x={47} y={72} width={14} height={24} rx={6} fill="#7c5cff" stroke={INK} strokeWidth={SW} />
                <rect x={139} y={72} width={14} height={24} rx={6} fill="#7c5cff" stroke={INK} strokeWidth={SW} />
              </g>
            )}
          </g>
          {!headOnly && (
            <>
              <g ref={n.armL} transform="translate(76 124) rotate(14)">
                <Arm side={1}>
                  {has('watch') && !wear.watch && <rect x={-6} y={17} width={12} height={7} rx={2} fill="#62f3ff" stroke={INK} strokeWidth={2.4} />}
                  {has('popcorn') && (
                    <g transform="translate(0 34)">
                      <path d="M-10 -6 L10 -6 L7 14 L-7 14 Z" fill="#fff" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
                      <path d="M-4 -6 L-3 14 M4 -6 L3 14" stroke="#ff5a4e" strokeWidth={3} />
                      <circle cx={-5} cy={-9} r={4} fill="#ffe9a8" stroke={INK} strokeWidth={1.8} />
                      <circle cx={3} cy={-10} r={4.5} fill="#ffe9a8" stroke={INK} strokeWidth={1.8} />
                    </g>
                  )}
                </Arm>
              </g>
              <g ref={n.armR} transform="translate(124 124) rotate(-14)">
                <Arm side={-1}>
                  {has('mug') && (
                    <g transform="translate(4 32)">
                      <rect x={-2} y={-9} width={15} height={16} rx={3} fill="#fff" stroke={INK} strokeWidth={2.6} />
                      <path d="M13 -5 q6 0 6 5 t-6 5" stroke={INK} strokeWidth={2.4} fill="none" />
                      <path d="M2 -14 q-2 -4 1 -7 M8 -14 q-2 -4 1 -7" stroke="#cfd6e4" strokeWidth={2} fill="none" strokeLinecap="round" className="bolt-steam" />
                    </g>
                  )}
                  {has('cloth') && <path d="M-8 30 Q-2 22 8 28 Q12 36 4 40 Q-6 42 -8 30 Z" fill="#62f3ff" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />}
                  {has('lens') && (
                    <g transform="translate(0 38)">
                      <path d="M0 -4 L0 6" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />
                      <circle cx={0} cy={15} r={10} fill="#bff8ff" fillOpacity={0.45} stroke={INK} strokeWidth={SW} />
                    </g>
                  )}
                </Arm>
              </g>
            </>
          )}
        </g>
      </g>

      {/* Effects are not mirrored with the body so text and notes read the right way. */}
      {!headOnly && (
        <g pointerEvents="none">
          {has('zzz') && (
            <g className="bolt-zzz" fill="#cfe9ff" stroke={INK} strokeWidth={1.4} fontWeight={900} fontFamily="system-ui, sans-serif">
              <text x={142} y={52} fontSize={16}>Z</text>
              <text x={156} y={36} fontSize={12}>z</text>
              <text x={166} y={24} fontSize={9}>z</text>
            </g>
          )}
          {has('notes') && (
            <g className="bolt-notes" fill="#7c5cff" stroke={INK} strokeWidth={1.2}>
              <text x={36} y={60} fontSize={18}>♪</text>
              <text x={152} y={46} fontSize={20}>♫</text>
            </g>
          )}
          {(has('steam') || has('bigSteam')) && (
            <g className="bolt-puff" fill="#e9edf5" stroke={INK} strokeWidth={2}>
              <circle cx={48} cy={50} r={has('bigSteam') ? 9 : 6} />
              <circle cx={152} cy={46} r={has('bigSteam') ? 10 : 6} />
              {has('bigSteam') && <circle cx={160} cy={30} r={6} />}
            </g>
          )}
          {has('question') && <text x={146} y={46} fontSize={24} fontWeight={900} fill="#ffd34e" stroke={INK} strokeWidth={1.6} className="bolt-pop">?</text>}
          {has('bang') && <text x={146} y={46} fontSize={26} fontWeight={900} fill="#ff5a4e" stroke={INK} strokeWidth={1.6} className="bolt-pop">!</text>}
          {has('lines') && (
            <g stroke="#cfe9ff" strokeWidth={3} strokeLinecap="round" opacity={0.8} transform={facing === -1 ? 'translate(200 0) scale(-1 1)' : undefined}>
              <path d="M30 110 H54 M22 128 H50 M34 146 H56" />
            </g>
          )}
          {has('confetti') && (
            <g className="bolt-confetti">
              {[[40, 40, '#ffd34e'], [62, 22, '#ff6b9a'], [138, 24, '#62f3ff'], [160, 44, '#7c5cff'], [100, 14, '#5ff0a0']].map(([x, y, c], i) => (
                <rect key={i} x={x as number} y={y as number} width={7} height={4} rx={1} fill={c as string} transform={`rotate(${i * 37} ${x} ${y})`} />
              ))}
            </g>
          )}
        </g>
      )}
    </svg>
    </OutfitCtx.Provider>
    </SpeciesCtx.Provider>
  )
}
