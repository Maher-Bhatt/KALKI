import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import test from 'node:test'

test('packaging trims non-Windows native prebuilds while afterPack keeps security fuses & Win32 addon checks', () => {
  const builderYml = readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8')
  assert.ok(builderYml.includes('!node_modules/uiohook-napi/prebuilds/darwin-*/**'))
  assert.ok(builderYml.includes('!node_modules/uiohook-napi/prebuilds/linux-*/**'))

  const afterPackSrc = readFileSync(new URL('../scripts/afterPack.mjs', import.meta.url), 'utf8')
  assert.ok(afterPackSrc.includes('FuseV1Options.OnlyLoadAppFromAsar'))
  assert.ok(afterPackSrc.includes('koffi.node'))
  assert.ok(afterPackSrc.includes('uiohook-napi.node'))
  assert.ok(afterPackSrc.includes('.env'))
})

test('pointer overlay styles define crisp numbered badges without blocking clicks', () => {
  const css = readFileSync(new URL('../src/renderer/src/pointer/pointer.css', import.meta.url), 'utf8')
  assert.ok(css.includes('.pointer-number-badge'))
  assert.ok(css.includes('pointer-events: none'))
})

test('local overlay layout helper stays sub-millisecond across dense batch checks', async () => {
  const { overlayContains } = await import('../src/main/overlayHitTest.ts')
  const rects = Array.from({ length: 48 }, (_, i) => ({ x: (i % 8) * 120, y: Math.floor(i / 8) * 60, width: 96, height: 34 }))
  const t0 = performance.now()
  let hits = 0
  for (let i = 0; i < 1000; i++) {
    if (overlayContains(rects, (i % 10) * 80, (i % 6) * 50)) hits++
  }
  const elapsedMs = performance.now() - t0
  assert.ok(hits > 0)
  assert.ok(elapsedMs < 50, `Expected 1000 overlay hit checks < 50ms, got ${elapsedMs.toFixed(2)}ms`)
  assert.ok(existsSync(new URL('../src/main/guideOverlay.ts', import.meta.url)))
})
