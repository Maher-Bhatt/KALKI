import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeHitPollMs,
  shouldCreateNotchWindow,
  shouldKeepPetWindow,
  shouldPollFullscreen,
  type OverlayPrefsSlice,
} from '../src/main/overlayLifecycle.ts'

const basePrefs: OverlayPrefsSlice = {
  onboarded: true,
  petVisible: true,
  petDocked: false,
  companionVisibility: 'always',
  notchMode: 'hover',
  hideInFullscreen: true,
  appScenes: true,
  lowEndMode: false,
}

test('only allocates notch window when notchMode is not off', () => {
  assert.equal(shouldCreateNotchWindow({ notchMode: 'hover' }), true)
  assert.equal(shouldCreateNotchWindow({ notchMode: 'always' }), true)
  assert.equal(shouldCreateNotchWindow({ notchMode: 'off' }), false)
})

test('keeps the pet off during onboarding unless it was enabled', () => {
  assert.equal(shouldKeepPetWindow(basePrefs, false), false)
  assert.equal(shouldKeepPetWindow(basePrefs, true), true)
  assert.equal(shouldKeepPetWindow({ ...basePrefs, petDocked: true }, true), false)
  assert.equal(shouldKeepPetWindow({ ...basePrefs, petVisible: false }, true), false)
  assert.equal(shouldKeepPetWindow({ ...basePrefs, companionVisibility: 'hidden' }, true), false)
  assert.equal(shouldKeepPetWindow({ ...basePrefs, onboarded: false, petVisible: false }, true), false)
  assert.equal(shouldKeepPetWindow({ ...basePrefs, onboarded: false }, true), true)
})

test('backs off overlay hit polling to 500ms when no overlay is visible', () => {
  assert.equal(computeHitPollMs(false, false, false), 500)
  assert.equal(computeHitPollMs(true, false, true), 500)
  assert.equal(computeHitPollMs(false, true, true), 40)
  assert.equal(computeHitPollMs(false, true, false), 50)
  assert.equal(computeHitPollMs(true, true, false), 100)
})

test('skips fullscreen foreground polling when both hideInFullscreen and appScenes are disabled', () => {
  assert.equal(shouldPollFullscreen({ ...basePrefs, hideInFullscreen: false, appScenes: false }, false), false)
  assert.equal(shouldPollFullscreen({ ...basePrefs, hideInFullscreen: false, notchMode: 'off' }, false), false)
  assert.equal(shouldPollFullscreen({ ...basePrefs, hideInFullscreen: false, appScenes: true }, true), false)
  assert.equal(shouldPollFullscreen({ ...basePrefs, hideInFullscreen: false, appScenes: true }, false), true)
  assert.equal(shouldPollFullscreen({ ...basePrefs, hideInFullscreen: true, appScenes: false }, false), true)
})
