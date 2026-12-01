/**
 * KALKI's desktop companion — original obsidian-ember Cyber Guardian with luminescent
 * visor eyes, articulated floating aura fins, voice-reactive spectrum mouth,
 * music-beat headphones, and hover core. Pure SVG + CSS keyframes.
 */
import type { CSSProperties } from 'react'

export type Pose =
  | 'idle' | 'look-left' | 'look-right' | 'clean' | 'stretch' | 'sleep' | 'wake'
  | 'wave' | 'listen' | 'think' | 'speak' | 'walk' | 'drag' | 'drop' | 'annoyed' | 'happy' | 'sad' | 'enter'
  | 'dance' | 'celebrate' | 'work' | 'dash' | 'point' | 'inspect' | 'nod' | 'smirk'

type Face = 'open' | 'happy' | 'sleep' | 'blink' | 'listen' | 'think' | 'surprised' | 'annoyed' | 'sad' | 'squint' | 'smirk'

const FACE: Record<Pose, Face> = {
  idle: 'open', 'look-left': 'open', 'look-right': 'open', clean: 'squint', stretch: 'happy', sleep: 'sleep',
  wake: 'blink', wave: 'happy', listen: 'listen', think: 'think', speak: 'open', walk: 'open', drag: 'surprised',
  drop: 'blink', annoyed: 'annoyed', happy: 'happy', sad: 'sad', enter: 'happy',
  dance: 'happy', celebrate: 'happy', work: 'think',
  dash: 'surprised', point: 'happy', inspect: 'think', nod: 'happy', smirk: 'smirk',
}

const EYE_MAIN = '#f7c873'
const EYE_BRIGHT = '#fff2d2'
const VIOLET_ACCENT = '#a78bfa'

function Eye({ face, side }: { face: Face; side: 'l' | 'r' }) {
  const cx = side === 'l' ? 81 : 119
  const cy = 67
  if (face === 'sleep') {
    return (
      <path
        d={`M ${cx - 8} ${cy + 1} Q ${cx} ${cy + 5.5} ${cx + 8} ${cy + 1}`}
        fill="none" stroke={EYE_MAIN} strokeWidth="2.8" strokeLinecap="round" opacity="0.72"
      />
    )
  }
  if (face === 'blink') {
    return <line x1={cx - 8} y1={cy + 1} x2={cx + 8} y2={cy + 1} stroke={EYE_MAIN} strokeWidth="3" strokeLinecap="round" />
  }
  if (face === 'happy') {
    return (
      <path
        d={`M ${cx - 7.5} ${cy + 3.5} Q ${cx} ${cy - 6} ${cx + 7.5} ${cy + 3.5}`}
        fill="none" stroke={EYE_BRIGHT} strokeWidth="3.2" strokeLinecap="round"
      />
    )
  }
  if (face === 'squint') {
    return (
      <path
        d={side === 'l' ? `M ${cx - 7} ${cy} L ${cx + 6} ${cy + 2.5} L ${cx - 7} ${cy + 4.5}` : `M ${cx + 7} ${cy} L ${cx - 6} ${cy + 2.5} L ${cx + 7} ${cy + 4.5}`}
        fill="none" stroke={EYE_BRIGHT} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"
      />
    )
  }
  if (face === 'sad') {
    return (
      <g>
        <path
          d={side === 'l' ? `M ${cx - 7} ${cy + 2} Q ${cx} ${cy - 2} ${cx + 6.5} ${cy - 1}` : `M ${cx - 6.5} ${cy - 1} Q ${cx} ${cy - 2} ${cx + 7} ${cy + 2}`}
          fill="none" stroke={EYE_MAIN} strokeWidth="2.6" strokeLinecap="round" opacity="0.88"
        />
        <ellipse cx={cx} cy={cy + 3} rx={4} ry={2.8} fill={EYE_MAIN} opacity="0.6" />
      </g>
    )
  }
  if (face === 'annoyed') {
    return (
      <g>
        <path
          d={side === 'l'
            ? `M ${cx - 7.5} ${cy - 4} L ${cx + 7} ${cy - 0.5} L ${cx + 7} ${cy + 3.5} Q ${cx} ${cy + 5.5} ${cx - 7.5} ${cy + 2.5} Z`
            : `M ${cx + 7.5} ${cy - 4} L ${cx - 7} ${cy - 0.5} L ${cx - 7} ${cy + 3.5} Q ${cx} ${cy + 5.5} ${cx + 7.5} ${cy + 2.5} Z`}
          fill="#ff9e66"
        />
        <circle cx={cx + (side === 'l' ? 1.5 : -1.5)} cy={cy + 1.5} r="1.4" fill="#fff6eb" />
      </g>
    )
  }
  if (face === 'smirk') {
    return side === 'r' ? (
      <g>
        <ellipse cx={cx} cy={cy - 1.5} rx={6.4} ry={7.4} fill="url(#kEyeGrad)" />
        <circle cx={cx - 1.5} cy={cy - 3.5} r="2.2" fill="#fffdf6" />
      </g>
    ) : (
      <g>
        <path d={`M ${cx - 7.5} ${cy - 2.5} L ${cx + 7.5} ${cy - 0.5} L ${cx + 7} ${cy + 4} Q ${cx} ${cy + 5} ${cx - 7} ${cy + 3} Z`} fill="url(#kEyeGrad)" />
        <circle cx={cx + 1} cy={cy + 1} r="1.5" fill="#fffdf6" />
      </g>
    )
  }
  const dy = face === 'think' && side === 'l' ? -1.5 : 0
  const rx = face === 'surprised' ? 7.2 : 6.4
  const ry = face === 'surprised' ? 8.6 : face === 'think' && side === 'r' ? 5.2 : 7.8
  return (
    <g>
      <ellipse cx={cx} cy={cy + dy} rx={rx + 1.8} ry={ry + 1.8} fill={EYE_MAIN} opacity="0.18" />
      <ellipse className="mascot-eye" cx={cx} cy={cy + dy} rx={rx} ry={ry} fill="url(#kEyeGrad)" />
      <circle cx={cx - 1.9} cy={cy + dy - 2.4} r="2.1" fill="#ffffff" opacity="0.94" />
      <circle cx={cx + 2.1} cy={cy + dy + 2.1} r="1" fill="#ffffff" opacity="0.5" />
    </g>
  )
}

function Mouth({ pose, mouth }: { pose: Pose; mouth: number }) {
  if (pose === 'speak') {
    const k = Math.max(0.15, mouth)
    const bars = [0.55, 0.9, 1.0, 0.85, 0.5]
    return (
      <g transform="translate(100, 86)">
        {bars.map((weight, i) => {
          const x = (i - 2) * 5.2
          const h = Math.max(2.6, (3.2 + k * 9.5) * weight)
          return (
            <rect
              key={i}
              x={x - 1.5}
              y={-h / 2}
              width="3"
              height={h}
              rx="1.5"
              fill={i === 2 ? EYE_BRIGHT : EYE_MAIN}
              opacity={0.75 + k * 0.25}
            />
          )
        })}
      </g>
    )
  }
  if (pose === 'smirk') {
    return <path d="M 92 85 Q 100 88 109 82.5" fill="none" stroke={EYE_MAIN} strokeWidth="2.3" strokeLinecap="round" />
  }
  if (pose === 'happy' || pose === 'dance' || pose === 'celebrate' || pose === 'wave' || pose === 'enter') {
    return <path d="M 91 83.5 Q 100 90 109 83.5" fill="none" stroke={EYE_BRIGHT} strokeWidth="2.4" strokeLinecap="round" />
  }
  if (pose === 'sad' || pose === 'annoyed') {
    return <path d="M 93 87 Q 100 83.5 107 87" fill="none" stroke="#ff9e66" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
  }
  if (pose === 'listen') {
    return <circle cx="100" cy="85" r="2.6" fill={EYE_MAIN} opacity="0.82" />
  }
  return <path d="M 95 85.5 Q 100 87 105 85.5" fill="none" stroke={EYE_MAIN} strokeWidth="1.9" strokeLinecap="round" opacity="0.52" />
}

export function Mascot({ pose, mouth = 0, tilt = 0, facing = 1, size = 120, headOnly = false }: {
  pose: Pose
  mouth?: number
  tilt?: number
  facing?: 1 | -1
  size?: number
  headOnly?: boolean
}) {
  const face = FACE[pose] ?? 'open'
  const style = {
    '--tilt': `${tilt}deg`,
    '--facing': facing,
    width: size,
    height: headOnly ? size * (112 / 148) : size * 1.12,
  } as CSSProperties
  const level = pose === 'speak' ? Math.min(1, Math.max(0, mouth)) : 0
  const showPhones = pose === 'dance' || pose === 'celebrate'
  const showJet = pose === 'walk' || pose === 'drag' || pose === 'dash' || pose === 'dance' || pose === 'enter'
  const activeMoodRing = pose === 'annoyed' || pose === 'smirk' ? '#fb923c' : pose === 'listen' || pose === 'work' ? '#818cf8' : EYE_MAIN

  return (
    <svg viewBox={headOnly ? '26 4 148 112' : '0 0 200 224'} className={`mascot pose-${pose}${headOnly ? ' head-only' : ''}`} style={style} aria-hidden="true">
      <defs>
        <radialGradient id="kShellGrad" cx="38%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#323748" />
          <stop offset="55%" stopColor="#1b1f2b" />
          <stop offset="100%" stopColor="#0f121a" />
        </radialGradient>
        <radialGradient id="kBodyGrad" cx="40%" cy="26%" r="75%">
          <stop offset="0%" stopColor="#2c3140" />
          <stop offset="65%" stopColor="#171a24" />
          <stop offset="100%" stopColor="#0d0f17" />
        </radialGradient>
        <linearGradient id="kVisorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#080a10" />
          <stop offset="100%" stopColor="#121623" />
        </linearGradient>
        <linearGradient id="kEyeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff7e2" />
          <stop offset="45%" stopColor="#ffd788" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <radialGradient id="kCoreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={activeMoodRing} stopOpacity="0.9" />
          <stop offset="55%" stopColor={VIOLET_ACCENT} stopOpacity="0.35" />
          <stop offset="100%" stopColor={VIOLET_ACCENT} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="kFloorGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>

      {!headOnly && (
        <>
          <ellipse className="mascot-shadow" cx="100" cy="204" rx="44" ry="8" fill="rgba(0,0,0,0.34)" />
          <ellipse className="mascot-aura" cx="100" cy="198" rx="34" ry="7" fill="url(#kFloorGlow)" />
        </>
      )}

      <g className="mascot-actor">
        {/* Lower articulated chassis & thruster */}
        {!headOnly && (
          <g className="mascot-body">
            {/* Hover thrust plume when moving/dancing */}
            {showJet && (
              <path
                className="mascot-thruster"
                d="M 88 182 Q 100 202 112 182 Q 100 190 88 182 Z"
                fill="url(#kCoreGlow)"
              />
            )}

            {/* Left articulated arm */}
            <g className="mascot-arm mascot-arm-l">
              <rect x="44" y="118" width="17" height="44" rx="8.5" fill="url(#kShellGrad)" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
              <circle cx="52.5" cy="154" r="3.5" fill={activeMoodRing} opacity="0.72" />
            </g>

            {/* Right articulated arm */}
            <g className="mascot-arm mascot-arm-r">
              <rect x="139" y="118" width="17" height="44" rx="8.5" fill="url(#kShellGrad)" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
              <circle cx="147.5" cy="154" r="3.5" fill={activeMoodRing} opacity="0.72" />
            </g>

            {/* Torso pod */}
            <rect x="63" y="109" width="74" height="72" rx="32" fill="url(#kBodyGrad)" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
            <path d="M 74 126 Q 100 120 126 126" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.2" />

            {/* Ambient torso reactor core */}
            <circle cx="100" cy="147" r="14" fill="url(#kCoreGlow)" />
            <circle className="mascot-core" cx="100" cy="147" r="6.5" fill="#12151f" stroke={activeMoodRing} strokeWidth="2.2" />
            <circle cx="100" cy="147" r="2.6" fill={EYE_BRIGHT} />

            {/* Feet / hover stabilizers */}
            <g className="mascot-feet">
              <rect className="mascot-foot-l" x="72" y="176" width="21" height="14" rx="7" fill="#171b26" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
              <rect className="mascot-foot-r" x="107" y="176" width="21" height="14" rx="7" fill="#171b26" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            </g>
          </g>
        )}

        {/* Sculpted Head Assembly */}
        <g className="mascot-head">
          {/* Floating Ember Crown Halo */}
          <g className="mascot-halo">
            <path d="M 74 19 Q 100 10 126 19" fill="none" stroke={activeMoodRing} strokeWidth="2.4" strokeLinecap="round" opacity="0.88" />
            <circle cx="100" cy="13" r="3" fill={EYE_BRIGHT} />
          </g>

          {/* Expressive Cyber-Ear Fins */}
          <g className="mascot-ear mascot-ear-l">
            <path d="M 41 56 C 32 52 29 66 31 78 C 33 87 40 90 45 87 Z" fill="#1d2230" stroke="rgba(255,255,255,0.16)" strokeWidth="1.1" />
            <line x1="36" y1="62" x2="36" y2="80" stroke={activeMoodRing} strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
          </g>
          <g className="mascot-ear mascot-ear-r">
            <path d="M 159 56 C 168 52 171 66 169 78 C 167 87 160 90 155 87 Z" fill="#1d2230" stroke="rgba(255,255,255,0.16)" strokeWidth="1.1" />
            <line x1="164" y1="62" x2="164" y2="80" stroke={activeMoodRing} strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
          </g>

          {/* Main Helmet Sphere */}
          <rect x="43" y="25" width="114" height="84" rx="40" fill="url(#kShellGrad)" stroke="rgba(255,255,255,0.18)" strokeWidth="1.4" />
          {/* Top rim specular glaze */}
          <path d="M 62 34 Q 100 26 138 34" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2.2" strokeLinecap="round" />

          {/* Recessed OLED Visor Faceplate */}
          <rect x="53" y="38" width="94" height="60" rx="28" fill="url(#kVisorGrad)" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" />
          {/* Subtle glass glint across visor */}
          <path d="M 65 44 Q 90 41 114 43" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.8" strokeLinecap="round" />

          {/* Cheek accents */}
          {(face === 'happy' || pose === 'dance' || pose === 'celebrate') && (
            <>
              <ellipse cx="66" cy="79" rx="5.5" ry="2.6" fill="#f59e0b" opacity="0.28" />
              <ellipse cx="134" cy="79" rx="5.5" ry="2.6" fill="#f59e0b" opacity="0.28" />
            </>
          )}

          {/* Expressive Eyes & Mouth inside Gaze Group */}
          <g className="mascot-gaze">
            <Eye face={face} side="l" />
            <Eye face={face} side="r" />
            <Mouth pose={pose} mouth={level} />
          </g>

          {/* Music Headphones Overlay */}
          {showPhones && (
            <g className="mascot-headphones">
              <path d="M 41 64 C 41 14 159 14 159 64" fill="none" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" />
              <rect x="35" y="54" width="12" height="28" rx="6" fill="#8b5cf6" stroke="#ede9fe" strokeWidth="1.2" />
              <rect x="153" y="54" width="12" height="28" rx="6" fill="#8b5cf6" stroke="#ede9fe" strokeWidth="1.2" />
            </g>
          )}
        </g>

        {/* Contextual Thinking/Work/Point Overlays */}
        {pose === 'think' && (
          <g fill={EYE_MAIN} opacity="0.88">
            <circle className="mascot-dot mascot-dot-1" cx="155" cy="24" r="3" />
            <circle className="mascot-dot mascot-dot-2" cx="166" cy="14" r="4" />
            <circle className="mascot-dot mascot-dot-3" cx="179" cy="6" r="5" fill={VIOLET_ACCENT} />
          </g>
        )}
        {pose === 'sleep' && (
          <g fill={EYE_MAIN} fontSize="14" fontWeight="700" fontFamily="system-ui, sans-serif">
            <text className="mascot-z mascot-z-1" x="150" y="34">z</text>
            <text className="mascot-z mascot-z-2" x="163" y="21">Z</text>
          </g>
        )}
        {pose === 'clean' && (
          <path className="mascot-sparkle" d="M 158 22 L 160 28 L 166 30 L 160 32 L 158 38 L 156 32 L 150 30 L 156 28 Z" fill={EYE_BRIGHT} />
        )}
        {pose === 'work' && (
          <g className="mascot-work-glint" stroke={VIOLET_ACCENT} strokeWidth="2.2" strokeLinecap="round" fill="none">
            <path d="M 154 22 L 164 22 M 159 17 L 159 27" />
            <circle cx="170" cy="14" r="2.2" fill={EYE_BRIGHT} stroke="none" />
          </g>
        )}
        {(pose === 'point' || pose === 'dash') && (
          <path d="M 158 76 L 176 76 M 169 69 L 176 76 L 169 83" fill="none" stroke={EYE_MAIN} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </g>
    </svg>
  )
}
