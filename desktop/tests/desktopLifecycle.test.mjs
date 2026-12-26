import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { stripTypeScriptTypes } from 'node:module'
import { join, resolve } from 'node:path'
import test from 'node:test'
import * as geometry from '../src/main/notchBoundsLogic.ts'
import { pushClip } from '../src/main/clipLogic.ts'
import { leaseExpired } from '../src/main/petDragLogic.ts'
import { computeHitPollMs } from '../src/main/overlayLifecycle.ts'
import { overlayShape } from '../src/main/overlayHitTest.ts'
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
  return { live, sidecar, events, pending, downgrade: () => { plan = 'free' } }
}

test('a stream setup exception releases the engine and leaves Live restartable', async () => {
  const { live, events, pending, sidecar } = liveFixture()
  const connect = sidecar.connectLiveStream
  sidecar.connectLiveStream = () => { throw new Error('stream unavailable') }
  const first = live.start()
  pending.shift()({ ok: true, data: { active: true } })
  await assert.rejects(first, /stream unavailable/)
  assert.deepEqual(events.slice(-4), ['disconnected', 'restored', 'inactive', 'stop'])
  assert.equal(live.acceptState({ active: true }), false)
  sidecar.connectLiveStream = connect
  const second = live.start()
  pending.shift()({ ok: true, data: { active: true } })
  assert.equal((await second).ok, true)
  await live.stop()
})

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
    selectAccountPrefs() {}, currentPlan: () => 'free', prefs: () => local, updatePrefs: patch => Object.assign(local, patch),
    defaultAccountShortcuts: () => defaults, startSync() {}, startClipHistory() {},
  })
  const app = create({
    sidecar: { state: { phase: 'starting' } }, windows: {}, shouldCreateNotchWindow: () => false,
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

function notchFixture(touchSupport = 'unavailable') {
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
    process: { platform: 'win32' }, overlayShape,
    screen: { on() {}, getPrimaryDisplay: () => ({ bounds, workArea: bounds, touchSupport }), getDisplayMatching: () => ({ touchSupport }), getCursorScreenPoint: () => cursor },
    prefs: () => ({ notchPositionMode: 'notch' }), powerMonitor: { on() {} },
    Date: { now: () => now },
    setInterval(fn, ms) { timers.set(ms, fn); return { unref() {} } },
    setTimeout(fn, ms) { timers.set(ms, fn); return ms },
    clearTimeout: ms => timers.delete(ms),
  }
  const winMgr = loadMain('windowFactory', 'createWindowManager', context)({ windows, hitState })
  const overlay = loadMain('overlayControllers', 'createOverlayControllers', context)({ windows, hitState, winMgr })
  overlay.watchOverlayHits()
  const poll = () => {
    now += 60
    for (const ms of [40, 50, 80, 100, 500, 20]) {
      const fn = timers.get(ms)
      if (fn) {
        if (ms !== 20) timers.delete(ms)
        fn()
        return
      }
    }
    throw new Error('hit-poll timer not scheduled')
  }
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

test('touch displays accept the first pet and notch tap without mouse hover', () => {
  const { notch, winMgr, windows, hitState } = notchFixture('available')
  winMgr.setNotchShellState({ hoverOnly: true }, true)
  assert.equal(notch.ignored, false)
  const shapes = []
  windows.pet = { ...notch, setShape(rects) { shapes.push(rects) } }
  hitState.pet.rects = [{ x: 52, y: 115, width: 176, height: 176 }]
  winMgr.updateOverlayHit('pet')
  winMgr.updateOverlayHit('pet')
  assert.equal(windows.pet.ignored, false)
  assert.deepEqual(shapes, [hitState.pet.rects])
  hitState.pet.rects = []
  winMgr.updateOverlayHit('pet')
  assert.equal(windows.pet.ignored, true)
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

import { DEFAULT_APPEARANCE } from '../src/shared/theme.ts'
function preferenceFixture() {
  const files = new Map([['desktop.json', JSON.stringify({
    theme: 'light', petName: 'Comet', onboarded: true, lowEndMode: true, usageTelemetry: true,
  })]])
  return loadMain('prefs', '({ selectAccountPrefs, prefs, updatePrefs })', {
    app: { getPath: () => '' }, join, createHash,
    readFileSync: name => files.get(name), existsSync: name => files.has(name),
    writeFileSync: (name, data) => files.set(name, data),
    renameSync: (src, dest) => { files.set(dest, files.get(src)); files.delete(src) },
    totalmem: () => 1, preferLightGraphics: () => false,
    isThemeMode: v => ['dark', 'light', 'system'].includes(v),
    DEFAULT_APPEARANCE, isPalette: () => false, isScene: () => false, cleanPets: pets => pets,
    UiohookKey: { AltRight: 1, F8: 2 },
  })
}

test('only the restored session migrates legacy appearance, and each account retains its own changes', () => {
  const { prefs, selectAccountPrefs, updatePrefs } = preferenceFixture()
  assert.equal(prefs().palette, 'glacier-glass')
  selectAccountPrefs('A', true)
  assert.equal(prefs().theme, 'light')
  assert.equal(prefs().palette, '')
  assert.equal(prefs().petName, 'Comet')
  updatePrefs({ uiLanguage: 'ja-JP', ownerTitle: 'Captain', accent: '#aabbee', welcomeBack: true })
  selectAccountPrefs('')
  assert.equal(prefs().ownerTitle, '')
  selectAccountPrefs('B', true)
  assert.equal(prefs().palette, 'glacier-glass')
  assert.equal(prefs().petName, '')
  assert.equal(prefs().accent, '')
  assert.equal(prefs().uiLanguage, 'en-IN')
  assert.equal(prefs().lowEndMode, true)
  assert.equal(prefs().usageTelemetry, false)
  assert.equal(prefs().onboarded, false)
  assert.equal(prefs().welcomeBack, false)
  updatePrefs({ theme: 'system', uiLanguage: 'es-ES' })
  selectAccountPrefs('A')
  assert.equal(prefs().ownerTitle, 'Captain')
  assert.equal(prefs().uiLanguage, 'ja-JP')
  selectAccountPrefs('B')
  assert.equal(prefs().theme, 'system')
  assert.equal(prefs().uiLanguage, 'es-ES')
  const clean = preferenceFixture()
  clean.selectAccountPrefs('other')
  assert.equal(clean.prefs().petName, '')
  assert.equal(clean.prefs().onboarded, false)
})

test('a pending write from A cannot load its name, plan or language into B, including on a failed restore', async () => {
  let state
  const local = preferenceFixture()
  const writes = []
  const nothing = () => {}
  const request = async (method, path, body) => {
    if (path === '/api/cloud/session') return { ok: true }
    return new Promise(resolve => writes.push({ body, finish: (ok = true) => resolve({ ok: true, data: { ok } }) }))
  }
  const create = loadMain('accountLifecycle', 'createAccountLifecycle', {
    ...local, accountState: () => state, normalizePlan: p => p, currentPlan: () => state.user.profile.plan,
    cloudCredentials: () => null, defaultAccountShortcuts: () => ({}),
    stopSync: nothing, startSync: nothing, stopClipHistory: nothing, startClipHistory: nothing, clearShelf: nothing,
  })
  const engine = { state: { phase: 'starting' }, request, setWakeListener: nothing }
  const win = { show: nothing, focus: nothing, close: nothing, destroy: nothing, isDestroyed: () => false, removeAllListeners: nothing }
  const app = create({
    sidecar: engine, windows: {}, shouldCreateNotchWindow: () => false,
    createMain: () => win, createAuth: () => win, applyPrefs: nothing, broadcast: nothing, refreshTray: nothing,
    clearGuideAndPetTimers: nothing, stopLive: nothing, setActiveThreadId: nothing,
    lockController: { dispose: nothing }, chats: new Map(), voiceTurns: new Map(),
  })
  const tick = () => new Promise(resolve => setImmediate(resolve))
  app.onAccount(state = { phase: 'signedIn', user: { id: 'A', firstName: 'Maher', profile: { onboarded: true, plan: 'ultra' } } })
  engine.state.phase = 'ready'
  app.engineChanged()
  await tick()
  assert.equal(app.serviceState().phase, 'starting')
  assert.equal(writes[0].body.updates.OWNER_NAME, 'Maher')
  writes.shift().finish()
  await tick()
  const delayed = app.saveSettings({ OWNER_NAME: 'Old name', STT_LANGUAGE: 'ja-JP' })
  await tick()
  const queued = app.saveSettings({ OWNER_NAME: 'Stale' })
  app.onAccount(state = { phase: 'signedOut' })
  app.onAccount(state = { phase: 'signedIn', user: { id: 'B', firstName: 'Riya', profile: { onboarded: false, language: 'fr-FR', plan: 'free' } } })
  assert.equal(local.prefs().onboarded, false)
  assert.equal(app.serviceState().phase, 'starting')
  assert.equal(writes.length, 1)
  writes.shift().finish()
  await delayed
  assert.equal((await queued).ok, false)
  await tick()
  assert.equal(writes[0].body.updates.OWNER_NAME, 'Riya')
  assert.equal(writes[0].body.updates.ACCOUNT_PLAN, 'free')
  assert.equal(local.prefs().uiLanguage, 'fr-FR')
  writes.shift().finish(false)
  await tick()
  assert.equal(app.serviceState().phase, 'failed')
  assert.equal(await app.syncProfileFromLocal(true), null)
  app.engineChanged()
  await tick()
  writes.shift().finish()
  await tick()
  assert.equal(app.serviceState().phase, 'ready')
  const language = app.saveSettings({ STT_LANGUAGE: 'hi-IN' })
  await tick()
  writes.shift().finish()
  await language
  assert.equal(local.prefs().uiLanguage, 'hi-IN')
})

test('release acknowledgement survives a restart of the profile and stays out of another account', () => {
  const { selectAccountPrefs, prefs, updatePrefs } = preferenceFixture()
  selectAccountPrefs('first')
  updatePrefs({ seenReleases: ['2.4.6', '2.5.0', '2.5.0', 4, '', 'bad'] })
  selectAccountPrefs('')
  assert.deepEqual([...prefs().seenReleases], [])
  selectAccountPrefs('second')
  assert.deepEqual([...prefs().seenReleases], [])
  selectAccountPrefs('first')
  assert.deepEqual([...prefs().seenReleases], ['2.4.6', '2.5.0'])
})
