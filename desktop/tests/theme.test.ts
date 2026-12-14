import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  effectivePalette,
  isPalette,
  isThemeMode,
  normalizeThemeId,
  PALETTES,
  paletteAllowed,
  resolveMode,
  THEMES,
  validateThemeManifest,
} from '../src/shared/theme.ts'

test('system mode follows Windows; unknown modes are dark (the v2.0 default)', () => {
  assert.equal(resolveMode('system', true), 'dark')
  assert.equal(resolveMode('system', false), 'light')
  assert.equal(resolveMode('light', true), 'light')
  assert.equal(resolveMode('dark', false), 'dark')
  assert.equal(resolveMode(undefined, false), 'dark')
  assert.equal(isThemeMode('system'), true)
  assert.equal(isThemeMode('sepia'), false)
})

test('Free gets 5 curated dark and light themes', () => {
  for (const id of ['', 'obsidian-core', 'alabaster-daylight', 'nordic-slate', 'warm-parchment', 'mocha-studio', 'graphite']) {
    assert.equal(paletteAllowed(id, 'free'), true, id)
  }
  for (const id of ['vampire-neon', 'abyssal-cyan', 'solarized-amber', 'glacier-glass', 'ember-forge', 'midnight']) {
    assert.equal(paletteAllowed(id, 'free'), false, id)
  }
  assert.equal(paletteAllowed('linear-indigo-glass', undefined), false)
})

test('Pro gets 10 themes; Ultra gets all 15 dark and light themes', () => {
  assert.equal(THEMES.length, 15)
  assert.equal(THEMES.filter((t) => paletteAllowed(t.id, 'free')).length, 5)
  assert.equal(THEMES.filter((t) => paletteAllowed(t.id, 'pro')).length, 10)
  assert.equal(THEMES.filter((t) => paletteAllowed(t.id, 'ultra')).length, 15)
  assert.equal(THEMES.some((t) => t.polarity === 'light'), true)
  assert.equal(THEMES.some((t) => t.polarity === 'dark'), true)
  for (const p of PALETTES) assert.equal(paletteAllowed(p.id, 'ultra'), true, p.id)
})

test('legacy palette aliases upgrade cleanly and unknown palettes fail closed', () => {
  assert.equal(normalizeThemeId('tokyo'), 'linear-indigo-glass')
  assert.equal(normalizeThemeId('graphite'), 'nordic-slate')
  assert.equal(effectivePalette('linear-indigo-glass', 'pro'), 'obsidian-core')
  assert.equal(effectivePalette('tokyo', 'ultra'), 'linear-indigo-glass')
  assert.equal(effectivePalette('vampire-neon', 'free'), 'obsidian-core')
  assert.equal(isPalette('neon-fake'), false)
  assert.equal(paletteAllowed('neon-fake', 'ultra'), false)
  assert.equal(paletteAllowed(42, 'ultra'), false)
})

test('validateThemeManifest validates colors strictly and rejects injection', () => {
  const sample = THEMES[0]
  const ok = validateThemeManifest({
    schemaVersion: 1,
    appMinVersion: '2.4.2',
    id: sample.id,
    name: sample.name,
    tier: sample.plan,
    polarity: sample.polarity,
    tokens: sample.tokens,
  })
  assert.ok(ok)
  assert.equal(ok.id, sample.id)

  const bad = validateThemeManifest({
    id: 'bad-theme',
    name: 'Bad',
    tier: 'free',
    polarity: 'dark',
    tokens: { ...sample.tokens, fil: 'url(javascript:alert(1))' },
  })
  assert.equal(bad, null)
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

  assert.equal(shouldShowNotchMediaPill(true, 'audio', false), true)
  assert.equal(shouldShowNotchMediaPill(true, undefined, false), true)
  assert.equal(shouldShowNotchMediaPill(false, 'audio', true), false)

  assert.equal(shouldShowNotchMediaPill(true, 'cinema', true), true)
  assert.equal(shouldShowNotchMediaPill(true, 'cinema', false), false)
  assert.equal(shouldShowNotchMediaPill(true, 'video', false), false)
})
