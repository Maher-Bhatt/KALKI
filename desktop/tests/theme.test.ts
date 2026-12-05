import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectivePalette, isPalette, isThemeMode, PALETTES, paletteAllowed, resolveMode } from '../src/shared/theme.ts'

test('system mode follows Windows; unknown modes are dark (the v2.0 default)', () => {
  assert.equal(resolveMode('system', true), 'dark')
  assert.equal(resolveMode('system', false), 'light')
  assert.equal(resolveMode('light', true), 'light')
  assert.equal(resolveMode('dark', false), 'dark')
  assert.equal(resolveMode(undefined, false), 'dark')
  assert.equal(isThemeMode('system'), true)
  assert.equal(isThemeMode('sepia'), false)
})

test('Free gets only the default palette', () => {
  assert.equal(paletteAllowed('', 'free'), true)
  for (const id of ['graphite', 'midnight', 'forest', 'oled', 'aurora']) assert.equal(paletteAllowed(id, 'free'), false, id)
  assert.equal(paletteAllowed('graphite', undefined), false)
})

test('Pro gets the Pro palettes; Ultra gets every palette', () => {
  assert.equal(paletteAllowed('midnight', 'pro'), true)
  assert.equal(paletteAllowed('oled', 'pro'), false)
  for (const p of PALETTES) assert.equal(paletteAllowed(p.id, 'ultra'), true, p.id)
})

test('unknown palettes are never allowed', () => {
  assert.equal(isPalette('neon'), false)
  assert.equal(paletteAllowed('neon', 'ultra'), false)
  assert.equal(paletteAllowed(42, 'ultra'), false)
})

test('a saved palette the plan no longer includes shows the default, and comes back on upgrade', () => {
  assert.equal(effectivePalette('aurora', 'pro'), '')
  assert.equal(effectivePalette('aurora', 'ultra'), 'aurora')
  assert.equal(effectivePalette('graphite', 'free'), '')
  assert.equal(effectivePalette('bogus', 'ultra'), '')
})

test('scenes: Pro gets Campfire and Neon Drive, Ultra gets all five, Free none', async () => {
  const { SCENES, sceneAllowed, effectiveScene, isScene } = await import('../src/shared/theme.ts')
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'pro')).length, 2)
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'ultra')).length, 5)
  assert.equal(sceneAllowed('campfire', 'free'), false)
  assert.equal(sceneAllowed('aurora', 'pro'), false)
  assert.equal(effectiveScene('space', 'pro'), '')
  assert.equal(effectiveScene('space', 'ultra'), 'space')
  assert.equal(isScene('disco'), false)
})
