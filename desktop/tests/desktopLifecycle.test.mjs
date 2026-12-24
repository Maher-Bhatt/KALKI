import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { join, resolve } from 'node:path'
import test from 'node:test'
import * as geometry from '../src/main/notchBoundsLogic.ts'
import { pushClip } from '../src/main/clipLogic.ts'
import { leaseExpired } from '../src/main/petDragLogic.ts'
import { computeHitPollMs } from '../src/main/overlayLifecycle.ts'
import { runInNewContext } from 'node:vm'

function loadMain(file, symbol, context) {
  const source = readFileSync(new URL('../src/main/' + file + '.ts', import.meta.url), 'utf8')
  const js = stripTypeScriptTypes(source).replace(/^import [\s\S]*? from '[^']+'$/gm, '').replace(/^export /gm, '')
  return runInNewContext(js + ';' + symbol, context)
}

function liveFixture() {
  const pending = []
  const events = []
  let plan = 'ultra'
  const sidecar = {
    state: { phase: 'ready' },
    request: (_, path) => {
      if (path === '/api/live/stop') {
        events.push('stop')
        return Promise.resolve({ ok: true, data: { active: false } })
      }
      return new Promise(resolve => pending.push(resolve))
    },
    connectLiveStream: () => events.push('connected'),
    disconnectLiveStream: () => events.push('disconnected'),
  }
  const create = loadMain('liveCopilotController', 'createLiveCopilotController', { currentPlan: () => plan })
  const live = create({
    sidecar, broadcast: (_, data) => events.push(data.active ? 'active' : 'inactive'),
    onScreenSharingChanged: enabled => events.push(enabled ? 'protected' : 'restored'),
  })
  return { live, events, pending, downgrade: () => { plan = 'free' } }
}

test('Stop during a pending start prevents a late connection', async () => {
  const { live, events, pending } = liveFixture()
  const opening = live.start({ screen: true, mic: true })
  await live.stop()
  pending.shift()({ ok: true, data: { active: true } })
  const response = await opening
  assert.equal(events.includes('connected'), false)
  assert.equal(response.ok, false)
  assert.equal(events.includes('inactive'), true)
})

test('a pending hotkey state read cannot restart Live after Stop', async () => {
  const { live, events, pending } = liveFixture()
  const toggle = live.toggle()
  await live.stop()
  pending.shift()({ ok: true, data: { active: false } })
  await Promise.resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(pending.length, 0)
  await toggle
  assert.equal(events.includes('connected'), false)
})

test('a failed state read never starts screen and microphone capture', async () => {
  const { live, pending } = liveFixture()
  const operation = live.toggle()
  pending.shift()({ ok: false, status: 503 })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(pending.length, 0)
  assert.equal((await operation).ok, false)
})

test('a downgrade during connection blocks the stream', async () => {
  const { live, events, pending, downgrade } = liveFixture()
  const opening = live.start()
  downgrade()
  pending.shift()({ ok: true, data: { active: true } })
  await opening
  assert.equal(events.includes('connected'), false)
  assert.ok(events.includes('stop'))
})

test('new accounts reset both shortcuts and an explicit disabled shortcut stays off', () => {
  const defaults = { talkKey: { label: 'Right Alt' }, copilotKey: { label: 'F8' } }
  let local = { talkKey: { label: 'A' }, copilotKey: { label: 'B' }, onboarded: true }
  const create = loadMain('accountLifecycle', 'createAccountLifecycle', {
    prefs: () => local, updatePrefs: patch => Object.assign(local, patch),
    defaultAccountShortcuts: () => defaults, startSync() {}, startClipHistory() {},
  })
  const app = create({
    sidecar: { state: { phase: 'ready' } }, windows: {}, shouldCreateNotchWindow: () => false,
    createMain: () => ({ isDestroyed: () => false }), applyPrefs() {},
  })
  app.enterApp({ id: 'new', profile: { onboarded: false, talkKey: null } })
  assert.equal(local.talkKey?.label, 'Right Alt')
  assert.equal(local.copilotKey?.label, 'F8')
  assert.equal(local.onboarded, false)
  app.enterApp({ id: 'returning', profile: { onboarded: true, talkKey: null, copilotKey: null } })
  assert.equal(local.talkKey, null)
  assert.equal(local.copilotKey, null)
})

test('a valid Live session connects, stops, rejects stale activity and can restart', async () => {
  const { live, events, pending } = liveFixture()
  for (const screen of [true, false]) {
    const start = live.start({ screen })
    const data = { active: true, streamingScreen: screen }
    assert.equal(live.acceptState(data), true)
    pending.shift()({ ok: true, data })
    assert.equal((await start).ok, true)
    assert.equal(events.at(-1), 'connected')
    const read = live.getState()
    pending.shift()({ ok: true, data })
    assert.equal((await read).data.streamingScreen, screen)
    await live.stop()
    assert.equal(live.acceptState(data), false)
  }
  assert.equal(events.filter(e => e === 'connected').length, 2)
})

test('the active Live shortcut stops capture immediately even if the engine cannot answer', async () => {
  const { live, events, pending } = liveFixture()
  const start = live.start()
  pending.shift()({ ok: true, data: { active: true } })
  await start
  const toggle = live.toggle()
  assert.equal(pending.length, 0)
  assert.deepEqual(events.slice(-4), ['disconnected', 'restored', 'inactive', 'stop'])
  await toggle
  assert.equal(live.acceptState({ active: false, transcript: 'old account' }), false)
})

test('a lost start response after an active event also stops the engine', async () => {
  const { live, events, pending } = liveFixture()
  const start = live.start()
  assert.equal(live.acceptState({ active: true }), true)
  pending.shift()({ ok: false, status: 0 })
  assert.equal((await start).ok, false)
  assert.equal(events.at(-1), 'stop')
  assert.equal(live.acceptState({ active: true }), false)
})

function notchFixture() {
  let now = 1000
  const cursor = { x: 960, y: 1 }
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 }
  const timers = new Map()
  const events = []
  const notch = {
    isVisible: () => true, isDestroyed: () => false,
    setIgnoreMouseEvents(value) { this.ignored = value },
    setBounds(value) { this.bounds = value }, getBounds() { return this.bounds },
    setAlwaysOnTop() {}, moveTop() {}, on() {},
    webContents: { send: (...args) => events.push(args), once() {}, getZoomFactor: () => 1 },
  }
  const windows = { notch }
  const hitState = { notch: {}, pet: { locked: false }, glitch: {} }
  const context = {
    ...geometry, leaseExpired, isPrimaryButtonDown: () => true, join, resolve, __dirname: import.meta.dirname, computeHitPollMs, overlayContains: () => false,
    screen: { on() {}, getPrimaryDisplay: () => ({ bounds, workArea: bounds }), getCursorScreenPoint: () => cursor },
    prefs: () => ({ notchPositionMode: 'notch' }), powerMonitor: { on() {} },
    Date: { now: () => now },
    setInterval(fn, ms) { timers.set(ms, fn); return { unref() {} } },
    setTimeout(fn, ms) { timers.set(ms, fn); return ms },
    clearTimeout: ms => timers.delete(ms),
  }
  const winMgr = loadMain('windowFactory', 'createWindowManager', context)({ windows, hitState })
  const overlay = loadMain('overlayControllers', 'createOverlayControllers', context)({ windows, hitState, winMgr })
  overlay.watchOverlayHits()
  const poll = () => { now += 60; timers.get(20)() }
  return { events, notch, winMgr, windows, hitState, poll, timers }
}

test('holding still at the top edge opens the notch once with the pet off', () => {
  const { events, winMgr, poll } = notchFixture()
  winMgr.setNotchShellState({ hoverOnly: true })
  poll()
  poll()
  assert.equal(events.length, 0)
  poll()
  poll()
  assert.deepEqual(events, [['notch:cursorInside', true]])
})

test('a pending DPI adjustment cannot shrink a newly expanded notch', () => {
  const { notch, winMgr, timers } = notchFixture()
  winMgr.setNotchShellState({ hoverOnly: true }, true)
  winMgr.setNotchShellState({ expanded: true, width: 450, height: 270 })
  timers.get(60)()
  assert.equal(notch.bounds.width, 478)
  assert.equal(notch.ignored, false)
})

test('finishing a pet drag restores notch clicks without another mouse move', () => {
  const { notch, winMgr, windows, hitState, poll } = notchFixture()
  winMgr.setNotchShellState({ expanded: true })
  windows.pet = { ...notch }
  hitState.pet.locked = true
  poll()
  assert.equal(notch.ignored, true)
  hitState.pet.locked = false
  poll()
  assert.equal(notch.ignored, false)
  assert.equal(windows.pet.ignored, true)
})

function clipboardFixture() {
  let tick
  const clipboard = { has: () => false, readText: () => '' }
  const api = loadMain('clipHistory', '({ startClipHistory, stopClipHistory, clearClipHistory, clipHistory, copyClip })', {
    pushClip, process: { platform: 'test' }, clipboard,
    setInterval(fn) { tick = fn; return {} }, clearInterval() {},
  })
  const flush = () => new Promise(resolve => setImmediate(resolve))
  const start = async () => { api.startClipHistory(() => {}); await flush() }
  return { api, clipboard, start, poll: () => { tick(); return flush() }, flush }
}

test('a clipboard read from the previous account cannot enter the new account history', async () => {
  const { api, clipboard, start, poll, flush } = clipboardFixture()
  await start()
  let resolveRead
  clipboard.readText = () => new Promise(resolve => { resolveRead = resolve })
  await poll()
  api.stopClipHistory()
  clipboard.readText = () => ''
  await start()
  resolveRead('first user')
  await flush()
  assert.equal(api.clipHistory().length, 0)
  clipboard.readText = () => 'second user'
  await poll()
  assert.equal(api.clipHistory()[0].text, 'second user')
})

test('a delayed clipboard write cannot repopulate cleared history', async () => {
  const { api, clipboard, start, poll } = clipboardFixture()
  await start()
  clipboard.readText = () => 'private copy'
  await poll()
  let resolveCopy
  clipboard.writeText = () => new Promise(resolve => { resolveCopy = resolve })
  const copying = api.copyClip(api.clipHistory()[0].id)
  api.clearClipHistory()
  resolveCopy()
  await copying
  assert.equal(api.clipHistory().length, 0)
})
