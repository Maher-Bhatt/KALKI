import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  boundsMatchLogical,
  computeNotchWindowBounds,
  computeUndockedPetPoint,
  isCursorInNotchHoverZone,
  NOTCH_SHADOW_PAD,
} from '../src/main/notchBoundsLogic.ts'

const PRIMARY = {
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  scaleFactor: 1.25,
}

test('computeNotchWindowBounds centers collapsed pill cleanly in notch mode', () => {
  const b = computeNotchWindowBounds(100, 24, 'notch', PRIMARY)
  assert.equal(b.width, 100 + NOTCH_SHADOW_PAD.side * 2)
  assert.equal(b.height, 24 + NOTCH_SHADOW_PAD.bottom)
  assert.equal(b.y, 0)
  assert.equal(b.x, Math.round((1920 - b.width) / 2))
})

test('computeNotchWindowBounds aligns to top-right workArea in desktop mode without clipping', () => {
  const b = computeNotchWindowBounds(556, 272, 'desktop', PRIMARY)
  assert.ok(b.x + b.width <= PRIMARY.workArea.x + PRIMARY.workArea.width)
  assert.ok(b.y >= PRIMARY.workArea.y)
})

test('isCursorInNotchHoverZone triggers only inside top-edge bezel band', () => {
  assert.equal(isCursorInNotchHoverZone({ x: 960, y: 2 }, 'notch', PRIMARY), true)
  assert.equal(isCursorInNotchHoverZone({ x: 960, y: 25 }, 'notch', PRIMARY), false)
  assert.equal(isCursorInNotchHoverZone({ x: 1850, y: 14 }, 'desktop', PRIMARY), true)
  assert.equal(isCursorInNotchHoverZone({ x: 1400, y: 14 }, 'desktop', PRIMARY), false)
})

test('computeUndockedPetPoint clamps right-edge desktop notch so pet stays inside workArea', () => {
  const desktopPill = computeNotchWindowBounds(156, 24, 'desktop', PRIMARY)
  const pt = computeUndockedPetPoint(desktopPill, { width: 132, height: 132, figure: 96 }, PRIMARY.workArea)
  assert.ok(pt.x + 132 <= PRIMARY.workArea.x + PRIMARY.workArea.width)
  assert.ok(pt.x >= PRIMARY.workArea.x)
})

test('boundsMatchLogical tolerates Windows fractional DPI +-1 DIP rounding', () => {
  const req = { x: 896, y: 0, width: 128, height: 42 }
  assert.equal(boundsMatchLogical(req, { x: 897, y: 0, width: 129, height: 42 }), true)
  assert.equal(boundsMatchLogical(req, { x: 896, y: 0, width: 584, height: 42 }), false)
})
