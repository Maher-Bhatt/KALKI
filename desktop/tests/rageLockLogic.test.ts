import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DeliberateTapCounter,
  RAGE_COOLDOWN_MS,
  RAGE_LOCK_VERIFY_MS,
  clampRageThreshold,
} from '../src/main/rageLockLogic.ts'
import { LockController, type NativeLockResult } from '../src/main/lockController.ts'
import type { GuardReason, RageState } from '../src/main/rageLockLogic.ts'

function basePrefs(overrides: Record<string, unknown> = {}) {
  return {
    onboarded: true,
    talkKey: null,
    petVisible: true,
    petDocked: false,
    petPosition: null,
    notchMode: 'always' as const,
    notchPositionMode: 'notch' as const,
    launchAtLogin: true,
    sounds: true,
    companionMode: 'pet' as const,
    companionStyle: 'pet' as const,
    companionVisibility: 'always' as const,
    companionCorner: 'bottom-right' as const,
    companionAutonomy: 'calm' as const,
    companionShortcut: 'Alt+Shift+K',
    companionPrivacyHide: true,
    companionAccentColor: '#f59e0b',
    notchContentProtected: false,
    notchDeckTiles: ['talk'],
    notchCustomShortcuts: [],
    speechMuted: false,
    speechVolume: 100,
    inputDeviceId: '',
    outputDeviceId: '',
    wakeWordEnabled: false,
    screenGuidePointer: true,
    theme: 'dark' as const,
    lowEndMode: false,
    disableGpu: false,
    crashReporting: false,
    rageLockEnabled: false,
    rageLockConsentAt: null as number | null,
    rageLockConsentVersion: 1,
    rageLockThreshold: 6,
    rageLockSound: true,
    voiceTexture: 'natural' as const,
    cinemaQuietEnabled: true,
    ...overrides,
  }
}

function makeHarness(opts: {
  armed?: boolean
  threshold?: number
  lockResult?: NativeLockResult
  guard?: () => GuardReason | null
  locked?: () => boolean
} = {}) {
  let clock = 10_000
  let overlayOpen = false
  let escFn: (() => void) | null = null
  let nativeCalls = 0
  let unlockedCues = 0
  const states: RageState[] = []
  const prefs = basePrefs({
    rageLockEnabled: opts.armed ?? false,
    rageLockConsentAt: opts.armed ? 9_000 : null,
    rageLockThreshold: opts.threshold ?? 6,
  })

  const controller = new LockController({
    getPrefs: () => prefs,
    isSystemLocked: () => (opts.locked ? opts.locked() : false),
    getGuard: () => (opts.guard ? opts.guard() : null),
    requestNativeLock: async () => {
      nativeCalls++
      return opts.lockResult ?? { ok: true, initiated: true, winError: 0 }
    },
    openOverlay: () => {
      overlayOpen = true
    },
    closeOverlay: () => {
      overlayOpen = false
    },
    setEscapeHandler: (fn) => {
      escFn = fn
    },
    onStateChange: (s) => {
      states.push(s)
    },
    onUnlockedFromRage: () => {
      unlockedCues++
    },
    now: () => clock,
  })

  return {
    controller,
    prefs,
    get clock() { return clock },
    set clock(v: number) { clock = v },
    get overlayOpen() { return overlayOpen },
    get escFn() { return escFn },
    get nativeCalls() { return nativeCalls },
    get unlockedCues() { return unlockedCues },
    states,
  }
}

test('threshold clamping and deliberate-tap window reset', () => {
  assert.equal(clampRageThreshold(1), 5)
  assert.equal(clampRageThreshold(99), 10)
  assert.equal(clampRageThreshold(undefined), 6)

  const counter = new DeliberateTapCounter()
  counter.recordNonTap()
  const t1 = counter.recordTap({ now: 1000, threshold: 6, activePhase: 'idle' })
  assert.equal(t1.stage, 'notice')
  assert.equal(t1.count, 1)

  const t2 = counter.recordTap({ now: 2000, threshold: 6, activePhase: 'idle' })
  assert.equal(t2.stage, 'annoyed')
  const t4 = counter.recordTap({ now: 2500, threshold: 6, activePhase: 'idle' })
  assert.equal(t4.count, 3)

  // After >12s gap, old taps expire cleanly.
  const tLate = counter.recordTap({ now: 20_000, threshold: 6, activePhase: 'idle' })
  assert.equal(tLate.stage, 'notice')
  assert.equal(tLate.count, 1)
})

test('disarmed companion never opens overlay or calls native lock even after many taps', () => {
  const h = makeHarness({ armed: false, threshold: 5 })
  for (let i = 0; i < 10; i++) {
    h.clock += 200
    const r = h.controller.tap()
    assert.notEqual(r.stage, 'rage')
  }
  assert.equal(h.overlayOpen, false)
  assert.equal(h.nativeCalls, 0)
  h.controller.dispose()
})

test('preview runs full glitch overlay & Escape flow without locking Windows', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const h = makeHarness({ armed: false })
  const start = h.controller.startPreview()
  assert.equal(start.started, true)
  assert.equal(h.overlayOpen, true)
  assert.ok(h.escFn)

  t.mock.timers.tick(2999)
  assert.equal(h.overlayOpen, true)
  assert.equal(h.controller.state().remainingSec, 1)
  t.mock.timers.tick(1)
  assert.equal(h.escFn, null)
  assert.equal(h.nativeCalls, 0)
  assert.equal(h.overlayOpen, false)
  assert.equal(h.controller.state().phase, 'idle')
  assert.match(h.controller.state().lastOutcome, /not locked/i)
  h.controller.dispose()
})

test('Escape aborts armed countdown before native lock runs', () => {
  const h = makeHarness({ armed: true, threshold: 5 })
  for (let i = 0; i < 5; i++) {
    h.clock += 150
    h.controller.tap()
  }
  assert.equal(h.controller.state().phase, 'countdown')
  assert.equal(h.overlayOpen, true)
  assert.ok(h.escFn)

  h.escFn!()
  assert.equal(h.controller.state().phase, 'cancelled')
  assert.equal(h.overlayOpen, false)
  assert.equal(h.nativeCalls, 0)
  h.controller.dispose()
})

test('voice and drag guards block trigger and cancel active countdown', () => {
  let guard: GuardReason | null = 'voice'
  const hBlocked = makeHarness({ armed: true, threshold: 5, guard: () => guard })
  for (let i = 0; i < 5; i++) hBlocked.controller.tap()
  assert.equal(hBlocked.overlayOpen, false)
  assert.equal(hBlocked.controller.state().phase, 'idle')
  hBlocked.controller.dispose()

  guard = null
  const hAbort = makeHarness({ armed: true, threshold: 5, guard: () => guard })
  for (let i = 0; i < 5; i++) hAbort.controller.tap()
  assert.equal(hAbort.controller.state().phase, 'countdown')
  hAbort.controller.cancel('Cancelled by drag')
  assert.equal(hAbort.controller.state().phase, 'cancelled')
  assert.equal(hAbort.overlayOpen, false)
  hAbort.controller.dispose()
})

test('armed lock verifies OS lock-screen, enforces unlock cooldown, and handles unconfirmed timeout', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const h = makeHarness({ armed: true, threshold: 5, lockResult: { ok: true, initiated: true, winError: 0 } })
  for (let i = 0; i < 5; i++) {
    h.clock += 120
    h.controller.tap()
  }
  assert.equal(h.controller.state().phase, 'countdown')

  // Wait for 3s countdown -> native lock request sent -> stays in 'locking' until OS confirms.
  t.mock.timers.tick(3000)
  await Promise.resolve()
  assert.equal(h.nativeCalls, 1)
  assert.equal(h.controller.state().phase, 'locking')

  // OS confirms lock-screen event.
  h.controller.notifyOsLocked()
  assert.equal(h.controller.state().phase, 'locked')
  assert.equal(h.overlayOpen, false)

  // OS unlocks -> triggers cooldown & unlock cue.
  h.controller.notifyOsUnlocked()
  assert.equal(h.controller.state().phase, 'idle')
  assert.equal(h.unlockedCues, 1)
  assert.ok(h.controller.state().cooldownUntil >= h.clock + RAGE_COOLDOWN_MS)

  // Tapping during cooldown is ignored cleanly.
  const duringCooldown = h.controller.tap()
  assert.equal(duringCooldown.stage, 'ignored')

  h.controller.resetCooldown()
  assert.equal(h.controller.state().cooldownUntil, 0)
  h.controller.dispose()

  // Also test native lock failure reporting error cleanly without claiming locked.
  const hFail = makeHarness({
    armed: true,
    threshold: 5,
    lockResult: { ok: false, initiated: false, winError: 5, error: 'Access denied' },
  })
  for (let i = 0; i < 5; i++) hFail.controller.tap()
  t.mock.timers.tick(3000)
  await Promise.resolve()
  assert.equal(hFail.controller.state().phase, 'error')
  assert.equal(hFail.controller.state().lastErrorCode, 5)
  assert.equal(hFail.overlayOpen, false)
  hFail.controller.dispose()

  const pending = makeHarness({ armed: true, threshold: 5 })
  for (let i = 0; i < 5; i++) pending.controller.tap()
  t.mock.timers.tick(3000)
  await Promise.resolve()
  t.mock.timers.tick(RAGE_LOCK_VERIFY_MS - 1)
  assert.equal(pending.controller.state().phase, 'locking')
  t.mock.timers.tick(1)
  assert.equal(pending.controller.state().phase, 'unconfirmed')
  assert.equal(pending.overlayOpen, false)
  pending.controller.dispose()
})
