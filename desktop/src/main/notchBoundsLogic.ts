/**
 * Pure tight-bounds & display clamping math for the Windows Notch BrowserWindow.
 * Kept free of Electron imports so node:test verifies exact geometry across DPIs and monitor layouts.
 */

export interface DisplayRect {
  bounds: { x: number; y: number; width: number; height: number }
  workArea: { x: number; y: number; width: number; height: number }
  scaleFactor?: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Generous enough for compact resting/open shadows & 1.01x spring overshoot without clipping. */
export const NOTCH_SHADOW_PAD = {
  side: 14,
  bottom: 18,
} as const

export function clamp(val: number, min: number, max: number): number {
  if (max < min) return min
  return Math.max(min, Math.min(max, val))
}

export function computeNotchWindowBounds(
  contentWidth: number,
  contentHeight: number,
  positionMode: 'notch' | 'desktop',
  display: DisplayRect,
  pad = NOTCH_SHADOW_PAD,
): Rect {
  const safeW = Math.max(48, Math.round(contentWidth))
  const safeH = Math.max(12, Math.round(contentHeight))
  const winW = safeW + pad.side * 2
  const winH = safeH + pad.bottom
  if (positionMode === 'desktop') {
    const area = display.workArea
    const width = Math.min(winW, area.width)
    const height = Math.min(winH, area.height)
    const x = clamp(Math.round(area.x + area.width - width - (24 - pad.side)), area.x, area.x + area.width - width)
    const y = clamp(Math.round(area.y + 12), area.y, area.y + area.height - height)
    return { x, y, width, height }
  }
  const { bounds } = display
  const width = Math.min(winW, bounds.width)
  const height = Math.min(winH, bounds.height)
  const x = clamp(Math.round(bounds.x + (bounds.width - width) / 2), bounds.x, bounds.x + bounds.width - width)
  const y = bounds.y
  return { x, y, width, height }
}

/** Zero-hook top-edge hover detection using GetCursorPos for hover-only Notch mode. */
export function isCursorInNotchHoverZone(
  cursor: { x: number; y: number },
  positionMode: 'notch' | 'desktop',
  display: DisplayRect,
  zoneWidth = 136,
  zoneHeight = 6,
): boolean {
  if (positionMode === 'desktop') {
    const area = display.workArea
    const right = area.x + area.width - 24
    const left = right - Math.max(84, zoneWidth)
    return cursor.x >= left && cursor.x <= right && cursor.y >= area.y && cursor.y <= area.y + 12 + zoneHeight
  }
  const { bounds } = display
  const cx = bounds.x + bounds.width / 2
  const half = Math.max(48, zoneWidth / 2)
  return cursor.x >= cx - half && cursor.x <= cx + half && cursor.y >= bounds.y && cursor.y <= bounds.y + zoneHeight
}

/** Safe undock coordinate clamped inside display workArea even on narrow collapsed pills. */
export function computeUndockedPetPoint(
  notchBounds: Rect,
  petSize: { width: number; height: number; figure: number },
  workArea: Rect,
): { x: number; y: number } {
  const rawX = Math.round(notchBounds.x + (notchBounds.width - petSize.width) / 2)
  const rawY = Math.round(notchBounds.y + 42 - (petSize.height - petSize.figure))
  return {
    x: clamp(rawX, workArea.x, workArea.x + workArea.width - petSize.width),
    y: clamp(rawY, workArea.y, workArea.y + workArea.height - petSize.height),
  }
}

export function boundsMatchLogical(a: Rect | null, b: Rect | null, toleranceDip = 1): boolean {
  if (!a || !b) return false
  return (
    Math.abs(a.x - b.x) <= toleranceDip &&
    Math.abs(a.y - b.y) <= toleranceDip &&
    Math.abs(a.width - b.width) <= toleranceDip &&
    Math.abs(a.height - b.height) <= toleranceDip
  )
}
