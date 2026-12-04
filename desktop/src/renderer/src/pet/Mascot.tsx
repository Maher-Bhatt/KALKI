/**
 * The companion pose list shared by every renderer (Bolt, the orb, the holographic companion),
 * plus the holographic companion itself. Bolt lives in Bolt.tsx.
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
        {/* Holo side antennae */}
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
