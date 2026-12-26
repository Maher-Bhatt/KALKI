import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'

function loadEngine(context) {
  const js = stripTypeScriptTypes(readFileSync(new URL('../src/renderer/src/audio/liveEngine.ts', import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  return runInNewContext(js + ';({ startLiveAudioAndScreen, stopLiveAudioAndScreen })', context)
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
