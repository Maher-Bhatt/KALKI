import assert from 'node:assert/strict'
import test from 'node:test'
import { overlayContains } from '../src/main/overlayHitTest.ts'

test('overlay respects CSS zoom and excludes the transparent exterior', () => {
  const rects = [{ x: 12, y: 0, width: 556, height: 272 }]
  assert.equal(overlayContains(rects, 13, 20), true)
  assert.equal(overlayContains(rects, 11, 20), false)
  assert.equal(overlayContains(rects, 700, 20, 1.25), true)
  assert.equal(overlayContains(rects, 711, 20, 1.25), false)
  assert.equal(overlayContains(rects, 20, 340, 1.25), false)
  assert.equal(overlayContains([], 20, 20), false)
  assert.equal(overlayContains(rects, 20, 20, 0), false)
})
