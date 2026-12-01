/**
 * KALKI's companion: a small hovering bot with a dark glass visor, gamer headphones with
 * saffron rings, a saffron flame crest (KALKI's flame) and floating mitts. Its face is the
 * visor: glowing eyes show every expression. Original artwork, drawn as SVG parts so each
 * part can move on its own. What it does is set by `pose`; see pet.css for the motion.
 */
import type { CSSProperties, ReactNode } from 'react'

export type Pose =
  | 'idle' | 'look-left' | 'look-right' | 'clean' | 'stretch' | 'sleep' | 'wake'
  | 'wave' | 'listen' | 'think' | 'speak' | 'walk' | 'drag' | 'drop' | 'annoyed' | 'happy' | 'sad' | 'enter'
  | 'dance' | 'celebrate' | 'work'

type Face = 'open' | 'happy' | 'sleep' | 'blink' | 'listen' | 'think' | 'surprised' | 'annoyed' | 'sad' | 'squint'

const FACE: Record<Pose, Face> = {
  idle: 'open', 'look-left': 'open', 'look-right': 'open', clean: 'squint', stretch: 'happy', sleep: 'sleep',
  wake: 'blink', wave: 'happy', listen: 'listen', think: 'think', speak: 'open', walk: 'open', drag: 'surprised',
  drop: 'blink', annoyed: 'annoyed', happy: 'happy', sad: 'sad', enter: 'happy',
  dance: 'happy', celebrate: 'happy', work: 'think',
}

const GLOW = '#ffe3b8'
const SHELL = 'url(#k-shell)'

function Eyes({ face, mouth }: { face: Face; mouth: number }) {
  const eye = (cx: number): ReactNode => {
    switch (face) {
      case 'happy':
        return <path d={`M${cx - 8} 78 Q${cx} 66 ${cx + 8} 78`} stroke={GLOW} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      case 'sleep':
      case 'blink':
        return <path d={`M${cx - 8} 74 Q${cx} 79 ${cx + 8} 74`} stroke={GLOW} strokeWidth="4" fill="none" strokeLinecap="round" opacity={face === 'sleep' ? 0.55 : 1} />
      case 'surprised':
        return <circle cx={cx} cy={73} r={8} fill="none" stroke={GLOW} strokeWidth="4" />
      case 'annoyed':
        return <path d={cx < 100 ? `M${cx - 8} 70 L${cx + 8} 76` : `M${cx - 8} 76 L${cx + 8} 70`} stroke={GLOW} strokeWidth="5" strokeLinecap="round" />
      case 'sad':
        return <path d={`M${cx - 8} 77 Q${cx} 69 ${cx + 8} 77`} stroke={GLOW} strokeWidth="4" fill="none" strokeLinecap="round" transform={`rotate(${cx < 100 ? -12 : 12} ${cx} 74)`} />
      case 'squint':
        return <rect x={cx - 8} y={71} width={16} height={6} rx={3} fill={GLOW} />
      case 'listen':
        return <rect x={cx - 7} y={62} width={14} height={22} rx={7} fill={GLOW} />
      default:
        return <rect x={cx - 6} y={64} width={12} height={19} rx={6} fill={GLOW} />
    }
  }
  return (
    <g className="m-eyes" filter="url(#k-glow)">
      <g className="m-pupils">
        <g className="m-eye-l">{eye(84)}</g>
        <g className="m-eye-r">{eye(116)}</g>
      </g>
      {face === 'think' && (
        <g className="m-loading" fill={GLOW}>
          <circle cx="88" cy="94" r="2.6" /><circle cx="100" cy="94" r="2.6" /><circle cx="112" cy="94" r="2.6" />
        </g>
      )}
      {/* Talking: a little equaliser under the eyes, driven by the real audio level. */}
      {mouth > 0.04 && (
        <g fill={GLOW}>
          {[-12, -6, 0, 6, 12].map((dx, i) => {
            const h = 2.5 + mouth * (8 - Math.abs(i - 2) * 2.2)
            return <rect key={dx} x={100 + dx - 1.6} y={95 - h / 2} width={3.2} height={h} rx={1.6} />
          })}
        </g>
      )}
    </g>
  )
}

export function Mascot({ pose, mouth = 0, tilt = 0, facing = 1, size = 120, headOnly = false }: {
  pose: Pose
  /** 0..1, the real speech level while talking. */
  mouth?: number
  /** Degrees of swing while carried. */
  tilt?: number
  facing?: 1 | -1
  size?: number
  /** Just the head, for peeking out of the notch. */
  headOnly?: boolean
}) {
  const face = FACE[pose]
  const style = { '--tilt': `${tilt}deg`, '--facing': facing, width: size, height: headOnly ? size * (124 / 140) : size * 1.1 } as CSSProperties
  const level = pose === 'speak' ? Math.min(1, Math.max(0, mouth)) : 0
  return (
    <svg viewBox={headOnly ? '30 0 140 124' : '0 0 200 220'} className={`mascot pose-${pose}${headOnly ? ' head-only' : ''}`} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="k-shell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf9f5" />
          <stop offset="0.65" stopColor="#ece7de" />
          <stop offset="1" stopColor="#d6cfc2" />
        </linearGradient>
        <linearGradient id="k-visor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#222937" />
          <stop offset="1" stopColor="#07090d" />
        </linearGradient>
        <linearGradient id="k-flame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#e2843a" />
          <stop offset="1" stopColor="#ffd08a" />
        </linearGradient>
        <radialGradient id="k-thrust" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#e2843a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#e2843a" stopOpacity="0" />
        </radialGradient>
        <filter id="k-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      <g className="m-root">
        {!headOnly && <ellipse className="m-shadow" cx="100" cy="212" rx="34" ry="5" fill="rgba(0,0,0,0.3)" />}
        <g className="m-flip">
          <g className="m-hover">
            {!headOnly && (
              <>
                <ellipse className="m-thruster" cx="100" cy="190" rx="20" ry="9" fill="url(#k-thrust)" />
                {/* Body. */}
                <g className="m-body">
                  <rect x="72" y="120" width="56" height="58" rx="24" fill={SHELL} stroke="rgba(0,0,0,0.22)" strokeWidth="1.5" />
                  <rect x="80" y="126" width="40" height="8" rx="4" fill="#ffffff" opacity="0.55" />
                  <circle className="m-core" cx="100" cy="150" r="6" fill={GLOW} filter="url(#k-glow)" />
                  <circle cx="100" cy="150" r="10" fill="none" stroke="#e2843a" strokeOpacity="0.5" strokeWidth="1.5" />
                </g>
                {/* Floating mitts. The right one waves and wipes the visor. */}
                <g className="m-arm m-arm-l">
                  <ellipse cx="56" cy="150" rx="11" ry="13" fill={SHELL} stroke="rgba(0,0,0,0.22)" strokeWidth="1.5" />
                </g>
                <g className="m-arm m-arm-r">
                  <ellipse cx="144" cy="150" rx="11" ry="13" fill={SHELL} stroke="rgba(0,0,0,0.22)" strokeWidth="1.5" />
                  <g className="m-cloth">
                    <path d="M136 136 q8 -6 18 0 q-2 10 -9 14 q-8 -4 -9 -14 Z" fill="#7fb4d6" stroke="rgba(0,0,0,0.3)" strokeWidth="1.2" />
                  </g>
                </g>
              </>
            )}

            {/* Head. */}
            <g className="m-head">
              <path className="m-band" d="M46 72 C46 4 154 4 154 72" stroke="#2a2c33" strokeWidth="7" fill="none" strokeLinecap="round" />
              <g className="m-crest">
                <rect x="98.5" y="12" width="3" height="16" rx="1.5" fill="#2a2c33" />
                <path className="m-flame" d="M100 0 C108 8 107 15 100 18 C93 15 92 8 100 0 Z" fill="url(#k-flame)" filter="url(#k-glow)" />
              </g>
              <rect x="50" y="28" width="100" height="92" rx="40" fill={SHELL} stroke="rgba(0,0,0,0.22)" strokeWidth="1.5" />
              <path d="M66 36 Q100 26 134 36" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="4" fill="none" strokeLinecap="round" />
              {/* Headphones. */}
              <g className="m-phone-l"><circle cx="46" cy="78" r="15" fill="#2a2c33" /><circle cx="46" cy="78" r="7" fill="none" stroke="#e2843a" strokeWidth="3" /></g>
              <g className="m-phone-r"><circle cx="154" cy="78" r="15" fill="#2a2c33" /><circle cx="154" cy="78" r="7" fill="none" stroke="#e2843a" strokeWidth="3" /></g>
              {/* Visor. */}
              <rect className="m-visor" x="60" y="48" width="80" height="58" rx="26" fill="url(#k-visor)" />
              <path className="m-sheen" d="M70 58 Q84 50 100 52" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="4" fill="none" strokeLinecap="round" />
              <Eyes face={face} mouth={level} />
            </g>
          </g>
        </g>

        <g className="m-zzz" fill="#efe3cf" fontFamily="Segoe UI, system-ui" fontWeight="700">
          <text x="150" y="40" fontSize="14">z</text>
          <text x="162" y="26" fontSize="18">z</text>
          <text x="176" y="10" fontSize="22">Z</text>
        </g>
      </g>
    </svg>
  )
}
