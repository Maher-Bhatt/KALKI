import assert from 'node:assert/strict'
import test from 'node:test'
import { overlayContains, overlayShape } from '../src/main/overlayHitTest.ts'

test('touch input follows the scaled sprite without covering blank window space', () => {
  const rect = { x: 3, y: 5, width: 102, height: 106 }
  assert.deepEqual(overlayShape([rect, { ...rect, width: 0 }], 1.25),
    [{ x: 3, y: 6, width: 129, height: 133 }])
  assert.deepEqual(overlayShape([], 1), [])
  assert.deepEqual(overlayShape([rect], NaN), [])
})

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
