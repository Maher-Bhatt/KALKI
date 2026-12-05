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

test('with no readable button state only the safety cap ends it', () => {
  assert.equal(dragShouldEnd({ buttonDown: null, seenDown: false, elapsedMs: 10_000 }), false)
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
