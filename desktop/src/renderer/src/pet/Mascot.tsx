/**
 * KALKI's Midnight-Obsidian & Warm-Amber Desktop Cat Companion:
 * - Sleek matte obsidian-slate cat silhouette with crisp cream muzzle, paws & inner ears
 * - Expressive glowing warm-amber feline eyes, subtle whiskers & amber collar bell
 * - Animated twitching ears, swishing tail, paw-wash grooming (`clean`), illuminated laptop (`work`/`think`),
 *   lounge chair (`sit-chair`), and cyan/amber portal (`teleport-in`/`teleport-out`)
 * - Zero wide blur filters so transparent desktop window bounds stay crystal-clear on light windows
 */
import type { CSSProperties } from 'react'
import './pet.css'

export type Pose =
  | 'watch-movie' | 'head-bob' | 'air-guitar' | 'check-watch' | 'yawn' | 'groom' | 'paw-tap' | 'ear-twitch' | 'tail-chase' | 'surprised' | 'laugh' | 'shrug'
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
  const isSleep = pose === 'sleep'
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" className="select-none" aria-hidden="true">
      <defs>
        <radialGradient id="holoCatGlow" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor={alertColor} stopOpacity="0.28" />
          <stop offset="72%" stopColor={alertColor} stopOpacity="0.06" />
          <stop offset="100%" stopColor={alertColor} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="holoCatBody" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1d2432" />
          <stop offset="100%" stopColor="#0b0f17" />
        </linearGradient>
      </defs>
      <circle cx="80" cy="82" r="64" fill="url(#holoCatGlow)" />
      <ellipse cx="80" cy="142" rx="34" ry="6" fill="rgba(0,0,0,0.42)" />
      <g transform={`translate(80 82) scale(${facing} 1) rotate(${Math.round(tilt * 0.45)}) translate(-80 -82)`}>
        {/* Curled holo tail */}
        <path
          d="M 106 122 C 132 120 138 92 126 78"
          fill="none"
          stroke={alertColor}
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.82"
        />
        {/* Floating compact cat body */}
        <path
          d="M 54 96 C 52 124 62 135 80 135 C 98 135 108 124 106 96 Z"
          fill="url(#holoCatBody)"
          stroke={alertColor}
          strokeWidth="2.2"
        />
        {/* EQ chest core */}
        <g transform="translate(64 108)">
          {[0, 1, 2, 3, 4].map((idx) => {
            const barH = 4 + Math.round((active * 12 + (pose === 'think' ? 6 : 2)) * (idx === 2 ? 1 : idx === 1 || idx === 3 ? 0.72 : 0.48))
            return (
              <rect
                key={idx}
                x={idx * 7}
                y={16 - barH}
                width="4"
                height={barH}
                rx="2"
                fill={alertColor}
                opacity={0.45 + active * 0.55}
              />
            )
          })}
        </g>
        {/* Pointed holo cat ears */}
        <polygon points="44,58 39,20 69,41" fill="url(#holoCatBody)" stroke={alertColor} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="116,58 121,20 91,41" fill="url(#holoCatBody)" stroke={alertColor} strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="48,51 45,29 63,42" fill={alertColor} opacity="0.28" />
        <polygon points="112,51 115,29 97,42" fill={alertColor} opacity="0.28" />
        {/* Head dome */}
        <ellipse cx="80" cy="64" rx="39" ry="30" fill="url(#holoCatBody)" stroke={alertColor} strokeWidth="2.4" />
        {/* Holo whiskers */}
        <g stroke={alertColor} strokeWidth="1.5" strokeLinecap="round" opacity="0.72">
          <line x1="28" y1="62" x2="46" y2="65" />
          <line x1="26" y1="71" x2="46" y2="71" />
          <line x1="114" y1="65" x2="132" y2="62" />
          <line x1="114" y1="71" x2="134" y2="71" />
        </g>
        {/* Feline eyes */}
        {isSleep ? (
          <g stroke={alertColor} strokeWidth="2.4" strokeLinecap="round" fill="none">
            <path d="M 57 62 Q 64 67 71 62" />
            <path d="M 89 62 Q 96 67 103 62" />
          </g>
        ) : (
          <g>
            <ellipse cx="64" cy="61" rx="6.2" ry={pose === 'annoyed' ? 3.5 : 7} fill={alertColor} />
            <ellipse cx="96" cy="61" rx="6.2" ry={pose === 'annoyed' ? 3.5 : 7} fill={alertColor} />
            <ellipse cx="64" cy="61" rx="2.1" ry={pose === 'rage' ? 5.8 : 4.2} fill="#090d16" />
            <ellipse cx="96" cy="61" rx="2.1" ry={pose === 'rage' ? 5.8 : 4.2} fill="#090d16" />
            <circle cx="62" cy="58" r="1.7" fill="#ffffff" opacity="0.9" />
            <circle cx="94" cy="58" r="1.7" fill="#ffffff" opacity="0.9" />
          </g>
        )}
        {/* Nose + mouth */}
        <polygon points="77,71 83,71 80,75" fill={alertColor} />
        <path
          d={
            active > 0.15
              ? `M 73 78 Q 80 ${82 + Math.round(active * 7)} 87 78`
              : pose === 'rage'
                ? 'M 73 81 Q 80 76 87 81'
                : 'M 73 77 Q 76.5 80 80 77 Q 83.5 80 87 77'
          }
          fill="none"
          stroke={alertColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}

const OBSIDIAN_TOP = '#262b38'
const OBSIDIAN_MID = '#161a23'
const OBSIDIAN_DARK = '#0d1017'
const OBSIDIAN_EDGE = '#07090d'
const CREAM = '#f3eee4'
const CREAM_SHADE = '#ddd4c4'
const AMBER_HOT = '#fde047'
const AMBER_BRIGHT = '#fbbf24'
const AMBER = '#f59e0b'
const EMBER = '#f97316'
const ROSE_NOSE = '#fb7185'
const CYAN = '#38bdf8'

function CatFace({
  pose,
  mouth,
  gazeX,
  gazeY,
}: {
  pose: Pose
  mouth: number
  gazeX: number
  gazeY: number
}) {
  const isSleep = pose === 'sleep'
  const isHappy = pose === 'happy' || pose === 'celebrate' || pose === 'wave' || pose === 'dance'
  const isRage = pose === 'rage'
  const isAnnoyed = pose === 'annoyed'
  const isSmirk = pose === 'smirk'
  const isSad = pose === 'sad'
  const isThink = pose === 'think'
  const isInspect = pose === 'inspect'
  const isPeak = pose === 'peek'

  if (isSleep) {
    return (
      <g>
        <path d="M 70 74 Q 78 80 86 74" fill="none" stroke={AMBER} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 114 74 Q 122 80 130 74" fill="none" stroke={AMBER} strokeWidth="2.8" strokeLinecap="round" />
        <text x="142" y="42" fontSize="13" fontWeight="700" fill={AMBER_BRIGHT} fontFamily="monospace" opacity="0.9">
          z
        </text>
        <text x="152" y="29" fontSize="10" fontWeight="700" fill={AMBER} fontFamily="monospace" opacity="0.7">
          z
        </text>
      </g>
    )
  }

  if (isHappy) {
    return (
      <g>
        <path d="M 70 76 Q 78 65 86 76" fill="none" stroke={AMBER_HOT} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M 114 76 Q 122 65 130 76" fill="none" stroke={AMBER_HOT} strokeWidth="3.2" strokeLinecap="round" />
        <ellipse cx="65" cy="83" rx="6" ry="3.2" fill={ROSE_NOSE} opacity="0.45" />
        <ellipse cx="135" cy="83" rx="6" ry="3.2" fill={ROSE_NOSE} opacity="0.45" />
        {mouth > 0.14 ? (
          <path d={`M 92 91 Q 100 ${96 + Math.round(mouth * 8)} 108 91 Z`} fill="#be123c" stroke={AMBER_BRIGHT} strokeWidth="1.3" />
        ) : (
          <path d="M 91 89 Q 95.5 93 100 88 Q 104.5 93 109 89" fill="none" stroke={CREAM_SHADE} strokeWidth="2.1" strokeLinecap="round" />
        )}
      </g>
    )
  }

  if (isRage) {
    return (
      <g className="mascot-gaze" style={{ transform: `translate(${gazeX}px, ${gazeY}px)` }}>
        {/* Furious crimson-amber eyes */}
        <ellipse cx="77" cy="74" rx="10.5" ry="9" fill="#ef4444" />
        <ellipse cx="123" cy="74" rx="10.5" ry="9" fill="#ef4444" />
        <ellipse cx="77" cy="74" rx="2.6" ry="7.8" fill="#180507" />
        <ellipse cx="123" cy="74" rx="2.6" ry="7.8" fill="#180507" />
        <circle cx="74" cy="70" r="2.1" fill="#ffffff" />
        <circle cx="120" cy="70" r="2.1" fill="#ffffff" />
        {/* Sharp furrowed brows */}
        <path d="M 65 62 L 90 69" stroke={OBSIDIAN_EDGE} strokeWidth="4.2" strokeLinecap="round" />
        <path d="M 135 62 L 110 69" stroke={OBSIDIAN_EDGE} strokeWidth="4.2" strokeLinecap="round" />
        {/* Hissing open fangs */}
        <path
          d={`M 89 ${94 - Math.round(mouth * 2)} Q 100 ${86 - Math.round(mouth * 2)} 111 ${94 - Math.round(mouth * 2)} L 107 ${101 + Math.round(mouth * 4)} L 93 ${101 + Math.round(mouth * 4)} Z`}
          fill="#7f1d1d"
          stroke="#fca5a5"
          strokeWidth="1.2"
        />
        <polygon points="92,94 95,94 93.5,99" fill="#ffffff" />
        <polygon points="105,94 108,94 106.5,99" fill="#ffffff" />
      </g>
    )
  }

  if (isAnnoyed || isSmirk) {
    return (
      <g className="mascot-gaze" style={{ transform: `translate(${gazeX}px, ${gazeY}px)` }}>
        <g className="mascot-blink">
          <ellipse cx="77" cy="75" rx="9.5" ry={isAnnoyed ? 7.2 : 8.5} fill={AMBER_BRIGHT} />
          <ellipse cx="123" cy="75" rx="9.5" ry={isSmirk ? 7 : 7.2} fill={AMBER_BRIGHT} />
          <ellipse cx="77" cy="75" rx="3.4" ry="6.2" fill="#090d14" />
          <ellipse cx="123" cy="75" rx="3.4" ry="6.2" fill="#090d14" />
          <circle cx="74.5" cy="71.5" r="2" fill="#ffffff" opacity="0.9" />
          <circle cx="120.5" cy="71.5" r="2" fill="#ffffff" opacity="0.9" />
        </g>
        {/* Half-lid attitude */}
        <path d="M 67 68 L 87 72 L 87 64 L 67 64 Z" fill={OBSIDIAN_MID} />
        <path
          d={isSmirk ? 'M 112 72 L 134 69 L 134 64 L 112 64 Z' : 'M 113 72 L 133 68 L 133 64 L 113 64 Z'}
          fill={OBSIDIAN_MID}
        />
        <path
          d={isSmirk ? 'M 92 92 Q 103 95 110 89' : 'M 92 93 L 108 91'}
          fill="none"
          stroke={OBSIDIAN_DARK}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    )
  }

  if (isSad) {
    return (
      <g className="mascot-gaze" style={{ transform: `translate(${gazeX}px, ${gazeY + 1}px)` }}>
        <g className="mascot-blink">
          <ellipse cx="77" cy="76" rx="10" ry="9.5" fill={AMBER_BRIGHT} />
          <ellipse cx="123" cy="76" rx="10" ry="9.5" fill={AMBER_BRIGHT} />
          <ellipse cx="77" cy="77" rx="5.2" ry="6.2" fill="#090d14" />
          <ellipse cx="123" cy="77" rx="5.2" ry="6.2" fill="#090d14" />
          <circle cx="74" cy="72" r="2.6" fill="#ffffff" />
          <circle cx="120" cy="72" r="2.6" fill="#ffffff" />
        </g>
        <path d="M 67 66 Q 76 61 86 64" fill="none" stroke={OBSIDIAN_EDGE} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M 133 66 Q 124 61 114 64" fill="none" stroke={OBSIDIAN_EDGE} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M 93 95 Q 100 90 107 95" fill="none" stroke={OBSIDIAN_DARK} strokeWidth="2.1" strokeLinecap="round" />
      </g>
    )
  }

  const eyeColor = isThink ? '#38bdf8' : pose === 'listen' ? '#4ade80' : AMBER_BRIGHT
  const eyeScaleY = isPeak ? 1.12 : isInspect ? 0.92 : 1
  const pupilW = pose === 'listen' || isPeak ? 5.6 : 3.8

  return (
    <g className="mascot-gaze" style={{ transform: `translate(${gazeX}px, ${gazeY}px)` }}>
      <g className="mascot-blink">
        {/* Bright feline eye whites/amber irises */}
        <ellipse cx="77" cy="74" rx="10" ry={10.2 * eyeScaleY} fill={eyeColor} />
        <ellipse cx="123" cy="74" rx="10" ry={10.2 * eyeScaleY} fill={eyeColor} />
        {/* Deep pupil */}
        <ellipse cx="77" cy="74" rx={pupilW} ry={6.8 * eyeScaleY} fill="#080b12" />
        <ellipse cx="123" cy="74" rx={pupilW} ry={6.8 * eyeScaleY} fill="#080b12" />
        {/* Crisp catchlights */}
        <circle cx="74" cy="69.5" r="2.4" fill="#ffffff" opacity="0.95" />
        <circle cx="120" cy="69.5" r="2.4" fill="#ffffff" opacity="0.95" />
        <circle cx="80.5" cy="77.5" r="1.2" fill="#ffffff" opacity="0.7" />
        <circle cx="126.5" cy="77.5" r="1.2" fill="#ffffff" opacity="0.7" />
      </g>
      {isThink && <path d="M 67 64 L 87 67" stroke={OBSIDIAN_EDGE} strokeWidth="2.4" strokeLinecap="round" />}
      {/* Classic cat ":3" mouth or open speaking mouth */}
      {mouth > 0.12 ? (
        <ellipse
          cx="100"
          cy="94"
          rx={4.5 + mouth * 3.5}
          ry={2.8 + mouth * 5}
          fill="#9f1239"
          stroke={OBSIDIAN_DARK}
          strokeWidth="1.4"
        />
      ) : (
        <path
          d="M 91 90 Q 95.5 94 100 89.5 Q 104.5 94 109 90"
          fill="none"
          stroke={OBSIDIAN_DARK}
          strokeWidth="2.1"
          strokeLinecap="round"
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

  const gazeX =
    pose === 'look-left' || pose === 'inspect' ? -4 : pose === 'look-right' || pose === 'point' ? 4 : 0
  const gazeY = pose === 'think' ? -3 : pose === 'sad' ? 2 : 0

  const rootStyle: CSSProperties = {
    width: size,
    height: size,
    transform: `scaleX(${facing}) rotate(${Math.round(tilt)}deg)`,
    transformOrigin: '50% 60%',
  }

  return (
    <svg
      viewBox={headOnly ? '24 10 152 108' : '0 0 200 230'}
      className={`mascot mascot-root riff-cat mk-cat-coat select-none overflow-visible pose-${pose}`}
      data-pose={pose}
      style={rootStyle}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="catCoat" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor={OBSIDIAN_TOP} />
          <stop offset="52%" stopColor={OBSIDIAN_MID} />
          <stop offset="100%" stopColor={OBSIDIAN_DARK} />
        </linearGradient>
        <linearGradient id="catBelly" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#faf7f2" />
          <stop offset="100%" stopColor={CREAM_SHADE} />
        </linearGradient>
        <linearGradient id="catEarInner" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={EMBER} stopOpacity="0.82" />
          <stop offset="100%" stopColor="#9a3412" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="catCollar" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={isAngry ? '#dc2626' : EMBER} />
          <stop offset="50%" stopColor={isAngry ? '#ef4444' : AMBER_BRIGHT} />
          <stop offset="100%" stopColor={isAngry ? '#dc2626' : EMBER} />
        </linearGradient>
      </defs>

      <g className="mascot-actor">
      {!headOnly && (
        <>
          {/* Teleport portal backdrop */}
          {showPortal && (
            <g className="mascot-portal">
              <ellipse cx="100" cy="196" rx="54" ry="12" fill="rgba(56, 189, 248, 0.16)" stroke={CYAN} strokeWidth="2" />
              <ellipse cx="100" cy="196" rx="34" ry="6.5" fill="rgba(249, 115, 22, 0.22)" stroke={EMBER} strokeWidth="1.4" />
            </g>
          )}

          {/* Ground shadow */}
          <ellipse
            cx="100"
            cy={pose === 'sleep' ? 202 : 206}
            rx={pose === 'sleep' ? 54 : 38}
            ry="7"
            fill="rgba(0, 0, 0, 0.34)"
          />

          {/* Cozy lounge armchair for `sit-chair` */}
          {showChair && (
            <g className="mascot-chair">
              <rect x="44" y="106" width="112" height="72" rx="18" fill="#1e2432" stroke="#334155" strokeWidth="2.2" />
              <rect x="34" y="138" width="20" height="46" rx="9" fill="#273043" stroke="#3b475e" strokeWidth="1.8" />
              <rect x="146" y="138" width="20" height="46" rx="9" fill="#273043" stroke="#3b475e" strokeWidth="1.8" />
              <rect x="46" y="166" width="108" height="22" rx="10" fill="#2b3548" />
            </g>
          )}

          {/* Expressive cat tail (swishes smoothly in pet.css `.mascot-tail`) */}
          <path
            className="mascot-tail"
            d={
              isAngry
                ? 'M 129 170 C 164 152 174 114 154 96'
                : pose === 'sleep'
                  ? 'M 128 184 C 156 190 166 174 148 164'
                  : 'M 129 172 C 162 170 170 132 150 116'
            }
            fill="none"
            stroke={OBSIDIAN_EDGE}
            strokeWidth="13"
            strokeLinecap="round"
          />
          <path
            className="mascot-tail"
            d={
              isAngry
                ? 'M 129 170 C 164 152 174 114 154 96'
                : pose === 'sleep'
                  ? 'M 128 184 C 156 190 166 174 148 164'
                  : 'M 129 172 C 162 170 170 132 150 116'
            }
            fill="none"
            stroke="url(#catCoat)"
            strokeWidth="9.5"
            strokeLinecap="round"
          />
          {/* Cream tail tip */}
          <circle
            className="mascot-tail"
            cx={isAngry ? 154 : pose === 'sleep' ? 148 : 150}
            cy={isAngry ? 96 : pose === 'sleep' ? 164 : 116}
            r="4.5"
            fill={CREAM}
          />

          {/* Compact cat torso */}
          <path
            d="M 67 116 C 58 142 60 184 74 190 C 86 195 114 195 126 190 C 140 184 142 142 133 116 Z"
            fill="url(#catCoat)"
            stroke={OBSIDIAN_EDGE}
            strokeWidth="2.6"
          />
          {/* Riff's oversized teal hoodie, stitched pocket and drawstrings. */}
          <path d="M67 116 Q100 106 133 116 L139 178 Q100 199 61 178Z" fill="#244b50" stroke="#10272d" strokeWidth="3" />
          <path d="M70 117 Q100 140 130 117 L122 108 Q100 124 78 108Z" fill="#35666b" stroke="#10272d" strokeWidth="2" />
          <path d="M84 151 L116 151 L122 172 Q100 181 78 172Z" fill="#1b3b40" stroke="#487578" strokeWidth="1.5" />
          <path d="M88 124 L86 143 M112 124 L114 140" stroke="#f3e4c8" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M91 157 L99 157 L95 166 L105 166" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinejoin="round" />
          <rect x="123" y="175" width="7" height="9" rx="1" fill="#f97316" />

          {/* Audio visualizer dots on belly when listening/speaking/dancing */}
          {isDancing && (
            <g transform="translate(86 150)">
              {[0, 1, 2].map((i) => {
                const bh = 3 + Math.round((mouth * 7 + (i === 1 ? 3 : 1)) * 0.9)
                return (
                  <rect
                    key={i}
                    x={i * 11}
                    y={8 - bh}
                    width="5"
                    height={bh}
                    rx="2.5"
                    fill={pose === 'listen' ? '#22c55e' : EMBER}
                  />
                )
              })}
            </g>
          )}

          {/* Hind paws */}
          <g className="mascot-foot-l">
            <ellipse cx="81" cy="193" rx="12" ry="7.5" fill="url(#catBelly)" stroke={OBSIDIAN_EDGE} strokeWidth="2.2" />
            <line x1="77" y1="191" x2="77" y2="196" stroke={OBSIDIAN_EDGE} strokeWidth="1.2" opacity="0.45" />
            <line x1="83" y1="191" x2="83" y2="196" stroke={OBSIDIAN_EDGE} strokeWidth="1.2" opacity="0.45" />
          </g>
          <g className="mascot-foot-r">
            <ellipse cx="119" cy="193" rx="12" ry="7.5" fill="url(#catBelly)" stroke={OBSIDIAN_EDGE} strokeWidth="2.2" />
            <line x1="115" y1="191" x2="115" y2="196" stroke={OBSIDIAN_EDGE} strokeWidth="1.2" opacity="0.45" />
            <line x1="121" y1="191" x2="121" y2="196" stroke={OBSIDIAN_EDGE} strokeWidth="1.2" opacity="0.45" />
          </g>

          {/* Forepaws */}
          <g className="mascot-arm-l">
            <path
              d={
                pose === 'wave' || pose === 'celebrate'
                  ? 'M 69 128 C 48 118 42 94 50 86'
                  : pose === 'clean'
                    ? 'M 71 130 C 58 112 64 90 76 86'
                    : 'M 70 128 C 56 144 58 166 71 169'
              }
              fill="none"
              stroke={OBSIDIAN_EDGE}
              strokeWidth="14"
              strokeLinecap="round"
            />
            <path
              d={
                pose === 'wave' || pose === 'celebrate'
                  ? 'M 69 128 C 48 118 42 94 50 86'
                  : pose === 'clean'
                    ? 'M 71 130 C 58 112 64 90 76 86'
                    : 'M 70 128 C 56 144 58 166 71 169'
              }
              fill="none"
              stroke="url(#catCoat)"
              strokeWidth="10.5"
              strokeLinecap="round"
            />
            <circle
              cx={pose === 'wave' || pose === 'celebrate' ? 50 : pose === 'clean' ? 76 : 71}
              cy={pose === 'wave' || pose === 'celebrate' ? 86 : pose === 'clean' ? 86 : 169}
              r="6.2"
              fill={CREAM}
              stroke={OBSIDIAN_EDGE}
              strokeWidth="1.6"
            />
          </g>

          <g className="mascot-arm-r">
            <path
              d={
                pose === 'point'
                  ? 'M 131 128 C 154 124 166 116 172 114'
                  : pose === 'celebrate'
                    ? 'M 131 128 C 152 118 158 94 150 86'
                    : 'M 130 128 C 144 144 142 166 129 169'
              }
              fill="none"
              stroke={OBSIDIAN_EDGE}
              strokeWidth="14"
              strokeLinecap="round"
            />
            <path
              d={
                pose === 'point'
                  ? 'M 131 128 C 154 124 166 116 172 114'
                  : pose === 'celebrate'
                    ? 'M 131 128 C 152 118 158 94 150 86'
                    : 'M 130 128 C 144 144 142 166 129 169'
              }
              fill="none"
              stroke="url(#catCoat)"
              strokeWidth="10.5"
              strokeLinecap="round"
            />
            <circle
              cx={pose === 'point' ? 172 : pose === 'celebrate' ? 150 : 129}
              cy={pose === 'point' ? 114 : pose === 'celebrate' ? 86 : 169}
              r="6.2"
              fill={CREAM}
              stroke={OBSIDIAN_EDGE}
              strokeWidth="1.6"
            />
          </g>

          {pose !== 'point' && pose !== 'celebrate' && (
            <g className="riff-watch">
              <rect x="128" y="151" width="15" height="10" rx="3" fill="#edb85b" />
              <rect x="130" y="150" width="11" height="12" rx="3" fill="#0f2229" stroke="#f5cf83" strokeWidth="1.5" />
              <path d="M135 153 V157 H138" fill="none" stroke="#76e4d2" strokeWidth="1.5" />
            </g>
          )}
          {/* Miniature laptop when working or thinking */}
          {showLaptop && (
            <g className="mascot-laptop">
              <path
                d="M 60 162 L 140 162 L 148 182 L 52 182 Z"
                fill="#1e293b"
                stroke="#475569"
                strokeWidth="1.6"
              />
              <rect x="66" y="136" width="68" height="32" rx="4" fill="#0f172a" stroke={CYAN} strokeWidth="1.5" />
              <circle cx="100" cy="152" r="3" fill={AMBER_BRIGHT} />
            </g>
          )}
        </>
      )}

      {/* Cat Head + Twitching Ears + Expressive Face */}
      <g className="mascot-head">
        {/* Left & Right pointed cat ears */}
        <g className="mascot-ear-l">
          <path
            d="M 50 64 L 40 21 Q 40 16 45 19 L 81 42 Z"
            fill="url(#catCoat)"
            stroke={OBSIDIAN_EDGE}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M 53 56 L 47 28 L 74 44 Z" fill="url(#catEarInner)" />
        </g>
        <g className="mascot-ear-r">
          <path
            d="M 150 64 L 160 21 Q 160 16 155 19 L 119 42 Z"
            fill="url(#catCoat)"
            stroke={OBSIDIAN_EDGE}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M 147 56 L 153 28 L 126 44 Z" fill="url(#catEarInner)" />
        </g>

        {/* Rounded feline skull */}
        <ellipse
          cx="100"
          cy="74"
          rx="52"
          ry="40"
          fill="url(#catCoat)"
          stroke={isAngry ? '#ef4444' : OBSIDIAN_EDGE}
          strokeWidth="2.8"
        />

        {/* Subtle obsidian forehead blaze + amber third-eye glint */}
        <path d="M 96 42 L 100 50 L 104 42" fill="none" stroke={EMBER} strokeWidth="2" strokeLinecap="round" opacity="0.65" />

        {/* Cream muzzle pad */}
        <ellipse cx="100" cy="89" rx="26" ry="16.5" fill="url(#catBelly)" />

        {/* Expressive cat eyes & mouth */}
        <CatFace pose={pose} mouth={mouth} gazeX={gazeX} gazeY={gazeY} />

        {/* Amber aviator goggles leave the eyes readable through tinted lenses. */}
        <g className="riff-goggles" fill="#5fc9c0" fillOpacity="0.12" stroke="#deb777" strokeWidth="3">
          <path d="M59 60 Q76 54 91 61 L89 77 Q76 87 62 77Z" />
          <path d="M109 61 Q124 54 141 60 L138 77 Q124 87 111 77Z" />
          <path d="M91 65 Q100 59 109 65 M48 63 L59 65 M141 65 L152 63" fill="none" />
          <path d="M65 63 L74 61 M115 63 L124 61" stroke="#fff5d9" strokeWidth="2" opacity="0.65" />
        </g>
        {pose === 'dance' && <g fill="#17383e" stroke="#edb85b" strokeWidth="3">
          <path d="M47 68 Q40 24 100 26 Q160 24 153 68" fill="none" strokeWidth="6" />
          <rect x="42" y="61" width="14" height="24" rx="6" />
          <rect x="144" y="61" width="14" height="24" rx="6" />
        </g>}
        {/* Triangular pink/amber cat nose */}
        <polygon points="95.5,83 104.5,83 100,88" fill={pose === 'rage' ? '#ef4444' : ROSE_NOSE} />

        {/* Crisp whiskers on left & right cheeks */}
        <g stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" opacity="0.72">
          <line x1="34" y1="77" x2="57" y2="81" />
          <line x1="31" y1="86" x2="57" y2="86" />
          <line x1="35" y1="95" x2="58" y2="91" />
          <line x1="143" y1="81" x2="166" y2="77" />
          <line x1="143" y1="86" x2="169" y2="86" />
          <line x1="142" y1="91" x2="165" y2="95" />
        </g>

        {/* Anime anger vein mark when `rage` / `annoyed` */}
        {isAngry && (
          <g className="mascot-anger-mark" stroke="#ef4444" strokeWidth="2.4" fill="none" strokeLinecap="round">
            <path d="M 140 34 Q 134 40 128 34" />
            <path d="M 140 46 Q 134 40 128 46" />
          </g>
        )}
      </g>
      </g>
    </svg>
  )
}
