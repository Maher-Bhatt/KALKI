import assert from 'node:assert/strict'
import test from 'node:test'
import { DRAG_MAX_MS, DRAG_TAP_GRACE_MS, dragShouldEnd, dropAction } from '../src/main/petDragLogic.ts'

test('a held button keeps the drag going', () => {
  assert.equal(dragShouldEnd({ buttonDown: true, seenDown: true, elapsedMs: 5000 }), false)
})

test('releasing the button ends the drag even when the mouse hook missed it', () => {
  assert.equal(dragShouldEnd({ buttonDown: false, seenDown: true, elapsedMs: 40 }), true)
})

test('a quick tap released before the loop saw it ends after a short grace', () => {
  assert.equal(dragShouldEnd({ buttonDown: false, seenDown: false, elapsedMs: 30 }), false)
  assert.equal(dragShouldEnd({ buttonDown: false, seenDown: false, elapsedMs: DRAG_TAP_GRACE_MS }), true)
})

test('lost button state releases a stuck drag but a transient read failure does not', () => {
  assert.equal(dragShouldEnd({ buttonDown: null, seenDown: true, elapsedMs: 10_000, unreadableMs: 16 }), false)
  assert.equal(dragShouldEnd({ buttonDown: null, seenDown: false, elapsedMs: PET_LOCK_LEASE_MS }), true)
  assert.equal(dragShouldEnd({ buttonDown: null, seenDown: false, elapsedMs: DRAG_MAX_MS }), true)
  assert.equal(dragShouldEnd({ buttonDown: true, seenDown: true, elapsedMs: DRAG_MAX_MS }), true)
})

test('a click on Pop out in the notch pops the pet out instead of docking it again', () => {
  assert.equal(dropAction({ inDock: true, fromNotch: true, leftDock: false }), 'popOut')
})

test('a pull from the notch dragged away and back docks again', () => {
  assert.equal(dropAction({ inDock: true, fromNotch: true, leftDock: true }), 'dock')
  assert.equal(dropAction({ inDock: false, fromNotch: true, leftDock: true }), 'stay')
})

test('an ordinary drag docks only when dropped on the notch', () => {
  assert.equal(dropAction({ inDock: true, fromNotch: false, leftDock: true }), 'dock')
  assert.equal(dropAction({ inDock: false, fromNotch: false, leftDock: true }), 'stay')
})

import { leaseExpired, overDock, visibleDockBounds, PET_LOCK_LEASE_MS } from '../src/main/petDragLogic.ts'

test('stale pointer capture releases the notch without interrupting a real hold', () => {
  assert.equal(leaseExpired(1600,1700,false), true)
  assert.equal(leaseExpired(1600,1700,null), true)
  assert.equal(leaseExpired(1600,1700,true), false)
  assert.equal(leaseExpired(1600,1500,false), false)
  assert.equal(leaseExpired(0,1700,false), false)
})
test('dock belongs to the actual notch display and follows right alignment', () => {
  const b={x:-1200,y:-300,width:580}
  assert.ok(overDock({x:-910,y:-290},b,false))
  assert.ok(overDock({x:-690,y:-264},b,true))
  assert.ok(!overDock({x:-910,y:-290},b,true))
  assert.ok(!overDock({x:-910,y:-290},null,false))
  assert.ok(!overDock({x:-910,y:0},b,false))
})

test('drag paths only target visible notch windows on their real display', () => {
  const bounds = { x: -1200, y: -300, width: 580, height: 42 }
  const win = { isVisible: () => true, isDestroyed: () => false, getBounds: () => bounds }
  assert.equal(visibleDockBounds(win, 'hover'), bounds)
  assert.equal(visibleDockBounds(win, 'off'), null)
  assert.equal(visibleDockBounds(undefined, 'always'), null)
  assert.equal(visibleDockBounds({ ...win, isDestroyed: () => true }, 'always'), null)
  assert.equal(visibleDockBounds({ ...win, isVisible: () => false }, 'hover'), null)
})
