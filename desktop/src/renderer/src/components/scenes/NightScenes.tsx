import type { ReactNode } from 'react'
import { Stars, pixelPine, pixelRidge, scatter } from './sceneUtils'

export function Campfire() {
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

export function Synthwave() {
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

/** Layered pine silhouettes along a shore line. */
function pineRow(seed: number, n: number, base: number, minH: number, maxH: number, fill: string): ReactNode {
  return (
    <g fill={fill}>
      {scatter(seed, n).map(([x, , r], i) => {
        const cx = x * 1600
        const h = minH + r * (maxH - minH)
        const w = h * 0.36
        return <path key={i} d={`M${cx} ${base - h} L${cx + w * 0.32} ${base - h * 0.62} L${cx + w * 0.18} ${base - h * 0.62} L${cx + w * 0.5} ${base - h * 0.25} L${cx + w * 0.3} ${base - h * 0.25} L${cx + w * 0.62} ${base} L${cx - w * 0.62} ${base} L${cx - w * 0.3} ${base - h * 0.25} L${cx - w * 0.5} ${base - h * 0.25} L${cx - w * 0.18} ${base - h * 0.62} L${cx - w * 0.32} ${base - h * 0.62} Z`} />
      })}
    </g>
  )
}

/** The aurora's curtains: bright green feet, violet tops, fine vertical rays. */
function auroraCurtains(): ReactNode {
  return (
    <g mask="url(#sc-au-rays)">
      <path d="M-120 430 C160 330 360 470 620 380 C880 290 1060 420 1300 330 C1440 280 1560 300 1720 270 L1720 40 C1500 90 1380 60 1220 120 C980 210 820 80 600 160 C380 240 180 120 -120 210 Z" fill="url(#sc-au-curtain)" />
      <path d="M-120 520 C220 460 420 560 760 470 C1000 410 1200 500 1720 420 L1720 300 C1260 380 1040 300 780 360 C460 430 240 340 -120 400 Z" fill="url(#sc-au-curtain2)" opacity="0.85" />
    </g>
  )
}

export function Aurora() {
  const rays = scatter(17, 120)
  return (
    <>
      <defs>
        <linearGradient id="sc-au-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#01040c" />
          <stop offset="45%" stopColor="#041426" />
          <stop offset="72%" stopColor="#07303a" />
          <stop offset="100%" stopColor="#0a3d3f" />
        </linearGradient>
        <linearGradient id="sc-au-curtain" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#7dffb2" stopOpacity="0.95" />
          <stop offset="30%" stopColor="#34e0a1" stopOpacity="0.75" />
          <stop offset="65%" stopColor="#2bb6c9" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#a466ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sc-au-curtain2" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="0.7" />
          <stop offset="55%" stopColor="#8b5cf6" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
        </linearGradient>
        <mask id="sc-au-rays" maskUnits="userSpaceOnUse" x="-200" y="0" width="2000" height="700">
          <rect x="-200" y="0" width="2000" height="700" fill="#777" />
          {rays.map(([x, y, r], i) => <rect key={i} x={-120 + x * 1840} y={0} width={2 + r * 7} height={700} fill="#fff" opacity={0.35 + y * 0.65} />)}
        </mask>
        <radialGradient id="sc-au-horizon" cx="50%" cy="100%" r="70%">
          <stop offset="0%" stopColor="#3cf0b4" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#3cf0b4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-au-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3f7a88" />
          <stop offset="100%" stopColor="#163a48" />
        </linearGradient>
        <linearGradient id="sc-au-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#173a4a" />
          <stop offset="100%" stopColor="#0a1f2b" />
        </linearGradient>
        <linearGradient id="sc-au-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06262e" />
          <stop offset="100%" stopColor="#020a10" />
        </linearGradient>
        <clipPath id="sc-au-lakeclip"><rect x="0" y="702" width="1600" height="198" /></clipPath>
        <filter id="sc-au-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="7" /></filter>
        <filter id="sc-au-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-au-sky)" />
      <Stars seed={11} n={150} maxY={620} />
      <Stars seed={12} n={30} maxY={420} color="#bfe9ff" />
      <rect y="300" width="1600" height="420" fill="url(#sc-au-horizon)" />
      <g filter="url(#sc-au-soft)">
        <g className="kl-sc-drift">{auroraCurtains()}</g>
      </g>
      <g opacity="0.55" filter="url(#sc-au-soft)">
        <g className="kl-sc-drift kl-sc-drift-slow"><path d="M200 120 C420 60 620 170 900 90 C1120 30 1300 120 1500 70 L1500 160 C1300 220 1120 130 900 200 C620 270 420 170 200 230 Z" fill="url(#sc-au-curtain2)" /></g>
      </g>
      {/* Far range, hazy, with snow catching the green light. */}
      <path d="M0 700 L0 560 L120 520 L210 470 L300 520 L420 430 L520 500 L600 470 L720 540 L840 450 L930 400 L1030 470 L1140 430 L1260 500 L1360 460 L1480 520 L1600 490 L1600 700 Z" fill="url(#sc-au-far)" />
      <path d="M420 430 L470 470 L448 474 L430 490 L404 462 Z M930 400 L980 446 L956 450 L940 468 L912 440 Z M210 470 L250 500 L222 506 L196 488 Z M1140 430 L1180 462 L1158 466 L1124 450 Z" fill="#d9fff3" opacity="0.55" />
      <path d="M0 700 L0 610 L160 570 L330 630 L520 560 L700 640 L880 580 L1080 650 L1260 590 L1440 640 L1600 600 L1600 700 Z" fill="url(#sc-au-mid)" />
      {pineRow(31, 46, 712, 40, 110, '#06141c')}
      <rect x="0" y="700" width="1600" height="200" fill="url(#sc-au-lake)" />
      {/* The lake mirrors the sky and the curtains. */}
      <g clipPath="url(#sc-au-lakeclip)" opacity="0.5">
        <g transform="translate(0 1160) scale(1 -1)" filter="url(#sc-au-soft)">
          <g className="kl-sc-drift">{auroraCurtains()}</g>
        </g>
      </g>
      <g stroke="#7dffd0" strokeOpacity="0.16" strokeWidth="2" strokeLinecap="round">
        {scatter(19, 26).map(([x, y, r], i) => <line key={i} x1={x * 1600} x2={x * 1600 + 40 + r * 120} y1={712 + y * 180} y2={712 + y * 180} />)}
      </g>
      {/* A cabin on the shore with one warm window. */}
      <g transform="translate(1290 700)">
        <path d="M-46 0 V-34 L0 -64 L46 -34 V0 Z" fill="#081820" />
        <path d="M-54 -30 L0 -68 L54 -30" stroke="#0b2430" strokeWidth="8" fill="none" strokeLinejoin="round" />
        <rect x="-14" y="-28" width="16" height="14" fill="#ffc36b" filter="url(#sc-au-glow)" className="kl-sc-flicker" />
        <rect x="-14" y="-28" width="16" height="14" fill="#ffd89a" />
        <rect x="18" y="-82" width="10" height="24" fill="#081820" />
        <rect x="-14" y="10" width="16" height="30" fill="#ffc36b" opacity="0.18" />
      </g>
    </>
  )
}

export function Space() {
  const band = scatter(44, 220)
  return (
    <>
      <defs>
        <linearGradient id="sc-sp-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#04020c" />
          <stop offset="55%" stopColor="#0a0620" />
          <stop offset="100%" stopColor="#030512" />
        </linearGradient>
        <radialGradient id="sc-sp-milky" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f5e6ff" stopOpacity="0.32" />
          <stop offset="45%" stopColor="#9d7bff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#4c1d95" stopOpacity="0" />
        </radialGradient>
        <filter id="sc-sp-cloud" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="38" /></filter>
        <filter id="sc-sp-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" /></filter>
        <radialGradient id="sc-sp-planet" cx="34%" cy="30%" r="78%">
          <stop offset="0%" stopColor="#ffe2b8" />
          <stop offset="40%" stopColor="#e0985c" />
          <stop offset="75%" stopColor="#8a4a2e" />
          <stop offset="100%" stopColor="#2a120d" />
        </radialGradient>
        <linearGradient id="sc-sp-shadow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="45%" stopColor="#05030d" stopOpacity="0" />
          <stop offset="100%" stopColor="#05030d" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="sc-sp-ring" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f6dcb4" stopOpacity="0.15" />
          <stop offset="35%" stopColor="#f6dcb4" stopOpacity="0.85" />
          <stop offset="65%" stopColor="#d9b48a" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#f6dcb4" stopOpacity="0.1" />
        </linearGradient>
        <clipPath id="sc-sp-ball"><circle cx="0" cy="0" r="130" /></clipPath>
        <radialGradient id="sc-sp-atmo" cx="50%" cy="50%" r="50%">
          <stop offset="78%" stopColor="#ffb27a" stopOpacity="0" />
          <stop offset="88%" stopColor="#ffb27a" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffb27a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sc-sp-moon" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#eef1f7" />
          <stop offset="70%" stopColor="#9aa3b5" />
          <stop offset="100%" stopColor="#3a4152" />
        </radialGradient>
        <radialGradient id="sc-sp-flare" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sc-sp-bg)" />
      {/* Nebula clouds, layered and blurred, gently breathing. */}
      <g filter="url(#sc-sp-cloud)">
        <ellipse cx="420" cy="300" rx="420" ry="210" fill="#7c3aed" opacity="0.5" className="kl-sc-breathe" />
        <ellipse cx="560" cy="380" rx="260" ry="140" fill="#ec4899" opacity="0.38" />
        <ellipse cx="300" cy="200" rx="200" ry="110" fill="#22d3ee" opacity="0.28" />
        <ellipse cx="1180" cy="240" rx="320" ry="160" fill="#2563eb" opacity="0.35" />
        <ellipse cx="900" cy="760" rx="520" ry="160" fill="#4c1d95" opacity="0.4" />
      </g>
      {/* The Milky Way: a soft diagonal band crowded with tiny stars. */}
      <g transform="rotate(-24 800 450)">
        <ellipse cx="800" cy="450" rx="980" ry="150" fill="url(#sc-sp-milky)" />
        <g fill="#fff">
          {band.map(([x, y, r], i) => <circle key={i} cx={-180 + x * 1960} cy={450 + (y - 0.5) * (y - 0.5) * Math.sign(y - 0.5) * 560} r={0.5 + r * 1.1} opacity={0.35 + r * 0.6} />)}
        </g>
      </g>
      <Stars seed={21} n={150} maxY={900} />
      <Stars seed={42} n={40} maxY={900} color="#c4b5fd" />
      {/* Bright stars with soft cross flares. */}
      {[[220, 150, 1], [1020, 120, 0.8], [690, 620, 0.7], [1480, 380, 0.9]].map(([x, y, k], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${k})`} className="kl-sc-twinkle" style={{ animationDelay: `${i * 0.9}s` }}>
          <circle r="16" fill="url(#sc-sp-flare)" />
          <path d="M-26 0 H26 M0 -26 V26" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.4" strokeLinecap="round" />
          <circle r="2.6" fill="#fff" />
        </g>
      ))}
      {/* Ringed gas giant: back half of the ring, banded ball with a night side, front half. */}
      <g transform="translate(1210 610)">
        <circle r="168" fill="url(#sc-sp-atmo)" />
        <g transform="rotate(-18)">
          <path d="M-280 0 A280 62 0 0 1 280 0" fill="none" stroke="url(#sc-sp-ring)" strokeWidth="22" />
          <path d="M-246 0 A246 52 0 0 1 246 0" fill="none" stroke="#0b0716" strokeOpacity="0.5" strokeWidth="3" />
        </g>
        <circle r="130" fill="url(#sc-sp-planet)" />
        <g clipPath="url(#sc-sp-ball)" transform="rotate(-18)" opacity="0.55">
          <rect x="-140" y="-74" width="280" height="16" fill="#fff0d6" opacity="0.35" />
          <rect x="-140" y="-36" width="280" height="26" fill="#6e3420" opacity="0.45" />
          <rect x="-140" y="4" width="280" height="10" fill="#ffe2b8" opacity="0.35" />
          <rect x="-140" y="30" width="280" height="22" fill="#5a2a1a" opacity="0.4" />
          <ellipse cx="40" cy="44" rx="22" ry="11" fill="#b4532a" opacity="0.7" />
        </g>
        <circle r="130" fill="url(#sc-sp-shadow)" />
        <g transform="rotate(-18)">
          <path d="M-280 0 A280 62 0 0 0 280 0" fill="none" stroke="url(#sc-sp-ring)" strokeWidth="22" />
          <path d="M-246 0 A246 52 0 0 0 246 0" fill="none" stroke="#0b0716" strokeOpacity="0.5" strokeWidth="3" />
        </g>
      </g>
      {/* A small cratered moon. */}
      <g transform="translate(300 250)">
        <circle r="46" fill="#cbd5e1" opacity="0.12" filter="url(#sc-sp-soft)" />
        <circle r="34" fill="url(#sc-sp-moon)" />
        <circle cx="-10" cy="-8" r="7" fill="#7c8597" opacity="0.6" />
        <circle cx="12" cy="10" r="5" fill="#7c8597" opacity="0.55" />
        <circle cx="6" cy="-16" r="3" fill="#7c8597" opacity="0.5" />
      </g>
      <g className="kl-sc-shoot">
        <line x1="380" y1="110" x2="540" y2="190" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="300" y1="70" x2="540" y2="190" stroke="#c4b5fd" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </>
  )
}

/** One five-petal blossom. */

export function Rain() {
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


const GLYPHS = 'アイウエオカキクケコサシスセソ0123456789KALKI'
export function Matrix() {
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

