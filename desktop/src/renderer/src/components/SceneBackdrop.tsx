/**
 * The illustrated backdrops behind the main window (Pro and Ultra scenes; see shared/theme.ts).
 * Pure SVG drawn here, no image files. Motion is CSS (twinkle, flicker, drift) on a few dozen
 * elements, paused for reduced motion and throttled by Chromium when the window is hidden.
 * `mini` draws the same art small, for the picker in Settings.
 */
import { memo, type ReactNode } from 'react'
import type { SceneId } from '../../../shared/theme'

/** Deterministic scatter, so the stars sit in the same place every launch. */
function scatter(seed: number, n: number): Array<[number, number, number]> {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  return Array.from({ length: n }, () => [rnd(), rnd(), rnd()] as [number, number, number])
}

function Stars({ seed, n, maxY, pixel = false, color = '#fff' }: { seed: number; n: number; maxY: number; pixel?: boolean; color?: string }) {
  return (
    <g fill={color}>
      {scatter(seed, n).map(([x, y, r], i) => {
        const cx = x * 1600
        const cy = y * maxY
        const size = 1 + r * 2.4
        const cls = i % 3 === 0 ? 'kl-sc-twinkle' : undefined
        const style = cls ? { animationDelay: `${(r * 4).toFixed(2)}s` } : undefined
        return pixel
          ? <rect key={i} x={Math.round(cx / 4) * 4} y={Math.round(cy / 4) * 4} width={size > 2.4 ? 6 : 3} height={size > 2.4 ? 6 : 3} className={cls} style={style} opacity={0.55 + r * 0.45} />
          : <circle key={i} cx={cx} cy={cy} r={size * 0.75} className={cls} style={style} opacity={0.4 + r * 0.6} />
      })}
    </g>
  )
}

/** A stepped (pixel) mountain ridge from a list of heights. */
function pixelRidge(heights: number[], base: number, step: number): string {
  const w = 1600 / (heights.length - 1)
  let d = `M0 ${base}`
  heights.forEach((h, i) => {
    const x = Math.round((i * w) / step) * step
    const y = Math.round((base - h) / step) * step
    d += ` L${x} ${y} L${Math.round(((i + 1) * w) / step) * step} ${y}`
  })
  return `${d} L1600 ${base} Z`
}

function pixelPine(x: number, base: number, h: number, fill: string): ReactNode {
  const tiers = 5
  const parts: ReactNode[] = []
  for (let i = 0; i < tiers; i++) {
    const w = (h * 0.42 * (tiers - i)) / tiers
    const y = base - h + (i * h) / tiers
    parts.push(<rect key={i} x={x - w / 2} y={y} width={w} height={h / tiers + 2} />)
  }
  return <g key={`${x}-${h}`} fill={fill}>{parts}<rect x={x - 5} y={base - 4} width={10} height={14} /></g>
}

function Campfire() {
  return (
    <>
      <defs>
        <linearGradient id="sc-cf-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1026" />
          <stop offset="55%" stopColor="#1c1838" />
          <stop offset="100%" stopColor="#3a2234" />
        </linearGradient>
        <radialGradient id="sc-cf-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb057" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ff7a1a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-cf-moonglow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#bcd4ff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#bcd4ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-cf-sky)" />
      <Stars seed={7} n={90} maxY={520} pixel />
      <circle cx="1180" cy="170" r="150" fill="url(#sc-cf-moonglow)" />
      <g shapeRendering="crispEdges">
        <circle cx="1180" cy="170" r="62" fill="#dfe8ff" />
        <rect x="1150" y="140" width="16" height="12" fill="#b9c6e6" />
        <rect x="1196" y="186" width="20" height="14" fill="#b9c6e6" />
        <rect x="1170" y="202" width="10" height="8" fill="#b9c6e6" />
        <path d={pixelRidge([90, 160, 120, 210, 150, 240, 180, 130, 200, 110, 160, 90], 900, 12)} fill="#33285a" />
        <path d={pixelRidge([60, 110, 90, 140, 100, 70, 120, 150, 95, 130, 80, 60], 900, 12)} fill="#251c40" />
        {[60, 150, 240, 1380, 1470, 1550].map((x, i) => pixelPine(x, 860, 220 + (i % 3) * 40, "#1a1230"))}
        <rect x="0" y="840" width="1600" height="60" fill="#0f0b16" />
      </g>
      <g transform="translate(1290 830)">
        <circle cx="0" cy="-20" r="160" fill="url(#sc-cf-glow)" className="kl-sc-flicker" />
        <g shapeRendering="crispEdges">
          <rect x="-46" y="-8" width="92" height="12" fill="#6b3b22" transform="rotate(-12)" />
          <rect x="-46" y="-8" width="92" height="12" fill="#7d4728" transform="rotate(12)" />
          <g className="kl-sc-flame">
            <rect x="-20" y="-44" width="40" height="36" fill="#ff7a1a" />
            <rect x="-12" y="-70" width="24" height="28" fill="#ffa23a" />
            <rect x="-6" y="-88" width="12" height="20" fill="#ffd27a" />
            <rect x="-30" y="-28" width="12" height="20" fill="#ff5a1a" />
            <rect x="18" y="-32" width="12" height="24" fill="#ff5a1a" />
          </g>
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={-24 + i * 12} y={-100} width="4" height="4" fill="#ffcf7a" className="kl-sc-ember" style={{ animationDelay: `${i * 0.6}s` }} />
          ))}
        </g>
      </g>
    </>
  )
}

function Synthwave() {
  const lines = Array.from({ length: 13 }, (_, i) => i)
  return (
    <>
      <defs>
        <linearGradient id="sc-sw-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a0420" />
          <stop offset="55%" stopColor="#2a0b4a" />
          <stop offset="72%" stopColor="#7a1468" />
        </linearGradient>
        <linearGradient id="sc-sw-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe46b" />
          <stop offset="60%" stopColor="#ff6a8a" />
          <stop offset="100%" stopColor="#d1147f" />
        </linearGradient>
        <clipPath id="sc-sw-cut">
          <rect x="0" y="0" width="1600" height="470" />
          {[480, 500, 518, 534, 548, 560].map((y, i) => <rect key={y} x="0" y={y} width="1600" height={12 - i * 1.6} />)}
        </clipPath>
        <linearGradient id="sc-sw-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1a0630" />
          <stop offset="100%" stopColor="#05020c" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-sw-sky)" />
      <Stars seed={3} n={70} maxY={420} />
      <circle cx="800" cy="470" r="200" fill="url(#sc-sw-sun)" clipPath="url(#sc-sw-cut)" />
      <path d="M0 600 L180 470 L300 540 L460 430 L620 560 L700 600 Z M900 600 L1040 500 L1180 560 L1320 440 L1460 530 L1600 480 L1600 600 Z" fill="#14062a" stroke="#ff4fd8" strokeWidth="2" strokeOpacity="0.7" />
      <rect x="0" y="600" width="1600" height="300" fill="url(#sc-sw-floor)" />
      <g stroke="#ff4fd8" strokeOpacity="0.55" strokeWidth="2">
        {lines.map((i) => <line key={i} x1={800 + (i - 6) * 40} y1="600" x2={800 + (i - 6) * 260} y2="900" />)}
      </g>
      <g stroke="#22e3ff" strokeOpacity="0.5" strokeWidth="2" className="kl-sc-grid">
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1="0" x2="1600" y1={600 + i * i * 4.4} y2={600 + i * i * 4.4} />)}
      </g>
      <line x1="0" x2="1600" y1="600" y2="600" stroke="#ff9bf0" strokeWidth="3" />
    </>
  )
}

function Aurora() {
  return (
    <>
      <defs>
        <linearGradient id="sc-au-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#020a14" />
          <stop offset="60%" stopColor="#06202a" />
          <stop offset="100%" stopColor="#0b2b33" />
        </linearGradient>
        <linearGradient id="sc-au-band1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="0" />
          <stop offset="45%" stopColor="#5eead4" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sc-au-band2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity="0" />
          <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#5eead4" stopOpacity="0" />
        </linearGradient>
        <filter id="sc-au-blur"><feGaussianBlur stdDeviation="18" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-au-sky)" />
      <Stars seed={11} n={110} maxY={560} />
      <g filter="url(#sc-au-blur)">
        <path className="kl-sc-drift" d="M-100 260 C200 120 420 380 760 220 C1040 90 1280 300 1700 160 L1700 420 C1280 520 1040 330 760 460 C420 600 200 380 -100 500 Z" fill="url(#sc-au-band1)" />
        <path className="kl-sc-drift kl-sc-drift-slow" d="M-100 180 C260 300 520 100 860 240 C1140 360 1380 160 1700 260 L1700 380 C1380 300 1140 480 860 380 C520 240 260 440 -100 320 Z" fill="url(#sc-au-band2)" />
      </g>
      <path d="M0 900 L0 640 L180 520 L300 600 L470 440 L620 590 L760 500 L900 620 L1080 470 L1240 600 L1400 520 L1600 640 L1600 900 Z" fill="#0d2430" />
      <path d="M470 440 L520 486 L500 500 L450 470 Z M1080 470 L1130 512 L1104 524 L1050 500 Z M180 520 L226 556 L200 566 Z" fill="#e6f6ff" opacity="0.85" />
      <path d="M0 900 L0 720 L260 640 L520 740 L800 660 L1100 760 L1360 680 L1600 740 L1600 900 Z" fill="#07161e" />
      <rect x="0" y="800" width="1600" height="100" fill="#05121a" />
      <rect x="0" y="800" width="1600" height="6" fill="#5eead4" opacity="0.18" />
    </>
  )
}

function Space() {
  return (
    <>
      <defs>
        <radialGradient id="sc-sp-neb1" cx="30%" cy="35%" r="45%">
          <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-sp-neb2" cx="72%" cy="60%" r="40%">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-sp-neb3" cx="55%" cy="20%" r="30%">
          <stop offset="0%" stopColor="#ec4899" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#ec4899" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-sp-planet" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#fcd9a8" />
          <stop offset="55%" stopColor="#c77d4a" />
          <stop offset="100%" stopColor="#3b1d16" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="#05030d" />
      <rect width="1600" height="900" fill="url(#sc-sp-neb1)" className="kl-sc-breathe" />
      <rect width="1600" height="900" fill="url(#sc-sp-neb2)" />
      <rect width="1600" height="900" fill="url(#sc-sp-neb3)" />
      <Stars seed={21} n={160} maxY={900} />
      <Stars seed={42} n={40} maxY={900} color="#c4b5fd" />
      <g transform="translate(1240 640)">
        <ellipse cx="0" cy="0" rx="230" ry="46" fill="none" stroke="#e8c9a0" strokeOpacity="0.35" strokeWidth="14" transform="rotate(-16)" />
        <circle cx="0" cy="0" r="120" fill="url(#sc-sp-planet)" />
        <path d="M-226 26 A230 46 0 0 0 226 -26" fill="none" stroke="#f4dcb8" strokeOpacity="0.6" strokeWidth="10" transform="rotate(-16)" />
      </g>
      <circle cx="260" cy="220" r="26" fill="#9ca3af" />
      <circle cx="252" cy="212" r="26" fill="#d1d5db" />
      <line x1="300" y1="120" x2="440" y2="190" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" className="kl-sc-shoot" />
    </>
  )
}

function Sakura() {
  const petals = scatter(5, 18)
  return (
    <>
      <defs>
        <linearGradient id="sc-sk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d1030" />
          <stop offset="50%" stopColor="#5a2346" />
          <stop offset="85%" stopColor="#c85a6e" />
          <stop offset="100%" stopColor="#f29f8a" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-sk-sky)" />
      <Stars seed={9} n={40} maxY={300} />
      <circle cx="420" cy="560" r="70" fill="#ffd7c2" opacity="0.9" />
      <path d="M560 760 L900 380 Q940 350 980 380 L1320 760 Z" fill="#3a1d3c" />
      <path d="M900 380 Q940 350 980 380 L1040 450 Q1010 440 990 462 Q960 432 940 460 Q915 434 880 452 Z" fill="#f3e6f0" />
      <path d="M0 900 L0 740 Q400 680 800 760 Q1200 690 1600 740 L1600 900 Z" fill="#1c0f22" />
      <g stroke="#2a1420" strokeWidth="14" strokeLinecap="round" fill="none">
        <path d="M1600 60 Q1400 120 1300 240 Q1240 310 1150 330" />
        <path d="M1420 110 Q1440 200 1400 270" strokeWidth="8" />
      </g>
      <g fill="#ffb3c7">
        {scatter(13, 26).map(([x, y, r], i) => (
          <circle key={i} cx={1150 + x * 430} cy={60 + y * 290 - x * 60} r={10 + r * 14} opacity={0.75 + r * 0.25} />
        ))}
      </g>
      <g fill="#ffc6d5">
        {petals.map(([x, y, r], i) => (
          <ellipse key={i} cx={x * 1600} cy={-20} rx={6} ry={4} className="kl-sc-petal" style={{ animationDelay: `${(y * 12).toFixed(2)}s`, animationDuration: `${(10 + r * 8).toFixed(1)}s` }} />
        ))}
      </g>
    </>
  )
}

const ART: Record<Exclude<SceneId, ''>, () => ReactNode> = {
  campfire: Campfire,
  synthwave: Synthwave,
  aurora: Aurora,
  space: Space,
  sakura: Sakura,
}

export const SceneArt = memo(function SceneArt({ scene, className, align = 'xMidYMid' }: { scene: SceneId; className?: string; align?: 'xMidYMid' | 'xMaxYMid' | 'xMinYMid' }) {
  if (!scene) return null
  const Art = ART[scene]
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio={`${align} slice`} className={className} aria-hidden="true">
      <Art />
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
