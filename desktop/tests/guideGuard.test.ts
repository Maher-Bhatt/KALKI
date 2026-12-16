import assert from 'node:assert/strict'
import test from 'node:test'
import { isGuideClickSuppressed, suppressGuideTargetClick } from '../src/main/hotkey.ts'

test('suppressGuideTargetClick prevents duplicate physical-hook advances during auto-click', () => {
  const start = Date.now()
  assert.equal(isGuideClickSuppressed(start), false)

  suppressGuideTargetClick(500)
  assert.equal(isGuideClickSuppressed(start + 10), true)
  assert.equal(isGuideClickSuppressed(start + 450), true)
  assert.equal(isGuideClickSuppressed(start + 600), false)
})
