/** Official KALKI pixel-squircle K + orange sparkle brand mark. */
export function BrandMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`shrink-0 ${className}`.trim()}
      aria-hidden="true"
    >
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#120e0b" stroke="#3a312a" strokeWidth="1.2" />
      <path d="M 4.5 10 V 7 H 6.5 V 5 H 10" fill="none" stroke="#d5d7de" strokeWidth="1.2" strokeLinecap="square" />
      {/* Pixel-slanted white K */}
      <path d="M 9 11 H 13 V 17 L 9 19 Z M 9 20.5 L 13 18.5 V 23 H 9 Z" fill="#f7f7f9" />
      <path d="M 18 11 H 22 L 14.8 18 H 11.2 Z M 14.5 17.5 L 18 17.5 L 22.5 23 H 18.5 L 13.5 18.5 Z" fill="#f7f7f9" />
      {/* Orange 4-pixel hollow sparkle + */}
      <g style={{ fill: 'var(--color-accent, #f0a24f)' }}>
        <rect x="23" y="6" width="2" height="2" />
        <rect x="21" y="8" width="2" height="2" />
        <rect x="25" y="8" width="2" height="2" />
        <rect x="23" y="10" width="2" height="2" />
      </g>
    </svg>
  )
}
