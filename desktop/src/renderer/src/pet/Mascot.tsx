/**
 * KALKI's desktop companion — original Kuro-Ember Streetwear Cyber-Cat wearing
 * an oversized charcoal hoodie, amber tech goggles raised over the hood, sleek wire
 * glasses, animated cat ears & tail, and sneakers. Pure SVG + CSS keyframes.
 */
import type { CSSProperties } from 'react'

export type Pose =
  | 'idle' | 'look-left' | 'look-right' | 'clean' | 'stretch' | 'sleep' | 'wake'
  | 'wave' | 'listen' | 'think' | 'speak' | 'walk' | 'drag' | 'drop' | 'annoyed' | 'rage' | 'happy' | 'sad' | 'enter'
  | 'dance' | 'celebrate' | 'work' | 'dash' | 'point' | 'inspect' | 'nod' | 'smirk'
  | 'sit-chair' | 'perch' | 'teleport-out' | 'teleport-in' | 'peek'

type Face = 'open' | 'happy' | 'sleep' | 'blink' | 'listen' | 'think' | 'surprised' | 'annoyed' | 'rage' | 'sad' | 'squint' | 'smirk'

const FACE: Record<Pose, Face> = {
  idle: 'open',
  'look-left': 'open',
  'look-right': 'open',
  clean: 'squint',
  stretch: 'happy',
  sleep: 'sleep',
  wake: 'blink',
  wave: 'happy',
  listen: 'listen',
  think: 'think',
  speak: 'open',
  walk: 'open',
  drag: 'surprised',
  drop: 'blink',
  annoyed: 'annoyed',
  rage: 'rage',
  happy: 'happy',
  sad: 'sad',
  enter: 'happy',
  dance: 'happy',
  celebrate: 'happy',
  work: 'think',
  dash: 'surprised',
  point: 'happy',
  inspect: 'think',
  nod: 'happy',
  smirk: 'smirk',
  'sit-chair': 'happy',
  perch: 'open',
  'teleport-out': 'surprised',
  'teleport-in': 'happy',
  peek: 'smirk',
}

const AMBER = '#f7c873'
const AMBER_BRIGHT = '#fff2d2'
const CORAL = '#e98052'
const FUR_CREAM = '#f3e7d7'
const FUR_SHADE = '#d9cab6'

function CatEye({ face, side }: { face: Face; side: 'l' | 'r' }) {
  const cx = side === 'l' ? 84 : 116
  const cy = 67
  if (face === 'sleep') {
    return <path d={`M ${cx - 7} ${cy + 2} Q ${cx} ${cy + 6.5} ${cx + 7} ${cy + 2}`} fill="none" stroke="#241b17" strokeWidth="2.6" strokeLinecap="round" />
  }
  if (face === 'blink') {
    return <line x1={cx - 7} y1={cy + 1.5} x2={cx + 7} y2={cy + 1.5} stroke="#241b17" strokeWidth="2.8" strokeLinecap="round" />
  }
  if (face === 'happy') {
    return <path d={`M ${cx - 6.8} ${cy + 3} Q ${cx} ${cy - 5} ${cx + 6.8} ${cy + 3}`} fill="none" stroke="#261b14" strokeWidth="2.8" strokeLinecap="round" />
  }
  if (face === 'squint') {
    return (
      <path
        d={side === 'l'
          ? `M ${cx - 6.5} ${cy} L ${cx + 5.5} ${cy + 2.4} L ${cx - 6.5} ${cy + 4.4}`
          : `M ${cx + 6.5} ${cy} L ${cx - 5.5} ${cy + 2.4} L ${cx + 6.5} ${cy + 4.4}`}
        fill="none" stroke="#261b14" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
      />
    )
  }
  if (face === 'sad') {
    return (
      <g>
        <path
          d={side === 'l'
            ? `M ${cx - 6.5} ${cy + 2.5} Q ${cx} ${cy - 1.5} ${cx + 6} ${cy - 0.5}`
            : `M ${cx - 6} ${cy - 0.5} Q ${cx} ${cy - 1.5} ${cx + 6.5} ${cy + 2.5}`}
          fill="none" stroke="#241b17" strokeWidth="2.4" strokeLinecap="round"
        />
        <ellipse cx={cx} cy={cy + 3.5} rx={4.2} ry={3.2} fill="#1f1814" />
      </g>
    )
  }
  if (face === 'annoyed' || face === 'rage') {
    const glow = face === 'rage' ? '#ff4d4d' : '#f59e0b'
    return (
      <g>
        <path
          d={side === 'l'
            ? `M ${cx - 7.5} ${cy - 4.2} L ${cx + 7.2} ${cy - 0.3} L ${cx + 6.5} ${cy + 4.4} Q ${cx} ${cy + 6.2} ${cx - 7.2} ${cy + 3.0} Z`
            : `M ${cx + 7.5} ${cy - 4.2} L ${cx - 7.2} ${cy - 0.3} L ${cx - 6.5} ${cy + 4.4} Q ${cx} ${cy + 6.2} ${cx + 7.2} ${cy + 3.0} Z`}
          fill="#1b1111"
        />
        <ellipse cx={cx + (side === 'l' ? 1 : -1)} cy={cy + 2} rx="2.1" ry="3.2" fill={glow} />
        <circle cx={cx + (side === 'l' ? 1 : -1)} cy={cy + 1.2} r="1" fill="#fff7e6" />
      </g>
    )
  }
  if (face === 'smirk') {
    return side === 'r' ? (
      <g>
        <ellipse className="mascot-eye" cx={cx} cy={cy - 1} rx="6" ry="7.2" fill="#1b1512" />
        <ellipse cx={cx} cy={cy + 0.5} rx="3.4" ry="4.8" fill="url(#kCatIris)" />
        <circle cx={cx - 1.6} cy={cy - 2.6} r="1.9" fill="#ffffff" />
      </g>
    ) : (
      <g>
        <path d={`M ${cx - 7} ${cy - 1.8} L ${cx + 6.8} ${cy - 0.2} L ${cx + 6.2} ${cy + 3.8} Q ${cx} ${cy + 5} ${cx - 6.4} ${cy + 2.8} Z`} fill="#1b1512" />
        <circle cx={cx + 0.8} cy={cy + 1} r="1.6" fill={AMBER} />
      </g>
    )
  }

  const dy = face === 'think' && side === 'l' ? -1.4 : 0
  const rx = face === 'surprised' ? 6.6 : 6.0
  const ry = face === 'surprised' ? 7.8 : face === 'think' && side === 'r' ? 5.2 : 7.0
  return (
    <g>
      <ellipse className="mascot-eye" cx={cx} cy={cy + dy} rx={rx} ry={ry} fill="#1b1512" />
      <ellipse cx={cx} cy={cy + dy + 0.6} rx={rx * 0.62} ry={ry * 0.72} fill="url(#kCatIris)" />
      <ellipse cx={cx} cy={cy + dy + 0.7} rx={face === 'surprised' ? 1.7 : 1.4} ry={ry * 0.56} fill="#140f0c" />
      <circle cx={cx - 1.8} cy={cy + dy - 2.3} r="2.0" fill="#ffffff" opacity="0.95" />
      <circle cx={cx + 1.8} cy={cy + dy + 2.0} r="1.0" fill="#ffffff" opacity="0.6" />
    </g>
  )
}

function CatMouth({ pose, mouth }: { pose: Pose; mouth: number }) {
  if (pose === 'speak') {
    const k = Math.max(0.18, Math.min(1, mouth))
    const openH = 2.5 + k * 7.5
    return (
      <g>
        <ellipse cx="100" cy={84 + openH * 0.35} rx={4.6 + k * 1.4} ry={openH} fill="#36181c" stroke="#241b17" strokeWidth="1.5" />
        <ellipse cx="100" cy={84 + openH * 0.65} rx="3.1" ry={Math.max(1.2, openH * 0.42)} fill="#f28482" />
      </g>
    )
  }
  if (pose === 'smirk') {
    return <path d="M 93 84.5 Q 100 87 108 82" fill="none" stroke="#2a1f1a" strokeWidth="2.1" strokeLinecap="round" />
  }
  if (pose === 'rage') {
    return (
      <g>
        <path d="M 91 86.5 Q 100 80.5 109 86.5" fill="#471316" stroke="#2a1f1a" strokeWidth="2.1" strokeLinecap="round" />
        <polygon points="94,85 96,87.5 98,84.5" fill="#fffaf0" />
        <polygon points="102,84.5 104,87.5 106,85" fill="#fffaf0" />
      </g>
    )
  }
  if (pose === 'sad' || pose === 'annoyed') {
    return <path d="M 94 86.5 Q 100 83 106 86.5" fill="none" stroke="#2a1f1a" strokeWidth="2.0" strokeLinecap="round" />
  }
  if (pose === 'listen') {
    return <circle cx="100" cy="84.5" r="2.3" fill="#2a1f1a" />
  }
  // Classic cute cat ":3" mouth
  return (
    <path
      d={pose === 'happy' || pose === 'dance' || pose === 'celebrate' || pose === 'sit-chair'
        ? 'M 92 83 Q 96 87 100 83 Q 104 87 108 83'
        : 'M 93.5 83.2 Q 96.8 85.8 100 83.2 Q 103.2 85.8 106.5 83.2'}
      fill="none" stroke="#2a1f1a" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round"
    />
  )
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
    height: headOnly ? size * (112 / 148) : size * 1.15,
  } as CSSProperties
  const level = pose === 'speak' ? Math.min(1, Math.max(0, mouth)) : 0
  const showPhones = pose === 'dance' || pose === 'celebrate'
  const showPortal = pose === 'teleport-out' || pose === 'teleport-in'
  const showChair = pose === 'sit-chair'

  return (
    <svg viewBox={headOnly ? '26 4 148 112' : '0 0 200 230'} className={`mascot pose-${pose}${headOnly ? ' head-only' : ''}`} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="kHoodGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2e3548" />
          <stop offset="55%" stopColor="#1d2231" />
          <stop offset="100%" stopColor="#12151f" />
        </linearGradient>
        <linearGradient id="kHoodInner" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#141824" />
          <stop offset="100%" stopColor="#232838" />
        </linearGradient>
        <linearGradient id="kPantsGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#24293d" />
          <stop offset="100%" stopColor="#151824" />
        </linearGradient>
        <linearGradient id="kGoggleLens" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffe7a8" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id="kCatIris" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff0b8" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id="kPortalGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe3a3" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#8b5cf6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ground contact shadow & portal ring */}
      {!headOnly && (
        <>
          <ellipse className="mascot-shadow" cx="100" cy="212" rx="44" ry="8" fill="rgba(0,0,0,0.34)" />
          {showPortal && (
            <g className="mascot-portal">
              <ellipse cx="100" cy="204" rx="52" ry="13" fill="url(#kPortalGrad)" />
              <ellipse cx="100" cy="204" rx="48" ry="11" fill="none" stroke={AMBER_BRIGHT} strokeWidth="2.4" strokeDasharray="10 6" />
              <ellipse cx="100" cy="204" rx="34" ry="7.5" fill="none" stroke="#c4b5fd" strokeWidth="1.6" />
            </g>
          )}
        </>
      )}

      <g className="mascot-actor">
        {/* Cyber lounge chair behind character when lounging */}
        {!headOnly && showChair && (
          <g className="mascot-chair">
            <rect x="64" y="100" width="72" height="62" rx="18" fill="#181c28" stroke="rgba(255,255,255,0.16)" strokeWidth="1.4" />
            <rect x="70" y="106" width="60" height="44" rx="12" fill="#232838" />
            <rect x="56" y="156" width="88" height="16" rx="8" fill="#1a1f2c" stroke="rgba(247,200,115,0.35)" strokeWidth="1.2" />
            <line x1="100" y1="172" x2="100" y2="202" stroke="#64748b" strokeWidth="6" strokeLinecap="round" />
            <path d="M 72 204 L 128 204" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="72" cy="206" r="4" fill="#475569" />
            <circle cx="128" cy="206" r="4" fill="#475569" />
          </g>
        )}

        {/* Articulated Cat Tail */}
        {!headOnly && (
          <g className="mascot-tail">
            <path
              d="M 67 166 C 42 162 28 142 36 122 C 41 109 53 113 49 124 C 45 134 52 148 70 153"
              fill="none" stroke="#2b2625" strokeWidth="10" strokeLinecap="round"
            />
            <path
              d="M 36 122 C 39 114 47 113 49 121"
              fill="none" stroke={AMBER} strokeWidth="9.5" strokeLinecap="round"
            />
          </g>
        )}

        {/* Torso, Hoodie, Sleeves & Sneakers */}
        {!headOnly && (
          <g className="mascot-body">
            {/* Feet / Sneakers */}
            <g className="mascot-feet">
              <g className="mascot-foot-l">
                <rect x="73" y="168" width="20" height="24" rx="8" fill="url(#kPantsGrad)" />
                <path d="M 67 192 Q 70 185 95 186 L 95 198 Q 81 200 67 197 Z" fill="#1b1f2d" stroke="rgba(255,255,255,0.18)" strokeWidth="1.1" />
                <path d="M 68 196 L 94 196" stroke={AMBER} strokeWidth="2.4" strokeLinecap="round" />
              </g>
              <g className="mascot-foot-r">
                <rect x="107" y="168" width="20" height="24" rx="8" fill="url(#kPantsGrad)" />
                <path d="M 105 186 Q 130 185 133 192 L 133 197 Q 119 200 105 198 Z" fill="#1b1f2d" stroke="rgba(255,255,255,0.18)" strokeWidth="1.1" />
                <path d="M 106 196 L 132 196" stroke={AMBER} strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>

            {/* Left Hoodie Sleeve + Paw */}
            <g className="mascot-arm mascot-arm-l">
              <path d="M 65 112 Q 44 126 44 152 Q 44 162 56 162 Q 66 161 68 134 Z" fill="url(#kHoodGrad)" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
              <ellipse cx="52" cy="161" rx="7.5" ry="6.5" fill={FUR_CREAM} stroke="#2a1f1a" strokeWidth="1.2" />
            </g>

            {/* Right Hoodie Sleeve + Paw (plus coffee mug in sit-chair / glint in clean!) */}
            <g className="mascot-arm mascot-arm-r">
              <path d="M 135 112 Q 156 126 156 152 Q 156 162 144 162 Q 134 161 132 134 Z" fill="url(#kHoodGrad)" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
              <ellipse cx="148" cy="161" rx="7.5" ry="6.5" fill={FUR_CREAM} stroke="#2a1f1a" strokeWidth="1.2" />
              {showChair && (
                <g transform="translate(142, 138)">
                  <rect x="0" y="6" width="16" height="16" rx="3.5" fill="#f8fafc" stroke="#334155" strokeWidth="1.4" />
                  <path d="M 16 10 Q 21 10 21 14 Q 21 18 16 18" fill="none" stroke="#f8fafc" strokeWidth="2.2" />
                  <path className="mascot-steam" d="M 5 3 Q 3 -2 6 -5 M 11 3 Q 13 -2 10 -5" fill="none" stroke={AMBER_BRIGHT} strokeWidth="1.6" strokeLinecap="round" />
                </g>
              )}
            </g>

            {/* Streetwear Hoodie Torso */}
            <path d="M 63 114 Q 63 102 100 102 Q 137 102 137 114 L 140 166 Q 139 175 100 175 Q 61 175 60 166 Z" fill="url(#kHoodGrad)" stroke="rgba(255,255,255,0.16)" strokeWidth="1.3" />
            {/* Kangaroo pocket */}
            <path d="M 74 146 L 126 146 L 130 165 Q 100 168 70 165 Z" fill="#171b27" stroke="rgba(255,255,255,0.09)" strokeWidth="1.1" />
            {/* Ember K emblem */}
            <path d="M 96 125 L 96 136 M 104 125 L 97 130.5 L 105 136" fill="none" stroke={AMBER} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {/* Hoodie drawstrings */}
            <path d="M 88 106 L 86 129" stroke={CORAL} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M 112 106 L 114 129" stroke={CORAL} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="86" cy="130" r="2.2" fill={AMBER_BRIGHT} />
            <circle cx="114" cy="130" r="2.2" fill={AMBER_BRIGHT} />
          </g>
        )}

        {/* Sculpted Hooded Cat Head + Ears + Tech Goggles + Glasses */}
        <g className="mascot-head">
          {/* Outer Hoodie Back Collar */}
          <ellipse cx="100" cy="64" rx="56" ry="50" fill="url(#kHoodGrad)" stroke="rgba(255,255,255,0.16)" strokeWidth="1.4" />

          {/* Pointed Cat Ears poking through Hoodie */}
          <g className="mascot-ear mascot-ear-l">
            <path d="M 55 34 L 44 6 L 78 22 Z" fill="#2c2522" stroke="rgba(255,255,255,0.18)" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M 57 30 L 50 13 L 71 23 Z" fill="#f3a683" opacity="0.88" />
          </g>
          <g className="mascot-ear mascot-ear-r">
            <path d="M 145 34 L 156 6 L 122 22 Z" fill="#2c2522" stroke="rgba(255,255,255,0.18)" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M 143 30 L 150 13 L 129 23 Z" fill="#f3a683" opacity="0.88" />
          </g>

          {/* Dark Hood Opening Ring + Face Fur Cushion */}
          <ellipse cx="100" cy="68" rx="46" ry="40" fill="url(#kHoodInner)" stroke="rgba(247,200,115,0.22)" strokeWidth="1.4" />
          <ellipse cx="100" cy="70" rx="40" ry="34" fill={FUR_CREAM} stroke={FUR_SHADE} strokeWidth="1.5" />

          {/* Cheek Fur Tufts */}
          <path d="M 60 66 L 54 71 L 61 75" fill={FUR_CREAM} />
          <path d="M 140 66 L 146 71 L 139 75" fill={FUR_CREAM} />

          {/* Soft Cheek Blush */}
          <ellipse cx="70" cy="78" rx="5.2" ry="2.6" fill={CORAL} opacity={face === 'happy' || pose === 'dance' || pose === 'sit-chair' ? 0.42 : 0.2} />
          <ellipse cx="130" cy="78" rx="5.2" ry="2.6" fill={CORAL} opacity={face === 'happy' || pose === 'dance' || pose === 'sit-chair' ? 0.42 : 0.2} />

          {/* Whiskers */}
          <g stroke="#8c7a6b" strokeWidth="1.5" strokeLinecap="round" opacity="0.72">
            <line x1="56" y1="73" x2="69" y2="75" />
            <line x1="55" y1="80" x2="69" y2="79" />
            <line x1="144" y1="73" x2="131" y2="75" />
            <line x1="145" y1="80" x2="131" y2="79" />
          </g>

          {/* Gaze Group: Cat Eyes + Tiny Pink Nose + Mouth + Round Wire Glasses */}
          <g className="mascot-gaze">
            <CatEye face={face} side="l" />
            <CatEye face={face} side="r" />

            {/* Sleek Titanium Wire-Frame Round Glasses */}
            <g className="mascot-glasses">
              <circle cx="84" cy="67" r="11.5" fill="rgba(255,248,230,0.09)" stroke="#384152" strokeWidth="2.1" />
              <circle cx="116" cy="67" r="11.5" fill="rgba(255,248,230,0.09)" stroke="#384152" strokeWidth="2.1" />
              <path d="M 95.5 66 Q 100 63.5 104.5 66" fill="none" stroke="#384152" strokeWidth="2.1" strokeLinecap="round" />
              <line x1="65" y1="65" x2="72.5" y2="66.5" stroke="#384152" strokeWidth="2" strokeLinecap="round" />
              <line x1="135" y1="65" x2="127.5" y2="66.5" stroke="#384152" strokeWidth="2" strokeLinecap="round" />
              {/* Specular reflection streaks */}
              <path d="M 78 60 L 82 58" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
              <path d="M 110 60 L 114 58" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
            </g>

            {/* Cute Feline Triangle Nose & Animated Mouth */}
            <path d="M 97.2 76.5 L 102.8 76.5 L 100 79.8 Z" fill="#e07a5f" />
            <CatMouth pose={pose} mouth={level} />
          </g>

          {/* Signature Forehead Cyberpunk Tech Goggles on Hood Brim */}
          <g className="mascot-goggles">
            {/* Elastic side strap */}
            <path d="M 48 44 Q 100 32 152 44" fill="none" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
            {/* Left & Right Dual Goggle Housings */}
            <rect x="65" y="29" width="31" height="19" rx="9.5" fill="#181b26" stroke="#64748b" strokeWidth="1.8" />
            <rect x="104" y="29" width="31" height="19" rx="9.5" fill="#181b26" stroke="#64748b" strokeWidth="1.8" />
            <rect x="94" y="36" width="12" height="5" rx="2.5" fill="#475569" />
            {/* Amber Glow Lenses */}
            <rect x="69" y="32.5" width="23" height="12" rx="6" fill="url(#kGoggleLens)" />
            <rect x="108" y="32.5" width="23" height="12" rx="6" fill="url(#kGoggleLens)" />
            <path d="M 73 36 L 83 36" stroke="#fff9e6" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
            <path d="M 112 36 L 122 36" stroke="#fff9e6" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
          </g>

          {/* Music Headphones when vibing/dancing */}
          {showPhones && (
            <g className="mascot-headphones">
              <path d="M 43 66 C 43 16 157 16 157 66" fill="none" stroke="#c4b5fd" strokeWidth="4.2" strokeLinecap="round" />
              <rect x="36" y="54" width="12" height="28" rx="6" fill="#7c3aed" stroke="#ede9fe" strokeWidth="1.3" />
              <rect x="152" y="54" width="12" height="28" rx="6" fill="#7c3aed" stroke="#ede9fe" strokeWidth="1.3" />
            </g>
          )}
        </g>

        {/* Subtle Non-Obstructive Poses Badges (no speech cloud!) */}
        {(pose === 'annoyed' || pose === 'rage') && (
          <g>
            {/* Comic anger vein pop near temple */}
            <path d="M 134 44 L 138 40 M 134 40 L 138 44" stroke="none" />
            <path
              className="mascot-anger-mark"
              d="M 134 43 Q 137 46 141 43 M 134 51 Q 137 48 141 51 M 133 44 Q 136 47 133 50 M 142 44 Q 139 47 142 50"
              fill="none" stroke={pose === 'rage' ? '#ef4444' : '#f97316'} strokeWidth="2.2" strokeLinecap="round"
            />
            {pose === 'rage' && (
              <g className="mascot-steam" fill="#ef4444" opacity="0.85">
                <circle cx="52" cy="36" r="4.5" />
                <circle cx="148" cy="32" r="5" />
              </g>
            )}
          </g>
        )}
        {pose === 'think' && (
          <g fill={AMBER} opacity="0.9">
            <circle className="mascot-dot mascot-dot-1" cx="155" cy="24" r="3" />
            <circle className="mascot-dot mascot-dot-2" cx="166" cy="14" r="4" />
            <circle className="mascot-dot mascot-dot-3" cx="179" cy="6" r="5" fill="#8b5cf6" />
          </g>
        )}
        {pose === 'sleep' && (
          <g fill={AMBER} fontSize="14" fontWeight="700" fontFamily="system-ui, sans-serif">
            <text className="mascot-z mascot-z-1" x="150" y="34">z</text>
            <text className="mascot-z mascot-z-2" x="163" y="21">Z</text>
          </g>
        )}
        {pose === 'clean' && (
          <g>
            <path className="mascot-sparkle" d="M 134 50 L 136 55 L 141 57 L 136 59 L 134 64 L 132 59 L 127 57 L 132 55 Z" fill={AMBER_BRIGHT} />
            <path className="mascot-sparkle" d="M 68 54 L 69.5 58 L 73 59.5 L 69.5 61 L 68 65 L 66.5 61 L 63 59.5 L 66.5 58 Z" fill={AMBER_BRIGHT} />
          </g>
        )}
        {(pose === 'point' || pose === 'dash') && (
          <path d="M 158 76 L 178 76 M 170 68 L 178 76 L 170 84" fill="none" stroke={AMBER_BRIGHT} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </g>
    </svg>
  )
}
