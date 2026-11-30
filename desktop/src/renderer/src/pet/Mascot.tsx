/**
 * KALKI's mascot: a round little red-panda-ish creature with gold reading glasses, a
 * saffron scarf and a striped tail. Original artwork, drawn as SVG parts so each part can
 * move on its own. What it does is set by `pose` (see pet.css for every animation).
 */
import type { CSSProperties } from 'react'

export type Pose =
  | 'idle' | 'look-left' | 'look-right' | 'clean' | 'stretch' | 'sleep' | 'wake'
  | 'wave' | 'listen' | 'think' | 'speak' | 'walk' | 'drag' | 'drop' | 'annoyed' | 'happy' | 'sad' | 'enter'

const INK = '#1f1b17'
const FUR = '#f5efe4'
const FUR_SHADE = '#e4d9c6'
const SAFFRON = '#e2843a'
const SAFFRON_DEEP = '#b85f22'
const GOLD = '#c79a4a'

export function Mascot({ pose, mouth = 0, tilt = 0, facing = 1, size = 150 }: {
  pose: Pose
  /** 0..1, how open the mouth is while speaking (from the real audio level). */
  mouth?: number
  /** Degrees of lean while dragging. */
  tilt?: number
  facing?: 1 | -1
  size?: number
}) {
  const open = Math.min(1, Math.max(0, mouth))
  const style = { '--tilt': `${tilt}deg`, '--facing': facing, width: size, height: size * 1.1 } as CSSProperties
  const eyesClosed = pose === 'sleep' || pose === 'happy'
  return (
    <svg viewBox="0 0 200 220" className={`mascot pose-${pose}`} style={style} aria-hidden="true">
      <g className="m-root">
        <ellipse className="m-shadow" cx="100" cy="212" rx="52" ry="6" fill="rgba(0,0,0,0.28)" />
        <g className="m-flip">
          <g className="m-squash">
            {/* Tail, behind everything. */}
            <g className="m-tail">
              <path d="M138 176 C176 172 190 140 178 116 C172 104 160 104 156 114 C164 128 160 152 132 160 Z"
                fill={SAFFRON} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
              <path d="M168 120 C174 130 172 140 166 148" stroke={FUR} strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M150 154 C158 150 164 144 166 148" stroke={FUR} strokeWidth="6" fill="none" strokeLinecap="round" />
            </g>

            {/* Body and feet. */}
            <g className="m-body">
              <ellipse className="m-foot m-foot-l" cx="78" cy="200" rx="17" ry="10" fill={FUR_SHADE} stroke={INK} strokeWidth="4" />
              <ellipse className="m-foot m-foot-r" cx="122" cy="200" rx="17" ry="10" fill={FUR_SHADE} stroke={INK} strokeWidth="4" />
              <path d="M52 150 C52 116 72 104 100 104 C128 104 148 116 148 150 C148 186 128 200 100 200 C72 200 52 186 52 150 Z"
                fill={FUR} stroke={INK} strokeWidth="4" />
              <ellipse cx="100" cy="162" rx="28" ry="24" fill={FUR_SHADE} opacity="0.55" />
            </g>

            {/* Arms. The right one does the waving and the glasses cleaning. */}
            <g className="m-arm m-arm-l">
              <path d="M58 140 C46 150 44 166 54 170 C62 172 66 162 66 152" fill={FUR} stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <g className="m-arm m-arm-r">
              <path d="M142 140 C154 150 156 166 146 170 C138 172 134 162 134 152" fill={FUR} stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <g className="m-cloth">
                <path d="M138 160 l14 -6 l6 12 l-14 6 Z" fill="#7fb7d8" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
              </g>
            </g>

            {/* Scarf. */}
            <g className="m-scarf">
              <path d="M62 112 C80 124 120 124 138 112 L140 124 C120 136 80 136 60 124 Z" fill={SAFFRON} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
              <path className="m-scarf-tail" d="M120 128 L128 156 L116 158 L110 130 Z" fill={SAFFRON_DEEP} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
            </g>

            {/* Head. */}
            <g className="m-head">
              <g className="m-ear m-ear-l">
                <path d="M46 52 C40 24 58 14 76 30 Z" fill={FUR} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
                <path d="M52 44 C50 30 58 26 66 32 Z" fill={SAFFRON} />
              </g>
              <g className="m-ear m-ear-r">
                <path d="M154 52 C160 24 142 14 124 30 Z" fill={FUR} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
                <path d="M148 44 C150 30 142 26 134 32 Z" fill={SAFFRON} />
              </g>
              <path d="M36 74 C36 40 64 26 100 26 C136 26 164 40 164 74 C164 104 138 118 100 118 C62 118 36 104 36 74 Z"
                fill={FUR} stroke={INK} strokeWidth="4" />
              {/* Face markings. */}
              <path d="M52 66 C58 56 72 56 76 66 C70 76 58 78 52 66 Z" fill={SAFFRON} opacity="0.85" />
              <path d="M148 66 C142 56 128 56 124 66 C130 76 142 78 148 66 Z" fill={SAFFRON} opacity="0.85" />
              <ellipse cx="66" cy="92" rx="9" ry="5" fill="#f3a7a0" opacity="0.6" />
              <ellipse cx="134" cy="92" rx="9" ry="5" fill="#f3a7a0" opacity="0.6" />

              <g className="m-eyes">
                {eyesClosed ? (
                  <>
                    <path d="M58 72 Q66 78 74 72" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
                    <path d="M126 72 Q134 78 142 72" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
                  </>
                ) : (
                  <g className="m-eyes-open">
                    <ellipse cx="66" cy="70" rx="8" ry="10" fill={INK} />
                    <ellipse cx="134" cy="70" rx="8" ry="10" fill={INK} />
                    <g className="m-pupils">
                      <circle cx="69" cy="66" r="3" fill="#fff" />
                      <circle cx="137" cy="66" r="3" fill="#fff" />
                    </g>
                  </g>
                )}
              </g>

              {/* Nose and mouth. */}
              <ellipse cx="100" cy="84" rx="6" ry="4.5" fill={INK} />
              {pose === 'speak' && open > 0.05 ? (
                <ellipse cx="100" cy={96 + open * 3} rx={6 + open * 3} ry={2 + open * 7} fill="#7a2f26" stroke={INK} strokeWidth="3" />
              ) : pose === 'annoyed' || pose === 'sad' ? (
                <path d="M90 100 Q100 93 110 100" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" />
              ) : (
                <path d="M90 92 Q95 99 100 92 Q105 99 110 92" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              )}

              {/* Glasses: off in the hand while cleaning, on the nose otherwise. */}
              <g className="m-glasses">
                <circle cx="66" cy="70" r="17" fill="rgba(255,255,255,0.12)" stroke={GOLD} strokeWidth="3.5" />
                <circle cx="134" cy="70" r="17" fill="rgba(255,255,255,0.12)" stroke={GOLD} strokeWidth="3.5" />
                <path d="M83 68 Q100 60 117 68" stroke={GOLD} strokeWidth="3.5" fill="none" />
                <path className="m-glint" d="M56 62 L62 58" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
              </g>
            </g>
          </g>
        </g>

        {/* Sleep and thinking extras. */}
        <g className="m-zzz" fill="#e9e1d2" fontFamily="Segoe UI, system-ui" fontWeight="700">
          <text x="150" y="40" fontSize="16">z</text>
          <text x="162" y="24" fontSize="20">z</text>
          <text x="176" y="6" fontSize="24">Z</text>
        </g>
        <g className="m-dots" fill="#e9e1d2">
          <circle cx="150" cy="22" r="5" /><circle cx="166" cy="14" r="5" /><circle cx="182" cy="6" r="5" />
        </g>
      </g>
    </svg>
  )
}
