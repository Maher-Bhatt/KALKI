import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'

test('live screen capture survives status updates and drops late frames after sharing stops', async () => {
  const js = stripTypeScriptTypes(readFileSync(new URL('../src/renderer/src/audio/liveEngine.ts', import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  const pending = [], sent = []
  let timer = null, starts = 0
  const api = {
    live: { onAudio() {}, onClear() {}, sendScreen: value => sent.push(value) },
    bugs: { captureScreen: () => new Promise(resolve => pending.push(resolve)) },
  }
  const engine = runInNewContext(js + ';({ startLiveAudioAndScreen, stopLiveAudioAndScreen })', {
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
