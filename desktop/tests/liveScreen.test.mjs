import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'

function loadEngine(context) {
  const mic = stripTypeScriptTypes(readFileSync(new URL('../src/renderer/src/audio/microphone.ts', import.meta.url), 'utf8'))
    .replace(/^export /gm, '')
  const js = stripTypeScriptTypes(readFileSync(new URL('../src/renderer/src/audio/liveEngine.ts', import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  return runInNewContext(mic + '\n' + js + ';({ startLiveAudioAndScreen, stopLiveAudioAndScreen, openMicStream, micError })', context)
}

test('live screen capture survives status updates and drops late frames after sharing stops', async () => {
  const pending = [], sent = []
  let timer = null, starts = 0
  const api = {
    live: { onAudio() {}, onClear() {}, sendScreen: value => sent.push(value) },
    bugs: { captureScreen: () => new Promise(resolve => pending.push(resolve)) },
  }
  const engine = loadEngine({
    kalki: () => api,
    setInterval: fn => { starts++; timer = fn; return 1 },
    clearInterval: () => { timer = null },
  })
  const share = screen => engine.startLiveAudioAndScreen({ mic: false, screen })
  const complete = async value => {
    pending.shift()({ ok: true, dataUrl: 'data:image/jpeg;base64,' + value })
    await new Promise(resolve => setImmediate(resolve))
  }
  await share(false)
  assert.equal(timer, null)
  await share(true)
  await share(true)
  assert.equal(starts, 1)
  timer()
  await share(false)
  assert.equal(timer, null)
  await share(true)
  await complete('stale')
  timer()
  await complete('fresh')
  timer()
  engine.stopLiveAudioAndScreen()
  await complete('stopped')
  assert.equal(timer, null)
  assert.deepEqual(sent, ['fresh'])
})

test('turning sharing off while audio settings load keeps the screen off', async () => {
  let resolvePrefs, timer
  const engine = loadEngine({
    kalki: () => ({ prefs: { get: () => new Promise(resolve => { resolvePrefs = resolve }) } }),
    setInterval(fn) { timer = fn; return 1 }, clearInterval() { timer = undefined },
  })
  const starting = engine.startLiveAudioAndScreen({ mic: false, screen: true })
  await engine.startLiveAudioAndScreen({ mic: false, screen: false })
  resolvePrefs({})
  await starting
  assert.equal(timer, undefined)
})

test('turning the mic off during device selection discards a late device and never retries', async () => {
  for (const denied of [true, false]) {
    let resolveMic, rejectMic, calls = 0, stopped = 0
    const engine = loadEngine({
      DOMException,
      kalki: () => ({ prefs: { get: async () => ({ inputDeviceId: 'headset' }) } }),
      navigator: { mediaDevices: { getUserMedia() {
        calls++
        return new Promise((resolve, reject) => { resolveMic = resolve; rejectMic = reject })
      } } },
    })
    const start = engine.startLiveAudioAndScreen({ mic: true, screen: false })
    await new Promise(resolve => setImmediate(resolve))
    await engine.startLiveAudioAndScreen({ mic: false, screen: false })
    if (denied) rejectMic(new DOMException('device gone', 'NotFoundError'))
    else resolveMic({ getTracks: () => [{ stop() { stopped++ } }] })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(calls, 1)
    await start
    assert.equal(stopped, denied ? 0 : 1)
  }
})

test('nativeScreen skips Electron desktopCapturer interval to avoid cursor lag', async () => {
  let timerStarts = 0
  let captureCalls = 0
  const engine = loadEngine({
    kalki: () => ({
      live: { onAudio() {}, onClear() {}, sendScreen() {} },
      bugs: { captureScreen: async () => { captureCalls++; return { ok: true, dataUrl: '' } } },
    }),
    setInterval() { timerStarts++; return 1 },
    clearInterval() {},
  })
  await engine.startLiveAudioAndScreen({ mic: false, screen: true, nativeScreen: true })
  assert.equal(timerStarts, 0)
  assert.equal(captureCalls, 0)
  engine.stopLiveAudioAndScreen()
})

test('voice setup falls back from a disconnected headset but respects an OS permission denial', async () => {
  const calls = []
  let failure = 'NotFoundError'
  const engine = loadEngine({ navigator: { mediaDevices: { async getUserMedia({ audio }) {
    calls.push(audio)
    if (audio.deviceId) throw new DOMException('unavailable', failure)
    return 'default input'
  } } } })
  assert.equal(await engine.openMicStream('missing', 16000), 'default input')
  assert.equal(calls[0].deviceId.exact, 'missing')
  assert.equal(calls[1].deviceId, undefined)
  assert.equal(calls[1].sampleRate, 16000)
  failure = 'NotAllowedError'
  await assert.rejects(engine.openMicStream('headset'), { name: failure })
  assert.equal(calls.length, 3)
  assert.match(engine.micError({ name: failure }), /privacy settings/)
  assert.match(engine.micError({ name: 'NotReadableError' }), /busy/)
})

test('switching microphones during startup releases both late streams after stop', async () => {
  const pending = []
  const tick = () => new Promise(resolve => setImmediate(resolve))
  let changed
  let id = 'old'
  const engine = loadEngine({
    DOMException,
    kalki: () => ({ prefs: {
      get: async () => ({ inputDeviceId: id }),
      onChange(fn) { changed = fn; return () => {} },
    } }),
    navigator: { mediaDevices: {
      getUserMedia: ({ audio }) => new Promise(resolve => pending.push({ device: audio.deviceId.exact, resolve })),
    } },
  })
  const first = engine.startLiveAudioAndScreen({ mic: true, screen: false })
  await tick()
  id = 'new'
  changed({ inputDeviceId: id })
  await tick()
  assert.deepEqual(pending.map(x => x.device), ['old', 'new'])
  engine.stopLiveAudioAndScreen()
  let stopped = 0
  for (const item of pending) item.resolve({ getTracks: () => [{ stop() { stopped++ } }] })
  await first
  await tick()
  assert.equal(stopped, 2)
})

function voiceHarness() {
  const source = stripTypeScriptTypes(readFileSync(new URL('../src/renderer/src/audio/voiceEngine.ts', import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  const track = { stopped: 0, stop() { this.stopped++ }, addEventListener() {} }
  let live, ready
  const reports = []
  const voice = { report: state => reports.push(state), onPttDown() {}, onPttUp() {}, onToggle() {} }
  const api = {
    voice, prefs: { get: async () => ({}), onChange() {} },
    live: { onState(fn) { live = fn }, getState: async () => ({ ok: true, data: { active: false } }) },
  }
  const node = { connect() {}, disconnect() {}, gain: {}, port: {} }
  const engine = runInNewContext(source + ';({ startVoiceEngine, startListening, stopListening, voiceState })', {
    kalki: () => api, IDLE_VOICE: { phase: 'idle' }, performance, play() {},
    setTimeout: () => 1, clearTimeout() {}, URL, document: { baseURI: 'https://test.invalid/' },
    AudioContext: class {
      sampleRate = 16000
      audioWorklet = { addModule: async () => {} }
      createGain() { return node }
      createMediaStreamSource() { return node }
      async close() {}
    },
    AudioWorkletNode: class { constructor() { return node } },
    openMicStream: () => new Promise(resolve => {
      ready = () => resolve({ getTracks: () => [track], getAudioTracks: () => [track] })
    }),
  })
  engine.startVoiceEngine()
  return { engine, reports, track, ready: () => ready(), activate: () => live({ active: true }) }
}

test('a short Talk press during cold start releases the late input and explains how to retry', async () => {
  const { engine, ready, track } = voiceHarness()
  const start = engine.startListening()
  await new Promise(resolve => setImmediate(resolve))
  const stop = engine.stopListening()
  ready()
  await Promise.all([start, stop])
  assert.equal(track.stopped, 1)
  assert.match(engine.voiceState().error, /hold your Talk shortcut/i)
})

test('starting Live releases push-to-talk during and after warmup without submitting audio', async () => {
  for (const pending of [true, false]) {
    const { engine, ready, track, activate, reports } = voiceHarness()
    const start = engine.startListening()
    await new Promise(resolve => setImmediate(resolve))
    if (pending) activate()
    ready()
    await start
    if (!pending) {
      assert.equal(engine.voiceState().phase, 'listening')
      activate()
    }
    await engine.stopListening()
    assert.equal(track.stopped, 1)
    assert.equal(engine.voiceState().phase, 'idle')
    assert.ok(reports.every(report => ['idle', 'listening'].includes(report.phase)))
  }
})
