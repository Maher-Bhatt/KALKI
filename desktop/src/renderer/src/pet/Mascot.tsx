/**
 * KALKI's Pearl-White & Obsidian Chibi Sentinel Robot companion:
 * - Matte pearl-ceramic chassis & rounded sentinel helmet
 * - Glossy obsidian OLED visor with expressive glowing warm-amber eyes & audio EQ
 * - Signature glowing amber ear-cup headphones & top signal antenna
 * - Miniature illuminated laptop during `work` / `think`, lounge chair during `sit-chair`
 * - Zero wide blur filters so transparent desktop bounds stay crystal-clear on light windows
 */
import type { CSSProperties } from 'react'
import './pet.css'

export type Pose =
  | 'idle'
  | 'look-left'
  | 'look-right'
  | 'clean'
  | 'stretch'
  | 'sleep'
  | 'wake'
  | 'wave'
  | 'listen'
  | 'think'
  | 'speak'
  | 'walk'
  | 'drag'
  | 'drop'
  | 'annoyed'
  | 'rage'
  | 'happy'
  | 'sad'
  | 'enter'
  | 'dance'
  | 'celebrate'
  | 'work'
  | 'dash'
  | 'point'
  | 'inspect'
  | 'nod'
  | 'smirk'
  | 'sit-chair'
  | 'perch'
  | 'teleport-out'
  | 'teleport-in'
  | 'peek'

export function FuturisticCompanion({
  pose,
  mouth = 0,
  tilt = 0,
  facing = 1,
  size = 132,
  accentColor = '#38bdf8',
}: {
  pose: Pose
  mouth?: number
  tilt?: number
  facing?: 1 | -1
  size?: number
  accentColor?: string
}) {
  const active = Math.max(0, Math.min(1, mouth))
  const alertColor = pose === 'rage' || pose === 'sad' ? '#ef4444' : pose === 'listen' ? '#4ade80' : accentColor
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" className="select-none" aria-hidden="true">
      <defs>
        <radialGradient id="fut-core" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="45%" stopColor={alertColor} stopOpacity="0.85" />
          <stop offset="100%" stopColor="#090d16" stopOpacity="0.98" />
        </radialGradient>
      </defs>
      <g
        style={{
          transform: `rotate(${(tilt * 0.5).toFixed(1)}deg) scaleX(${facing})`,
          transformOrigin: '80px 80px',
          transition: 'transform 110ms ease-out',
        }}
      >
        {/* Outer telemetry orbital ring */}
        <circle cx="80" cy="80" r="62" fill="none" stroke={alertColor} strokeWidth="1.4" strokeDasharray="10 8" opacity="0.55" />
        <circle cx="80" cy="80" r="48" fill="none" stroke="#e4e4e7" strokeWidth="1.2" strokeDasharray="24 12" opacity="0.32" />
        {/* Faceted obsidian prism chassis */}
        <polygon points="80,22 128,54 114,126 46,126 32,54" fill="#0b0e17" stroke={alertColor} strokeWidth="2" />
        <polygon points="80,34 116,58 106,114 54,114 44,58" fill="#111726" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1" />
        {/* Reactive energy core */}
        <circle cx="80" cy="78" r={16 + active * 7} fill="url(#fut-core)" />
        {/* EQ telemetry bars below core */}
        {[0, 1, 2, 3, 4].map((idx) => {
          const barH = 4 + Math.round((active * 12 + (pose === 'think' ? 6 : 2)) * (idx === 2 ? 1 : idx === 1 || idx === 3 ? 0.75 : 0.5))
          return (
            <rect
              key={idx}
              x={60 + idx * 9}
              y={108 - barH}
              width="4.5"
              height={barH}
              rx="2"
              fill={alertColor}
              opacity="0.9"
            />
          )
        })}
      </g>
    </svg>
  )
}

const AMBER = '#f97316'
const AMBER_BRIGHT = '#fb923c'
const AMBER_HOT = '#fff7ed'
const PEARL_LIGHT = '#f4f5f7'
const PEARL_MID = '#d6dae3'
const PEARL_SHADE = '#9aa1b0'
const OBSIDIAN = '#090a0d'
const VISOR_DARK = '#050608'
const JOINT_DARK = '#161922'

function VisorEyes({
  pose,
  mouth,
}: {
  pose: Pose
  mouth: number
}) {
  const active = Math.max(0, Math.min(1, mouth))
  const happySet =
    pose === 'happy' || pose === 'celebrate' || pose === 'wave' || pose === 'dance' || pose === 'wake'

  if (pose === 'sleep') {
    return (
      <g className="mascot-visor-eyes">
        <path
          d="M 70 77 Q 79 84 88 77"
          fill="none"
          stroke={AMBER}
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path
          d="M 112 77 Q 121 84 130 77"
          fill="none"
          stroke={AMBER}
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.72"
        />
        <line x1="94" y1="90" x2="106" y2="90" stroke={AMBER} strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
      </g>
    )
  }

  if (pose === 'rage' || pose === 'annoyed') {
    const color = pose === 'rage' ? '#ef4444' : '#f97316'
    return (
      <g className="mascot-visor-eyes">
        <path d="M 69 70 L 89 77 L 75 83" fill="none" stroke={color} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 131 70 L 111 77 L 125 83" fill="none" stroke={color} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 88 92 L 94 89 L 100 92 L 106 89 L 112 92" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    )
  }

  if (pose === 'sad') {
    return (
      <g className="mascot-visor-eyes">
        <path d="M 70 79 Q 79 72 88 78" fill="none" stroke={AMBER} strokeWidth="3.2" strokeLinecap="round" opacity="0.82" />
        <path d="M 112 78 Q 121 72 130 79" fill="none" stroke={AMBER} strokeWidth="3.2" strokeLinecap="round" opacity="0.82" />
        <path d="M 91 92 Q 100 86 109 92" fill="none" stroke={AMBER} strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
      </g>
    )
  }

  if (happySet) {
    return (
      <g className="mascot-visor-eyes">
        <path
          d="M 70 80 L 79 68 L 88 80"
          fill="none"
          stroke={AMBER_HOT}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 112 80 L 121 68 L 130 80"
          fill="none"
          stroke={AMBER_HOT}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 93 90 Q 100 96 107 90"
          fill="none"
          stroke={AMBER_BRIGHT}
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </g>
    )
  }

  if (pose === 'smirk') {
    return (
      <g className="mascot-visor-eyes">
        <rect x="73" y="68" width="11" height="16" rx="5.5" fill={AMBER_HOT} />
        <path d="M 112 76 Q 121 69 130 76" fill="none" stroke={AMBER_HOT} strokeWidth="3.6" strokeLinecap="round" />
        <path d="M 93 90 Q 103 95 111 87" fill="none" stroke={AMBER_BRIGHT} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    )
  }

  if (pose === 'speak') {
    const heights = [4, 7, 11, 14, 11, 7, 4]
    return (
      <g className="mascot-visor-eyes">
        <rect x="74" y="64" width="9.5" height="13" rx="4.75" fill={AMBER_HOT} />
        <rect x="116.5" y="64" width="9.5" height="13" rx="4.75" fill={AMBER_HOT} />
        {/* Audio-reactive visor EQ bars */}
        <g transform="translate(81, 88)">
          {heights.map((h, i) => {
            const barH = Math.max(2.5, h * (0.28 + active * 0.72))
            return (
              <rect
                key={i}
                x={i * 6}
                y={6 - barH / 2}
                width="3"
                height={barH}
                rx="1.5"
                fill={AMBER_BRIGHT}
              />
            )
          })}
        </g>
      </g>
    )
  }

  // Focused, listening, looking, work, or calm default OLED eyes.
  const lookShift = pose === 'look-left' ? -5 : pose === 'look-right' ? 5 : 0
  const eyeH = pose === 'work' || pose === 'think' ? 11.5 : pose === 'listen' ? 17.5 : 15
  const eyeY = pose === 'work' || pose === 'think' ? 70 : 67

  return (
    <g className="mascot-visor-eyes mascot-blink" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
      <g className="mascot-gaze" transform={`translate(${lookShift}, 0)`}>
        <rect x="73" y={eyeY} width="11" height={eyeH} rx="5.5" fill={AMBER_HOT} />
        <rect x="116" y={eyeY} width="11" height={eyeH} rx="5.5" fill={AMBER_HOT} />
        <circle cx="76.5" cy={eyeY + 3.5} r="1.6" fill="#ffffff" opacity="0.85" />
        <circle cx="119.5" cy={eyeY + 3.5} r="1.6" fill="#ffffff" opacity="0.85" />
      </g>
      {pose === 'listen' ? (
        <circle cx="100" cy="91" r="2.6" fill={AMBER_BRIGHT} />
      ) : (
        <path
          d="M 94 90 Q 100 94 106 90"
          fill="none"
          stroke={AMBER}
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.85"
        />
      )}
    </g>
  )
}

export function Mascot({
  pose,
  mouth = 0,
  tilt = 0,
  facing = 1,
  size = 120,
  headOnly = false,
}: {
  pose: Pose
  mouth?: number
  tilt?: number
  facing?: 1 | -1
  size?: number
  headOnly?: boolean
}) {
  const showLaptop = pose === 'work' || pose === 'think'
  const showChair = pose === 'sit-chair'
  const showPortal = pose === 'teleport-out' || pose === 'teleport-in' || pose === 'enter'
  const isAngry = pose === 'rage' || pose === 'annoyed'
  const isDancing = pose === 'dance' || pose === 'listen' || pose === 'speak'

  const style: CSSProperties = {
    width: size,
    height: headOnly ? size * 0.76 : size * 1.15,
    ['--tilt' as string]: `${tilt}deg`,
    ['--facing' as string]: facing,
  }

  return (
    <svg
      viewBox={headOnly ? '24 2 152 114' : '0 0 200 230'}
      className={`mascot pose-${pose}${headOnly ? ' head-only' : ''}`}
      style={style}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="mk-bot-pearl" cx="38%" cy="30%" r="72%">
          <stop offset="0%" stopColor={PEARL_LIGHT} />
          <stop offset="68%" stopColor={PEARL_MID} />
          <stop offset="100%" stopColor={PEARL_SHADE} />
        </radialGradient>
        <linearGradient id="mk-bot-visor" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#121622" />
          <stop offset="45%" stopColor={VISOR_DARK} />
          <stop offset="100%" stopColor="#05060a" />
        </linearGradient>
        <radialGradient id="mk-bot-amber" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={AMBER_HOT} />
          <stop offset="55%" stopColor={AMBER_BRIGHT} />
          <stop offset="100%" stopColor={AMBER} />
        </radialGradient>
        <linearGradient id="mk-bot-laptop" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f5f2eb" />
          <stop offset="100%" stopColor="#d4cdc0" />
        </linearGradient>
        <linearGradient id="mk-bot-screen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1b2234" />
          <stop offset="100%" stopColor="#090c14" />
        </linearGradient>
      </defs>

      {!headOnly && (
        <>
          <ellipse className="mascot-shadow" cx="100" cy="203" rx="30" ry="4.5" fill="rgba(0,0,0,0.26)" />
          {showPortal && (
            <g className="mascot-portal">
              <ellipse cx="100" cy="206" rx="42" ry="9" fill="none" stroke={AMBER} strokeWidth="2.2" opacity="0.85" />
              <ellipse cx="100" cy="206" rx="28" ry="5.5" fill="none" stroke={AMBER_BRIGHT} strokeWidth="1.6" strokeDasharray="6 4" />
            </g>
          )}
        </>
      )}

      <g className="mascot-actor">
        {!headOnly && showChair && (
          <g className="mascot-chair">
            <rect x="60" y="132" width="80" height="58" rx="16" fill={JOINT_DARK} stroke={AMBER} strokeWidth="1.2" opacity="0.92" />
            <rect x="52" y="160" width="12" height="28" rx="6" fill={JOINT_DARK} stroke={AMBER} strokeWidth="1" />
            <rect x="136" y="160" width="12" height="28" rx="6" fill={JOINT_DARK} stroke={AMBER} strokeWidth="1" />
            <line x1="100" y1="190" x2="100" y2="206" stroke="#30374a" strokeWidth="5" />
            <ellipse cx="100" cy="208" rx="24" ry="4" fill="#232938" />
          </g>
        )}

        {!headOnly && (
          <g className="mascot-body">
            {/* Dark articulated neck & lower waist core */}
            <rect x="82" y="109" width="36" height="14" rx="7" fill={JOINT_DARK} />

            {/* Left & Right boots behind/under torso */}
            <g className="mascot-feet">
              <g className="mascot-foot-l" style={{ transformOrigin: '83px 186px' }}>
                <ellipse cx="81" cy="193" rx="14" ry="10.5" fill="url(#mk-bot-pearl)" stroke={PEARL_SHADE} strokeWidth="1" />
                <path d="M 69 197 Q 81 203 93 197" fill={JOINT_DARK} />
              </g>
              <g className="mascot-foot-r" style={{ transformOrigin: '117px 186px' }}>
                <ellipse cx="119" cy="193" rx="14" ry="10.5" fill="url(#mk-bot-pearl)" stroke={PEARL_SHADE} strokeWidth="1" />
                <path d="M 107 197 Q 119 203 131 197" fill={JOINT_DARK} />
              </g>
            </g>

            {/* Plump pearl-ceramic torso shell */}
            <path
              d="M 71 120 C 64 134, 65 170, 77 180 Q 100 188, 123 180 C 135 170, 136 134, 129 120 Q 100 115, 71 120 Z"
              fill="url(#mk-bot-pearl)"
              stroke={PEARL_SHADE}
              strokeWidth="1.2"
            />
            {/* Minimalist seam & eclipse chest core */}
            <path d="M 74 132 Q 100 137 126 132" fill="none" stroke="#dbd4c7" strokeWidth="1" />
            <circle cx="100" cy="152" r="8" fill={OBSIDIAN} stroke={isAngry ? '#ef4444' : AMBER_BRIGHT} strokeWidth="1.8" />
            <circle cx="100" cy="152" r="3.6" fill={isAngry ? '#ef4444' : AMBER} />

            {/* Plump articulated arms */}
            <g className="mascot-arm mascot-arm-l" style={{ transformOrigin: '67px 134px' }}>
              <circle cx="67" cy="134" r="6" fill={JOINT_DARK} />
              <path
                d="M 65 134 C 50 138, 46 156, 56 164 C 62 168, 70 162, 68 152 Z"
                fill="url(#mk-bot-pearl)"
                stroke={PEARL_SHADE}
                strokeWidth="1"
              />
            </g>
            <g className="mascot-arm mascot-arm-r" style={{ transformOrigin: '133px 134px' }}>
              <circle cx="133" cy="134" r="6" fill={JOINT_DARK} />
              <path
                d="M 135 134 C 150 138, 154 156, 144 164 C 138 168, 130 162, 132 152 Z"
                fill="url(#mk-bot-pearl)"
                stroke={PEARL_SHADE}
                strokeWidth="1"
              />
              {showChair && (
                <g transform="translate(138, 147)">
                  <rect x="0" y="3" width="14" height="14" rx="3" fill="#2a241f" stroke={AMBER_BRIGHT} strokeWidth="1.1" />
                  <path className="mascot-steam" d="M 5 1 Q 3 -4 6 -7 M 10 1 Q 12 -4 9 -7" fill="none" stroke={AMBER_BRIGHT} strokeWidth="1.5" strokeLinecap="round" />
                </g>
              )}
            </g>

            {/* Miniature glowing laptop overlay when in coding/focus/thinking pose */}
            {showLaptop && (
              <g className="mascot-laptop">
                {/* Base keyboard deck */}
                <polygon points="62,175 138,175 144,185 56,185" fill="url(#mk-bot-laptop)" stroke="#b8b0a2" strokeWidth="1" />
                <line x1="88" y1="180" x2="112" y2="180" stroke={AMBER} strokeWidth="1.4" opacity="0.7" />
                {/* Hinged screen lid angled slightly open */}
                <rect x="66" y="138" width="68" height="39" rx="5" fill="url(#mk-bot-laptop)" stroke="#bfb7a9" strokeWidth="1" />
                <rect x="70" y="142" width="60" height="31" rx="3" fill="url(#mk-bot-screen)" />
                {/* Glowing mini eclipse code lines on laptop screen */}
                <circle cx="80" cy="151" r="3" fill="none" stroke={AMBER_BRIGHT} strokeWidth="1.3" />
                <line x1="87" y1="150" x2="118" y2="150" stroke={AMBER_BRIGHT} strokeWidth="1.6" strokeLinecap="round" opacity="0.9" />
                <line x1="76" y1="158" x2="110" y2="158" stroke="#6ee7b7" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
                <line x1="76" y1="164" x2="101" y2="164" stroke={AMBER} strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
                <rect className="mascot-sparkle" x="106" y="162.5" width="7" height="3" rx="1" fill={AMBER_HOT} />
              </g>
            )}
          </g>
        )}

        {/* Chibi Sentinel Head + Glowing Headphones + K+ Orange Sparkle Antenna */}
        <g className="mascot-head" style={{ transformOrigin: '100px 78px' }}>
          {/* Titanium antenna stem + signature glowing KALKI orange + sparkle */}
          <path d="M 100 30 L 100 19" fill="none" stroke={JOINT_DARK} strokeWidth="3.4" strokeLinecap="round" />
          <g className={isDancing || pose === 'think' || pose === 'work' ? 'mascot-sparkle' : ''} transform="translate(100, 12)">
            <rect x="-2.2" y="-7.5" width="4.4" height="15" rx="1.6" fill={isAngry ? '#ef4444' : AMBER} />
            <rect x="-7.5" y="-2.2" width="15" height="4.4" rx="1.6" fill={isAngry ? '#ef4444' : AMBER} />
            <rect x="-2" y="-2" width="4" height="4" rx="1" fill={AMBER_HOT} opacity="0.92" />
          </g>

          {/* Matte headphone headband curving subtly over top helmet */}
          <path
            d="M 44 68 C 44 31, 156 31, 156 68"
            fill="none"
            stroke={JOINT_DARK}
            strokeWidth="5.5"
            strokeLinecap="round"
          />

          {/* Left & Right Glowing Amber Ear-Cup Headphones */}
          <g className="mascot-ear mascot-ear-l" style={{ transformOrigin: '45px 72px' }}>
            <rect x="34" y="57" width="16" height="30" rx="8" fill={JOINT_DARK} />
            <circle cx="41" cy="72" r="9" fill="none" stroke={isAngry ? '#ef4444' : AMBER_BRIGHT} strokeWidth="2.8" />
            <circle cx="41" cy="72" r="4.2" fill={isAngry ? '#ef4444' : AMBER} />
          </g>
          <g className="mascot-ear mascot-ear-r" style={{ transformOrigin: '155px 72px' }}>
            <rect x="150" y="57" width="16" height="30" rx="8" fill={JOINT_DARK} />
            <circle cx="159" cy="72" r="9" fill="none" stroke={isAngry ? '#ef4444' : AMBER_BRIGHT} strokeWidth="2.8" />
            <circle cx="159" cy="72" r="4.2" fill={isAngry ? '#ef4444' : AMBER} />
          </g>

          {/* Rounded Pearl-White Sentinel Helmet */}
          <ellipse cx="100" cy="72" rx="53" ry="43" fill="url(#mk-bot-pearl)" stroke={PEARL_SHADE} strokeWidth="1.4" />
          {/* Glossy ceramic forehead highlight */}
          <ellipse cx="86" cy="40" rx="22" ry="6.5" fill="#ffffff" opacity="0.68" />

          {/* Obsidian OLED Glass Visor Frame */}
          <path
            d="M 55 57 Q 100 49 145 57 C 150 72, 146 93, 136 100 Q 100 108, 64 100 C 54 93, 50 72, 55 57 Z"
            fill="url(#mk-bot-visor)"
            stroke="#32384b"
            strokeWidth="2"
          />
          {/* Subtle diagonal glass sheen across top-left of visor */}
          <path
            d="M 62 61 Q 84 55 112 58 L 96 67 Q 74 64 60 69 Z"
            fill="#ffffff"
            opacity="0.065"
          />

          {/* Live Dynamic Eyes & Mouth inside OLED Visor */}
          <VisorEyes pose={pose} mouth={mouth} />

          {/* Cheeky/Angry/Sleepy Overlays */}
          {pose === 'rage' && (
            <g className="mascot-anger-mark" stroke="#ef4444" strokeWidth="2.4" fill="none" strokeLinecap="round">
              <path d="M 140 34 L 146 40 L 142 46" />
              <path d="M 152 38 L 148 43 L 154 48" />
            </g>
          )}
          {pose === 'think' && (
            <g fill={AMBER_BRIGHT}>
              <circle className="mascot-dot mascot-dot-1" cx="152" cy="30" r="2.8" />
              <circle className="mascot-dot mascot-dot-2" cx="163" cy="20" r="3.6" />
              <circle className="mascot-dot mascot-dot-3" cx="176" cy="11" r="4.4" />
            </g>
          )}
          {pose === 'sleep' && (
            <g fill={AMBER_BRIGHT} fontFamily="monospace" fontWeight="700" fontSize="14">
              <text className="mascot-z mascot-z-1" x="148" y="34">z</text>
              <text className="mascot-z mascot-z-2" x="161" y="21">Z</text>
            </g>
          )}
          {(pose === 'happy' || pose === 'celebrate' || pose === 'clean') && (
            <g>
              <path className="mascot-sparkle" d="M 146 34 L 148 39 L 153 41 L 148 43 L 146 48 L 144 43 L 139 41 L 144 39 Z" fill={AMBER_BRIGHT} />
              <path className="mascot-sparkle" d="M 52 38 L 53.5 42 L 57 43.5 L 53.5 45 L 52 49 L 50.5 45 L 47 43.5 L 50.5 42 Z" fill={AMBER_BRIGHT} />
            </g>
          )}
        </g>
      </g>
    </svg>
  )
}
