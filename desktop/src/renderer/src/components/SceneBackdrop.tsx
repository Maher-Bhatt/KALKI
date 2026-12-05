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

function Rain() {
  const drops = scatter(19, 70)
  const back = [[0, 380, 130], [120, 300, 110], [230, 420, 90], [330, 250, 140], [470, 360, 120], [600, 300, 90], [700, 430, 130], [840, 270, 120], [960, 340, 100], [1060, 200, 150], [1210, 320, 110], [1320, 260, 130], [1450, 370, 150]]
  const front = [[40, 500, 170], [230, 430, 150], [400, 560, 130], [560, 470, 160], [930, 520, 150], [1100, 410, 190], [1310, 480, 160], [1470, 540, 140]]
  return (
    <>
      <defs>
        <linearGradient id="sc-rn-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#030712" />
          <stop offset="50%" stopColor="#0a1a33" />
          <stop offset="100%" stopColor="#1b3557" />
        </linearGradient>
        <radialGradient id="sc-rn-haze" cx="70%" cy="62%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-rn-neon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f472b6" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-rn-lamp" cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-rn-street" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0c1a2e" />
          <stop offset="100%" stopColor="#040a14" />
        </linearGradient>
        <filter id="sc-rn-blur"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-rn-sky)" />
      <rect width="1600" height="900" fill="url(#sc-rn-haze)" className="kl-sc-breathe" />
      <g fill="#10223b">
        {back.map(([x, y, w]) => <rect key={`b${x}`} x={x} y={y} width={w} height={760 - y} />)}
      </g>
      <g fill="#7dd3fc" opacity="0.32">
        {back.flatMap(([x, y, w], b) => scatter(50 + b, 6).map(([a, c], i) => (
          <rect key={`bw${b}-${i}`} x={x + 10 + Math.floor(a * (w - 24) / 12) * 12} y={y + 16 + Math.floor(c * (720 - y) / 22) * 22} width="6" height="9" />
        )))}
      </g>
      <g fill="#060f1e">
        {front.map(([x, y, w]) => <rect key={`f${x}`} x={x} y={y} width={w} height={780 - y} />)}
        <rect x="1160" y="360" width="6" height="52" />
        <rect x="270" y="384" width="4" height="48" />
      </g>
      <g>
        {front.flatMap(([x, y, w], b) => scatter(90 + b, 10).map(([a, c, r], i) => (
          <rect
            key={`fw${b}-${i}`}
            x={x + 12 + Math.floor(a * (w - 30) / 18) * 18}
            y={y + 20 + Math.floor(c * (740 - y) / 30) * 30}
            width="10" height="14" rx="1"
            fill={r > 0.7 ? '#38bdf8' : '#fcd34d'}
            opacity={0.5 + r * 0.45}
            className={i % 4 === 0 ? 'kl-sc-twinkle' : undefined}
            style={i % 4 === 0 ? { animationDelay: `${(r * 5).toFixed(2)}s` } : undefined}
          />
        )))}
      </g>
      <g transform="translate(985 600)">
        <circle r="120" fill="url(#sc-rn-neon)" className="kl-sc-flicker" />
        <rect x="-62" y="-20" width="124" height="40" rx="8" fill="none" stroke="#f9a8d4" strokeWidth="4" />
        <rect x="-44" y="-4" width="88" height="8" rx="4" fill="#f9a8d4" opacity="0.85" />
      </g>
      <rect x="0" y="780" width="1600" height="120" fill="url(#sc-rn-street)" />
      <g filter="url(#sc-rn-blur)" opacity="0.55">
        <rect x="960" y="790" width="50" height="90" fill="#f472b6" />
        <rect x="1140" y="790" width="22" height="80" fill="#fcd34d" />
        <rect x="610" y="790" width="18" height="70" fill="#38bdf8" />
        <rect x="300" y="790" width="16" height="60" fill="#fcd34d" />
        <rect x="1360" y="790" width="20" height="74" fill="#38bdf8" />
      </g>
      <g>
        <rect x="738" y="560" width="8" height="222" fill="#09182c" />
        <rect x="716" y="552" width="52" height="10" rx="5" fill="#09182c" />
        <circle cx="754" cy="566" r="9" fill="#fde68a" />
        <path d="M754 566 L640 790 L868 790 Z" fill="url(#sc-rn-lamp)" />
      </g>
      <g stroke="#bae6fd" strokeWidth="1.8" strokeLinecap="round" opacity="0.55">
        {drops.map(([x, y, r], i) => {
          const sx = x * 1720
          const len = 36 + r * 40
          return (
            <line
              key={i}
              x1={sx} y1={-100} x2={sx - 16} y2={-100 + len}
              className="kl-sc-rain"
              style={{ animationDelay: `-${(y * (0.9 + r * 0.7)).toFixed(2)}s`, animationDuration: `${(0.9 + r * 0.7).toFixed(2)}s` }}
            />
          )
        })}
      </g>
    </>
  )
}

function Golden() {
  const fireflies = scatter(29, 26)
  return (
    <>
      <defs>
        <linearGradient id="sc-gd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d1030" />
          <stop offset="38%" stopColor="#5b2245" />
          <stop offset="62%" stopColor="#c2513a" />
          <stop offset="80%" stopColor="#f59e42" />
          <stop offset="100%" stopColor="#fcd581" />
        </linearGradient>
        <radialGradient id="sc-gd-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff4c2" />
          <stop offset="60%" stopColor="#ffd36b" />
          <stop offset="100%" stopColor="#ff9a3c" />
        </radialGradient>
        <radialGradient id="sc-gd-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffcf73" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#ff8a3c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-gd-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe2b8" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffe2b8" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#ffe2b8" stopOpacity="0" />
        </linearGradient>
        <filter id="sc-gd-blur"><feGaussianBlur stdDeviation="10" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-gd-sky)" />
      <circle cx="1040" cy="560" r="300" fill="url(#sc-gd-halo)" className="kl-sc-breathe" />
      <circle cx="1040" cy="560" r="92" fill="url(#sc-gd-sun)" />
      <g fill="none" stroke="#2a1426" strokeWidth="3" strokeLinecap="round" opacity="0.7">
        <path d="M380 250 q12 -10 24 0 q12 -10 24 0" />
        <path d="M440 220 q9 -8 18 0 q9 -8 18 0" />
        <path d="M330 290 q8 -7 16 0 q8 -7 16 0" />
      </g>
      <path d="M0 600 C180 540 320 560 480 590 C640 620 760 560 920 572 C1100 586 1240 540 1400 556 C1500 566 1560 580 1600 590 L1600 900 L0 900 Z" fill="#b2553f" opacity="0.85" />
      <rect x="-50" y="560" width="1700" height="90" fill="url(#sc-gd-mist)" filter="url(#sc-gd-blur)" className="kl-sc-drift" />
      <path d="M0 660 C160 620 300 640 460 676 C620 712 760 650 940 660 C1120 670 1260 624 1420 640 C1520 650 1570 664 1600 670 L1600 900 L0 900 Z" fill="#7a2f3a" />
      <rect x="-50" y="650" width="1700" height="70" fill="url(#sc-gd-mist)" filter="url(#sc-gd-blur)" className="kl-sc-drift kl-sc-drift-slow" />
      <path d="M0 740 C200 700 380 724 560 752 C760 782 900 720 1080 730 C1260 740 1420 706 1600 720 L1600 900 L0 900 Z" fill="#45192e" />
      <path d="M0 820 C240 790 460 806 700 830 C940 852 1180 800 1600 812 L1600 900 L0 900 Z" fill="#220c1c" />
      <g fill="#220c1c">
        <rect x="257" y="640" width="12" height="190" />
        <circle cx="263" cy="620" r="62" />
        <circle cx="216" cy="652" r="42" />
        <circle cx="312" cy="648" r="46" />
        <circle cx="262" cy="574" r="40" />
      </g>
      <g fill="#ffe9a8">
        {fireflies.map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x * 1600} cy={640 + y * 240} r={2 + r * 2.4}
            className="kl-sc-firefly"
            style={{ animationDelay: `${(r * 5).toFixed(2)}s`, animationDuration: `${(4 + r * 4).toFixed(1)}s` }}
          />
        ))}
      </g>
    </>
  )
}

function Ocean() {
  const orbs = scatter(61, 34)
  return (
    <>
      <defs>
        <linearGradient id="sc-oc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#020617" />
          <stop offset="100%" stopColor="#0b2a3a" />
        </linearGradient>
        <linearGradient id="sc-oc-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06303b" />
          <stop offset="100%" stopColor="#010b10" />
        </linearGradient>
        <radialGradient id="sc-oc-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#d9fbff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#d9fbff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-oc-wave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0" />
          <stop offset="30%" stopColor="#5eead4" stopOpacity="0.95" />
          <stop offset="70%" stopColor="#22d3ee" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
        </linearGradient>
        <filter id="sc-oc-glow"><feGaussianBlur stdDeviation="7" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-oc-sky)" />
      <Stars seed={13} n={120} maxY={440} />
      <circle cx="420" cy="200" r="150" fill="url(#sc-oc-moon)" />
      <circle cx="420" cy="200" r="46" fill="#e6fbff" />
      <path d="M0 450 L1600 450 L1600 900 L0 900 Z" fill="url(#sc-oc-sea)" />
      <g fill="#cffafe" opacity="0.5">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect key={i} x={420 - (40 - i * 3) - (i % 2) * 14} y={466 + i * 26} width={(80 - i * 6) + (i % 2) * 28} height="3" rx="1.5" className="kl-sc-twinkle" style={{ animationDelay: `${i * 0.45}s` }} />
        ))}
      </g>
      <path d="M1080 450 L1120 400 L1170 420 L1240 360 L1300 410 L1360 450 Z" fill="#031820" />
      <g fill="none" strokeLinecap="round">
        {[
          ['M-40 640 C240 610 420 660 700 632 C980 604 1180 652 1640 620', 0],
          ['M-40 720 C260 690 520 748 820 714 C1100 682 1320 736 1640 704', 1.6],
          ['M-40 800 C300 770 600 828 900 794 C1180 762 1400 812 1640 786', 3.1],
        ].map(([d, delay], i) => (
          <g key={i} className="kl-sc-breathe" style={{ animationDelay: `${delay}s` }}>
            <path d={d as string} stroke="url(#sc-oc-wave)" strokeWidth="14" opacity="0.5" filter="url(#sc-oc-glow)" />
            <path d={d as string} stroke="url(#sc-oc-wave)" strokeWidth="3" />
          </g>
        ))}
      </g>
      <path d="M0 850 C320 828 640 860 960 842 C1220 828 1420 852 1600 840 L1600 900 L0 900 Z" fill="#020c10" />
      <path d="M0 850 C320 828 640 860 960 842 C1220 828 1420 852 1600 840" fill="none" stroke="#5eead4" strokeWidth="2.5" opacity="0.6" filter="url(#sc-oc-glow)" />
      <g fill="#67e8f9">
        {orbs.map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x * 1600} cy={560 + y * 340} r={1.6 + r * 3}
            className="kl-sc-orb"
            style={{ animationDelay: `-${(y * (8 + r * 7)).toFixed(2)}s`, animationDuration: `${(8 + r * 7).toFixed(1)}s` }}
          />
        ))}
      </g>
    </>
  )
}

const GLYPHS = 'アイウエオカキクケコサシスセソ0123456789KALKI'
function Matrix() {
  const cols = scatter(77, 44)
  return (
    <>
      <defs>
        <radialGradient id="sc-mx-glow" cx="50%" cy="60%" r="60%">
          <stop offset="0%" stopColor="#14532d" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#020604" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-mx-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#052e16" />
          <stop offset="100%" stopColor="#010402" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="#010402" />
      <rect width="1600" height="900" fill="url(#sc-mx-glow)" className="kl-sc-breathe" />
      <g fontFamily="'Cascadia Mono', Consolas, monospace" fontSize="22" textAnchor="middle">
        {cols.map(([x, y, r], c) => {
          const len = 10 + Math.floor(r * 12)
          const cx = Math.round(x * 64) * 25
          return (
            <g
              key={c}
              className="kl-sc-cascade"
              style={{ animationDelay: `-${(y * (4 + r * 5)).toFixed(2)}s`, animationDuration: `${(4 + r * 5).toFixed(1)}s` }}
            >
              {Array.from({ length: len }, (_, i) => (
                <text
                  key={i}
                  x={cx}
                  y={-420 + i * 26}
                  fill={i === len - 1 ? '#d9ffe6' : '#22c55e'}
                  opacity={i === len - 1 ? 1 : 0.15 + (i / len) * 0.7}
                >
                  {GLYPHS[(c * 7 + i * 3) % GLYPHS.length]}
                </text>
              ))}
            </g>
          )
        })}
      </g>
      <rect x="0" y="660" width="1600" height="240" fill="url(#sc-mx-floor)" />
      <g stroke="#22c55e" strokeOpacity="0.4" strokeWidth="1.5">
        {Array.from({ length: 17 }, (_, i) => <line key={`v${i}`} x1={800 + (i - 8) * 30} y1="660" x2={800 + (i - 8) * 220} y2="900" />)}
        {Array.from({ length: 8 }, (_, i) => <line key={`h${i}`} x1="0" x2="1600" y1={660 + i * i * 3.8} y2={660 + i * i * 3.8} />)}
      </g>
      <line x1="0" x2="1600" y1="660" y2="660" stroke="#86efac" strokeWidth="2" opacity="0.8" />
    </>
  )
}

function Volcano() {
  const sparks = scatter(83, 30)
  return (
    <>
      <defs>
        <linearGradient id="sc-vo-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#07030a" />
          <stop offset="55%" stopColor="#2a0a10" />
          <stop offset="100%" stopColor="#5c1410" />
        </linearGradient>
        <radialGradient id="sc-vo-crater" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb347" stopOpacity="0.9" />
          <stop offset="40%" stopColor="#ff5a1f" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ff3d1f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-vo-lava" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe08a" />
          <stop offset="40%" stopColor="#ff8a1f" />
          <stop offset="100%" stopColor="#e2261b" />
        </linearGradient>
        <filter id="sc-vo-glow"><feGaussianBlur stdDeviation="9" /></filter>
        <filter id="sc-vo-smoke"><feGaussianBlur stdDeviation="28" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-vo-sky)" />
      <Stars seed={5} n={50} maxY={300} color="#fecaca" />
      <g filter="url(#sc-vo-smoke)" fill="#3b1a1d" opacity="0.9">
        <ellipse cx="820" cy="240" rx="220" ry="110" className="kl-sc-drift" />
        <ellipse cx="700" cy="150" rx="260" ry="90" className="kl-sc-drift kl-sc-drift-slow" />
        <ellipse cx="960" cy="110" rx="240" ry="80" className="kl-sc-drift" />
      </g>
      <circle cx="800" cy="350" r="260" fill="url(#sc-vo-crater)" className="kl-sc-flicker" />
      <path d="M0 900 L0 640 L220 560 L420 610 L560 520 L640 540 L700 380 L750 340 L850 340 L900 380 L980 560 L1100 520 L1260 600 L1420 540 L1600 610 L1600 900 Z" fill="#14070a" />
      <path d="M750 340 L850 340 L830 356 L770 356 Z" fill="#ffb347" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[
          'M790 352 C770 420 800 470 760 540 C730 600 760 660 720 760',
          'M812 352 C840 430 820 500 870 570 C910 630 880 700 930 790',
          'M800 352 C800 400 790 430 805 470',
        ].map((d, i) => (
          <g key={i}>
            <path d={d} stroke="#ff5a1f" strokeWidth="22" opacity="0.55" filter="url(#sc-vo-glow)" className="kl-sc-flicker" style={{ animationDelay: `${i * 0.7}s` }} />
            <path d={d} stroke="url(#sc-vo-lava)" strokeWidth={i === 2 ? 6 : 9} />
          </g>
        ))}
      </g>
      <path d="M0 900 L0 780 L160 740 L330 790 L520 760 L640 820 L980 810 L1120 760 L1300 800 L1460 750 L1600 790 L1600 900 Z" fill="#0a0406" />
      <g stroke="#ff6a1f" strokeWidth="3" fill="none" strokeLinecap="round" className="kl-sc-flicker">
        <path d="M120 820 L170 800 L210 830 L260 812" />
        <path d="M1330 830 L1380 806 L1420 836" />
        <path d="M560 860 L610 842 L660 866" />
      </g>
      <g fill="#ffcf7a">
        {sparks.map(([x, y, r], i) => (
          <rect
            key={i}
            x={700 + x * 200} y={300 + y * 80} width="4" height="4"
            className="kl-sc-ember"
            style={{ animationDelay: `${(r * 4).toFixed(2)}s`, animationDuration: `${(2.4 + r * 2.2).toFixed(1)}s` }}
          />
        ))}
      </g>
    </>
  )
}

function snowyPine(x: number, base: number, h: number): ReactNode {
  const w = h * 0.46
  return (
    <g key={`p${x}-${h}`}>
      <path d={`M${x} ${base - h} L${x + w / 2} ${base} L${x - w / 2} ${base} Z`} fill="#0b1b2e" />
      <path d={`M${x} ${base - h} L${x + w * 0.16} ${base - h * 0.62} L${x + w * 0.04} ${base - h * 0.66} L${x - w * 0.14} ${base - h * 0.6} Z`} fill="#e2f1ff" opacity="0.9" />
      <path d={`M${x - w * 0.3} ${base - h * 0.3} L${x + w * 0.3} ${base - h * 0.3} L${x + w * 0.22} ${base - h * 0.24} L${x - w * 0.26} ${base - h * 0.25} Z`} fill="#e2f1ff" opacity="0.75" />
      <rect x={x - 5} y={base - 2} width="10" height="16" fill="#0b1b2e" />
    </g>
  )
}

function Blizzard() {
  const flakes = scatter(97, 90)
  return (
    <>
      <defs>
        <linearGradient id="sc-bz-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#030a18" />
          <stop offset="60%" stopColor="#10284a" />
          <stop offset="100%" stopColor="#24456e" />
        </linearGradient>
        <radialGradient id="sc-bz-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-bz-window" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-bz-snow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#dbeafe" />
          <stop offset="100%" stopColor="#93b4d8" />
        </linearGradient>
        <filter id="sc-bz-blur"><feGaussianBlur stdDeviation="12" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-bz-sky)" />
      <Stars seed={17} n={90} maxY={420} />
      <circle cx="1220" cy="180" r="170" fill="url(#sc-bz-moon)" />
      <circle cx="1220" cy="180" r="54" fill="#f1f8ff" />
      <circle cx="1238" cy="168" r="10" fill="#d6e6f7" />
      <circle cx="1204" cy="198" r="7" fill="#d6e6f7" />
      <path d="M0 620 L200 430 L320 520 L520 330 L700 520 L820 450 L1000 590 L1160 400 L1330 540 L1480 460 L1600 540 L1600 900 L0 900 Z" fill="#1d3a5f" />
      <path d="M200 430 L240 468 L224 474 L200 458 L176 476 L164 466 Z M520 330 L572 380 L548 386 L524 366 L500 390 L476 378 Z M1160 400 L1206 446 L1184 450 L1162 432 L1140 452 L1120 440 Z" fill="#e8f3ff" />
      <path d="M0 900 L0 700 C200 660 420 690 640 720 C860 750 1080 690 1300 700 C1440 706 1540 720 1600 730 L1600 900 Z" fill="url(#sc-bz-snow)" opacity="0.32" />
      {[[90, 760, 190], [190, 770, 150], [1420, 760, 200], [1520, 770, 160], [380, 744, 120], [1290, 748, 130]].map(([x, b, h]) => snowyPine(x, b, h))}
      <g transform="translate(860 700)">
        <circle cx="0" cy="40" r="170" fill="url(#sc-bz-window)" className="kl-sc-flicker" />
        <rect x="-110" y="0" width="220" height="110" fill="#1a1420" />
        <path d="M-136 6 L0 -86 L136 6 Z" fill="#120d18" />
        <path d="M-142 8 L0 -92 L142 8 L128 14 L0 -74 L-128 14 Z" fill="#eef6ff" />
        <rect x="54" y="-92" width="26" height="56" fill="#120d18" />
        <rect x="50" y="-98" width="34" height="10" fill="#eef6ff" />
        <rect x="-76" y="30" width="44" height="40" fill="#fcd34d" />
        <rect x="-56" y="30" width="4" height="40" fill="#1a1420" />
        <rect x="-76" y="48" width="44" height="4" fill="#1a1420" />
        <rect x="20" y="40" width="40" height="70" fill="#3a2418" />
        <circle cx="52" cy="76" r="3" fill="#fcd34d" />
        <g filter="url(#sc-bz-blur)" fill="#c7d6ea" opacity="0.5">
          <ellipse cx="74" cy="-130" rx="26" ry="18" className="kl-sc-drift" />
          <ellipse cx="96" cy="-180" rx="36" ry="22" className="kl-sc-drift kl-sc-drift-slow" />
        </g>
      </g>
      <path d="M0 900 L0 800 C220 770 460 790 700 812 C940 834 1180 780 1600 796 L1600 900 Z" fill="url(#sc-bz-snow)" />
      <g fill="#f8fbff">
        {flakes.map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x * 1700 - 100} cy={-30} r={1.4 + r * 3}
            opacity={0.5 + r * 0.5}
            className="kl-sc-snow"
            style={{ animationDelay: `-${(y * (6 + r * 7)).toFixed(2)}s`, animationDuration: `${(6 + r * 7).toFixed(1)}s` }}
          />
        ))}
      </g>
    </>
  )
}

const HEART = 'M0 6 C0 -2 10 -4 12 3 C14 -4 24 -2 24 6 C24 14 12 20 12 24 C12 20 0 14 0 6 Z'
function cloud(x: number, y: number, k: number, fill: string, cls?: string): ReactNode {
  return (
    <g key={`c${x}-${y}`} className={cls}>
      <g transform={`translate(${x} ${y}) scale(${k})`} fill={fill}>
        <ellipse cx="0" cy="20" rx="120" ry="34" />
        <circle cx="-56" cy="6" r="42" />
        <circle cx="0" cy="-14" r="56" />
        <circle cx="58" cy="4" r="44" />
      </g>
    </g>
  )
}

function Pookie() {
  const hearts = scatter(131, 22)
  const sparkles = scatter(151, 26)
  return (
    <>
      <defs>
        <linearGradient id="sc-pk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b0f3a" />
          <stop offset="35%" stopColor="#8a2a73" />
          <stop offset="68%" stopColor="#e16aa6" />
          <stop offset="100%" stopColor="#ffc2dc" />
        </linearGradient>
        <radialGradient id="sc-pk-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff1f8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#ffb3d6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-pk-heart" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffd1e6" />
          <stop offset="100%" stopColor="#ff5fa8" />
        </linearGradient>
        <linearGradient id="sc-pk-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c2477f" />
          <stop offset="100%" stopColor="#6d1f4c" />
        </linearGradient>
        <filter id="sc-pk-soft"><feGaussianBlur stdDeviation="4" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-pk-sky)" />
      <Stars seed={9} n={70} maxY={360} color="#ffe4f1" />
      <circle cx="1260" cy="170" r="170" fill="url(#sc-pk-moon)" className="kl-sc-breathe" />
      <path d="M1260 112 a58 58 0 1 0 50 88 a46 46 0 1 1 -50 -88 Z" fill="#fff4fa" />
      <g fill="none" strokeWidth="18" opacity="0.32" strokeLinecap="round">
        {['#ff9ecb', '#ffc6e0', '#e0b3ff', '#b8e3ff'].map((c, i) => (
          <path key={c} d={`M${120 + i * 22} 700 A${520 - i * 22} ${430 - i * 22} 0 0 1 ${1160 - i * 22} 700`} stroke={c} />
        ))}
      </g>
      {cloud(260, 260, 1.0, '#ffd9ea', 'kl-sc-drift')}
      {cloud(760, 190, 0.7, '#ffe6f1', 'kl-sc-drift kl-sc-drift-slow')}
      {cloud(1440, 380, 0.85, '#ffd0e5', 'kl-sc-drift')}
      <path d="M0 720 C200 650 380 690 560 720 C760 752 900 670 1100 690 C1300 710 1440 660 1600 690 L1600 900 L0 900 Z" fill="url(#sc-pk-hill)" opacity="0.85" />
      <path d="M0 800 C260 760 520 790 780 812 C1040 834 1300 770 1600 790 L1600 900 L0 900 Z" fill="#5a1640" />
      {cloud(120, 820, 1.3, '#ffcfe3')}
      {cloud(1500, 840, 1.4, '#ffcfe3')}
      <g transform="translate(860 740)"><g className="kl-sc-float">
        <ellipse cx="0" cy="58" rx="64" ry="10" fill="#3d0d2a" opacity="0.35" />
        <path d="M-50 0 L-40 -46 L-18 -22 Z M50 0 L40 -46 L18 -22 Z" fill="#fff4fa" />
        <path d="M-40 -34 L-30 -20 M40 -34 L30 -20" stroke="#ff8fc4" strokeWidth="6" strokeLinecap="round" />
        <ellipse cx="0" cy="12" rx="60" ry="48" fill="#fff4fa" />
        <circle cx="-20" cy="6" r="6" fill="#3d0d2a" />
        <circle cx="20" cy="6" r="6" fill="#3d0d2a" />
        <circle cx="-34" cy="22" r="8" fill="#ff8fc4" opacity="0.7" />
        <circle cx="34" cy="22" r="8" fill="#ff8fc4" opacity="0.7" />
        <path d="M-6 20 Q0 26 6 20" fill="none" stroke="#3d0d2a" strokeWidth="3" strokeLinecap="round" />
        <path transform="translate(34 -40) scale(1.1)" d={HEART} fill="#ff5fa8" />
      </g></g>
      <g>
        {hearts.map(([x, y, r], i) => {
          const k = 0.7 + r * 1.3
          return (
            <g key={i} transform={`translate(${x * 1580} ${820 + y * 60}) scale(${k})`}>
              <path
                d={HEART}
                fill="url(#sc-pk-heart)"
                opacity={0.55 + r * 0.4}
                className="kl-sc-heart"
                style={{ animationDelay: `-${(y * (9 + r * 6)).toFixed(2)}s`, animationDuration: `${(9 + r * 6).toFixed(1)}s` }}
              />
            </g>
          )
        })}
      </g>
      <g fill="#fff6fb">
        {sparkles.map(([x, y, r], i) => (
          <g key={i} transform={`translate(${x * 1600} ${y * 680}) scale(${0.6 + r})`}>
            <path
              d="M0 -10 L2.5 -2.5 L10 0 L2.5 2.5 L0 10 L-2.5 2.5 L-10 0 L-2.5 -2.5 Z"
              className="kl-sc-sparkle"
              style={{ animationDelay: `${(r * 3).toFixed(2)}s`, animationDuration: `${(2 + r * 2.5).toFixed(1)}s` }}
            />
          </g>
        ))}
      </g>
    </>
  )
}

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
