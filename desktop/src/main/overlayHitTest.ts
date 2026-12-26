export type HitRect = { x: number; y: number; width: number; height: number }

/** Outward rounding keeps the last touchable pixel at fractional zoom. */
export function overlayShape(rects: HitRect[], zoom: number): HitRect[] {
  if (!Number.isFinite(zoom) || zoom <= 0) return []
  return rects.filter(r => r.width > 0 && r.height > 0).map(r => {
    const x = Math.floor(r.x * zoom)
    const y = Math.floor(r.y * zoom)
    return { x, y, width: Math.ceil((r.x + r.width) * zoom) - x, height: Math.ceil((r.y + r.height) * zoom) - y }
  })
}

/** Electron cursor/bounds are DIP; renderer rectangles are CSS pixels. */
export function overlayContains(rects: HitRect[], x: number, y: number, zoom = 1): boolean {
  if (!Number.isFinite(zoom) || zoom <= 0) return false
  return rects.some((r) => r.width > 0 && r.height > 0
    && x >= r.x * zoom && x < (r.x + r.width) * zoom
    && y >= r.y * zoom && y < (r.y + r.height) * zoom)
}
