export type HitRect = { x: number; y: number; width: number; height: number }

/** Electron cursor/bounds are DIP; renderer rectangles are CSS pixels. */
export function overlayContains(rects: HitRect[], x: number, y: number, zoom = 1): boolean {
  if (!Number.isFinite(zoom) || zoom <= 0) return false
  return rects.some((r) => r.width > 0 && r.height > 0
    && x >= r.x * zoom && x < (r.x + r.width) * zoom
    && y >= r.y * zoom && y < (r.y + r.height) * zoom)
}
