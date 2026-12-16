import { useId, type ReactNode } from 'react'

/** Deterministic scatter, so the stars sit in the same place every launch. */
export function scatter(seed: number, n: number): Array<[number, number, number]> {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  return Array.from({ length: n }, () => [rnd(), rnd(), rnd()] as [number, number, number])
}

export function Stars({ seed, n, maxY, pixel = false, color = '#fff' }: { seed: number; n: number; maxY: number; pixel?: boolean; color?: string }) {
  return (
    <g fill={color}>
      {scatter(seed, n).map(([x, y, r], i) => {
        const cx = x * 1600
        const cy = y * maxY
        const size = 1 + r * 2.4
        const cls = i % 3 === 0 ? 'kl-sc-twinkle' : undefined
        const style = cls ? { animationDelay: `${(r * 4).toFixed(2)}s` } : undefined
        return pixel
          ? <rect key={i} x={Math.round(cx / 4) * 4} y={Math.round(cy / 4) * 4} width={size > 2.4 ? 6 : 3} height={size > 2.4 ? 6 : 3} className={cls} style={style} opacity={0.55 + r * 0.45} />
          : <circle key={i} cx={cx} cy={cy} r={size * 0.75} className={cls} style={style} opacity={0.4 + r * 0.6} />
      })}
    </g>
  )
}

/** A stepped (pixel) mountain ridge from a list of heights. */
export function pixelRidge(heights: number[], base: number, step: number): string {
  const w = 1600 / (heights.length - 1)
  let d = `M0 ${base}`
  heights.forEach((h, i) => {
    const x = Math.round((i * w) / step) * step
    const y = Math.round((base - h) / step) * step
    d += ` L${x} ${y} L${Math.round(((i + 1) * w) / step) * step} ${y}`
  })
  return `${d} L1600 ${base} Z`
}

export function pixelPine(x: number, base: number, h: number, fill: string): ReactNode {
  const tiers = 5
  const parts: ReactNode[] = []
  for (let i = 0; i < tiers; i++) {
    const w = (h * 0.42 * (tiers - i)) / tiers
    const y = base - h + (i * h) / tiers
    parts.push(<rect key={i} x={x - w / 2} y={y} width={w} height={h / tiers + 2} />)
  }
  return <g key={`${x}-${h}`} fill={fill}>{parts}<rect x={x - 5} y={base - 4} width={10} height={14} /></g>
}

/** Grain tile: fractal noise drawn once and tiled (no live filter on the big backdrop). */
const GRAIN = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>')}`

/** The same finish on every scene: a light bloom from the top, a vignette and fine film grain. */
export function Finish() {
  const prefix = useId()
  return (
    <>
      <defs>
        <radialGradient id={prefix+"-sc-fin-vig"} cx="50%" cy="48%" r="75%">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.43" />
        </radialGradient>
        <linearGradient id={prefix+"-sc-fin-bloom"} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.07" />
          <stop offset="40%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <pattern id={prefix+"-sc-fin-grain"} width="180" height="180" patternUnits="userSpaceOnUse">
          <image href={GRAIN} width="180" height="180" />
        </pattern>
      </defs>
      <rect width="1600" height="900" fill={`url(#${prefix}-sc-fin-bloom)`} />
      <rect width="1600" height="900" fill={`url(#${prefix}-sc-fin-vig)`} />
      <rect width="1600" height="900" fill={`url(#${prefix}-sc-fin-grain)`} opacity="0.045" style={{ mixBlendMode: 'overlay' }} />
    </>
  )
}
