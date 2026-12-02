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
      <rect x="2" y="2" width="28" height="28" rx="7" fill="#09090b" stroke="#3f3f46" strokeWidth="1.5" />
      <path d="M8 6.5 L11.5 6.5" stroke="#e4e4e7" strokeWidth="1.6" strokeLinecap="square" />
      <path d="M6.5 8 L6.5 11.5" stroke="#e4e4e7" strokeWidth="1.6" strokeLinecap="square" />
      {/* Pixel-slanted white K */}
      <rect x="9" y="10" width="3.5" height="6" fill="#fafafa" />
      <rect x="9" y="18" width="3.5" height="5" fill="#fafafa" />
      <polygon points="9,18 19,10 23,10 23,13 13,21" fill="#fafafa" />
      <polygon points="14,16 17.5,16 24,23 19.5,23" fill="#fafafa" />
      {/* Orange 4-pixel sparkle + */}
      <rect x="22" y="6.5" width="2" height="6" fill="#f97316" />
      <rect x="20" y="8.5" width="6" height="2" fill="#f97316" />
    </svg>
  )
}
