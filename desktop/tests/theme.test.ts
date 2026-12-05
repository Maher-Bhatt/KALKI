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

test('Free gets the default, Graphite and Rose Quartz palettes', () => {
  for (const id of ['', 'graphite', 'rose']) assert.equal(paletteAllowed(id, 'free'), true, id)
  for (const id of ['midnight', 'forest', 'nordic', 'espresso', 'plum', 'oled', 'aurora', 'tokyo', 'abyss', 'crimson']) {
    assert.equal(paletteAllowed(id, 'free'), false, id)
  }
  assert.equal(paletteAllowed('midnight', undefined), false)
})

test('Pro gets the Pro palettes; Ultra gets every palette', () => {
  for (const id of ['graphite', 'rose', 'midnight', 'forest', 'nordic', 'espresso', 'plum']) {
    assert.equal(paletteAllowed(id, 'pro'), true, id)
  }
  for (const id of ['oled', 'aurora', 'tokyo', 'abyss', 'crimson']) {
    assert.equal(paletteAllowed(id, 'pro'), false, id)
  }
  for (const p of PALETTES) assert.equal(paletteAllowed(p.id, 'ultra'), true, p.id)
  assert.equal(PALETTES.length, 13)
})

test('unknown palettes are never allowed', () => {
  assert.equal(isPalette('neon'), false)
  assert.equal(paletteAllowed('neon', 'ultra'), false)
  assert.equal(paletteAllowed(42, 'ultra'), false)
})

test('a saved palette the plan no longer includes shows the default, and comes back on upgrade', () => {
  assert.equal(effectivePalette('tokyo', 'pro'), '')
  assert.equal(effectivePalette('tokyo', 'ultra'), 'tokyo')
  assert.equal(effectivePalette('midnight', 'free'), '')
  assert.equal(effectivePalette('rose', 'free'), 'rose')
  assert.equal(effectivePalette('bogus', 'ultra'), '')
})

test('scenes: Free gets Campfire, Pro gets 5, Ultra gets all 12', async () => {
  const { SCENES, sceneAllowed, effectiveScene, isScene } = await import('../src/shared/theme.ts')
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'free')).length, 1)
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'pro')).length, 5)
  assert.equal(SCENES.filter((s) => s.id && sceneAllowed(s.id, 'ultra')).length, 12)
  assert.equal(sceneAllowed('campfire', 'free'), true)
  assert.equal(sceneAllowed('pookie', 'free'), false)
  assert.equal(sceneAllowed('pookie', 'pro'), true)
  assert.equal(sceneAllowed('rain', 'pro'), true)
  assert.equal(sceneAllowed('aurora', 'pro'), false)
  assert.equal(sceneAllowed('matrix', 'ultra'), true)
  assert.equal(effectiveScene('space', 'pro'), '')
  assert.equal(effectiveScene('space', 'ultra'), 'space')
  assert.equal(isScene('disco'), false)
})

test('notch shares scene styling with main, while pet/auth do not', async () => {
  const { sceneAppliesToWindow } = await import('../src/shared/theme.ts')
  assert.equal(sceneAppliesToWindow('main'), true)
  assert.equal(sceneAppliesToWindow('notch'), true)
  assert.equal(sceneAppliesToWindow('pet'), false)
  assert.equal(sceneAppliesToWindow('auth'), false)
})

test('notch always shows music while playing, and only peeks video/cinema', async () => {
  const { isVideoMediaKind, shouldShowNotchMediaPill } = await import('../src/shared/theme.ts')
  assert.equal(isVideoMediaKind('cinema'), true)
  assert.equal(isVideoMediaKind('video'), true)
  assert.equal(isVideoMediaKind('audio'), false)
  assert.equal(isVideoMediaKind(undefined), false)

  // Music stays visible whether peeking or after peek expires
  assert.equal(shouldShowNotchMediaPill(true, 'audio', false), true)
  assert.equal(shouldShowNotchMediaPill(true, undefined, false), true)
  assert.equal(shouldShowNotchMediaPill(false, 'audio', true), false)

  // Movies/videos only show during the 2s peek window
  assert.equal(shouldShowNotchMediaPill(true, 'cinema', true), true)
  assert.equal(shouldShowNotchMediaPill(true, 'cinema', false), false)
  assert.equal(shouldShowNotchMediaPill(true, 'video', false), false)
})
