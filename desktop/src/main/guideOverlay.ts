/**
 * Multi-monitor DPI-aware Screen Guide geometry & target placement helpers.
 * Computes collision-free companion anchor positions around any normalized [0..1000]
 * vision bounding box within the target display's workArea, plus physical screen hit rects.
 */
import { screen, type Display, type Rectangle } from 'electron'

export interface NormalizedBox {
  ymin: number
  xmin: number
  ymax: number
  xmax: number
}

export interface GuidePlacement {
  displayId: number
  displayBounds: Rectangle
  physicalBounds: Rectangle
  boxLocalDip: Rectangle
  boxGlobalDip: Rectangle
  targetHitRectPhysical: Rectangle
  anchorLocalDip: { x: number; y: number; side: 'right' | 'left' | 'bottom' | 'top' }
  pointerTipLocalDip: { x: number; y: number }
}

const COMP_W = 148
const COMP_H = 148
const GAP = 16
const HIT_PAD = 18

export function normalizeBox(raw: unknown): NormalizedBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null
  const nums = raw.map((v) => Number(v))
  if (nums.some((n) => !Number.isFinite(n))) return null
  let [ymin, xmin, ymax, xmax] = nums
  ymin = Math.max(0, Math.min(1000, ymin))
  xmin = Math.max(0, Math.min(1000, xmin))
  ymax = Math.max(0, Math.min(1000, ymax))
  xmax = Math.max(0, Math.min(1000, xmax))
  if (ymin > ymax) [ymin, ymax] = [ymax, ymin]
  if (xmin > xmax) [xmin, xmax] = [xmax, xmin]
  if (ymax - ymin < 14) {
    const mid = (ymin + ymax) / 2
    ymin = Math.max(0, mid - 10)
    ymax = Math.min(1000, mid + 10)
  }
  if (xmax - xmin < 14) {
    const mid = (xmin + xmax) / 2
    xmin = Math.max(0, mid - 10)
    xmax = Math.min(1000, mid + 10)
  }
  return { ymin, xmin, ymax, xmax }
}

export function resolveTargetDisplay(preferredDisplayId?: number | null): {
  display: Display
  physicalBounds: Rectangle
} {
  const displays = screen.getAllDisplays()
  let display = preferredDisplayId ? displays.find((d) => d.id === preferredDisplayId) : undefined
  if (!display) {
    const cursor = screen.getCursorScreenPoint()
    display = screen.getDisplayNearestPoint(cursor) ?? screen.getPrimaryDisplay()
  }
  const physicalBounds = screen.dipToScreenRect(null, display.bounds)
  return { display, physicalBounds }
}

export function computeGuidePlacement(
  box: NormalizedBox,
  preferredDisplayId?: number | null,
): GuidePlacement {
  const { display, physicalBounds } = resolveTargetDisplay(preferredDisplayId)
  const db = display.bounds
  const wa = display.workArea

  const x = Math.round((box.xmin / 1000) * db.width)
  const y = Math.round((box.ymin / 1000) * db.height)
  const width = Math.max(24, Math.round(((box.xmax - box.xmin) / 1000) * db.width))
  const height = Math.max(24, Math.round(((box.ymax - box.ymin) / 1000) * db.height))

  const boxLocalDip: Rectangle = { x, y, width, height }
  const boxGlobalDip: Rectangle = { x: db.x + x, y: db.y + y, width, height }
  const targetHitRectPhysical = screen.dipToScreenRect(null, {
    x: boxGlobalDip.x - HIT_PAD,
    y: boxGlobalDip.y - HIT_PAD,
    width: boxGlobalDip.width + HIT_PAD * 2,
    height: boxGlobalDip.height + HIT_PAD * 2,
  })

  // Work area in local overlay DIP coordinates
  const waLeft = wa.x - db.x
  const waTop = wa.y - db.y
  const waRight = waLeft + wa.width
  const waBottom = waTop + wa.height

  const cx = x + width / 2
  const cy = y + height / 2

  // Evaluate 4 candidate quadrants (right, left, bottom, top) and score by clearance inside workArea
  const candidates: Array<{
    side: 'right' | 'left' | 'bottom' | 'top'
    ax: number
    ay: number
    clearance: number
  }> = [
    {
      side: 'right',
      ax: x + width + GAP,
      ay: cy - COMP_H / 2,
      clearance: waRight - (x + width + GAP + COMP_W),
    },
    {
      side: 'left',
      ax: x - GAP - COMP_W,
      ay: cy - COMP_H / 2,
      clearance: x - GAP - COMP_W - waLeft,
    },
    {
      side: 'bottom',
      ax: cx - COMP_W / 2,
      ay: y + height + GAP,
      clearance: waBottom - (y + height + GAP + COMP_H),
    },
    {
      side: 'top',
      ax: cx - COMP_W / 2,
      ay: y - GAP - COMP_H,
      clearance: y - GAP - COMP_H - waTop,
    },
  ]

  candidates.sort((a, b) => b.clearance - a.clearance)
  const best = candidates[0]
  const clampedX = Math.max(waLeft + 8, Math.min(waRight - COMP_W - 8, best.ax))
  const clampedY = Math.max(waTop + 8, Math.min(waBottom - COMP_H - 8, best.ay))

  // Point tip toward the nearest edge inside the target box
  const tipX = Math.max(x + 4, Math.min(x + width - 4, cx))
  const tipY = Math.max(y + 4, Math.min(y + height - 4, cy))

  return {
    displayId: display.id,
    displayBounds: db,
    physicalBounds,
    boxLocalDip,
    boxGlobalDip,
    targetHitRectPhysical,
    anchorLocalDip: { x: Math.round(clampedX), y: Math.round(clampedY), side: best.side },
    pointerTipLocalDip: { x: Math.round(tipX), y: Math.round(tipY) },
  }
}
