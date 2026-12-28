import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computeRestSize,
  initialNotchFsmState,
  isNotchExpanded,
  nextNotchCloseDurationMs,
  reduceNotchFsm,
} from '../src/renderer/src/notch/notchFsm.ts'

test('Notch FSM opens on enter, closes cleanly when not pinned, and pins on input/drag', () => {
  let s = initialNotchFsmState()
  assert.equal(isNotchExpanded(s.phase), false)

  s = reduceNotchFsm(s, { type: 'pointerEnter' })
  assert.equal(s.phase, 'opening')
  assert.equal(s.hovering, true)

  s = reduceNotchFsm(s, { type: 'openDone' })
  assert.equal(s.phase, 'open')

  // Pin while file dragging even after pointerLeave
  s = reduceNotchFsm(s, { type: 'setPin', key: 'fileDrag', value: true })
  assert.equal(s.phase, 'pinned')

  s = reduceNotchFsm(s, { type: 'pointerLeave' })
  assert.equal(s.phase, 'pinned')
  s = reduceNotchFsm(s, { type: 'closeRequest' })
  assert.equal(s.phase, 'pinned')

  // Release pin -> starts closing, finishes to closed
  s = reduceNotchFsm(s, { type: 'setPin', key: 'fileDrag', value: false })
  assert.equal(s.phase, 'closing')
  s = reduceNotchFsm(s, { type: 'closeDone' })
  assert.equal(s.phase, 'closed')
})

test('Notch FSM clears hover & input pin cleanly on Escape or petDragSuppressed', () => {
  let s = initialNotchFsmState()
  s = reduceNotchFsm(s, { type: 'setPin', key: 'inputFocused', value: true })
  assert.equal(s.phase, 'pinned')

  s = reduceNotchFsm(s, { type: 'escape' })
  assert.equal(s.phase, 'closing')
  assert.equal(s.pins.inputFocused, false)

  s = reduceNotchFsm(s, { type: 'pointerEnter' })
  assert.equal(s.phase, 'opening')
  s = reduceNotchFsm(s, { type: 'setPin', key: 'petDragSuppressed', value: true })
  assert.equal(s.phase, 'closing')
  assert.equal(s.hovering, false)
})

test('Notch FSM opens and stays pinned on approvalPending even with cursor outside', () => {
  let s = initialNotchFsmState()
  s = reduceNotchFsm(s, { type: 'setPin', key: 'approvalPending', value: true })
  assert.equal(s.phase, 'pinned')

  s = reduceNotchFsm(s, { type: 'pointerLeave' })
  assert.equal(s.phase, 'pinned')
  s = reduceNotchFsm(s, { type: 'closeRequest' })
  assert.equal(s.phase, 'pinned')

  s = reduceNotchFsm(s, { type: 'setPin', key: 'approvalPending', value: false })
  assert.equal(s.phase, 'closing')
})

test('nextNotchCloseDurationMs respects reducedMotion and lowEndMode', () => {
  assert.equal(nextNotchCloseDurationMs(true, false), 1)
  assert.equal(nextNotchCloseDurationMs(false, true), 180)
  assert.equal(nextNotchCloseDurationMs(false, false), 240)
})

test('a collapsed hover notch stays hidden above active pills, media and docked pets', () => {
  const active = { showRibbon: true, guideActive: true, hasUndo: true, hasBurst: true,
    sceneOn: true, focusActive: true, hasTimer: true, showMediaPill: true, docked: true }
  assert.deepEqual(computeRestSize({ ...active, isHoverGhost: true }), { width: 112, height: 8 })
  assert.deepEqual(computeRestSize({ ...active, isHoverGhost: false }), { width: 312, height: 26 })
})
