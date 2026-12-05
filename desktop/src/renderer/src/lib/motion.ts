/**
 * Motion tokens for code that animates from JavaScript (springs, WAAPI, timers). The same values
 * as the CSS custom properties in styles.css; see docs/design/ANIMATION_SYSTEM_V2_1.md.
 */
export const DUR = { instant: 110, fast: 140, base: 200, slow: 320, scene: 600 } as const

export const EASE = {
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const

/** True when Windows asks for less motion. Check it before starting anything that loops. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** A duration that collapses to 0 under reduced motion. */
export function duration(kind: keyof typeof DUR): number {
  return prefersReducedMotion() ? 0 : DUR[kind]
}
