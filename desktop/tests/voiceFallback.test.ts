import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

test('voice transport cancels fallback and preserves the local failure flag on both paths', async (t) => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === 'electron') return {
        shortCircuit: true, url: 'data:text/javascript,export const app={getAppPath:()=>"/fixture"}',
      }
      return next(name, context)
    },
  })
  t.after(() => hooks.deregister())
  const { Sidecar } = await import('../src/main/sidecar.ts')
  const service = new Sidecar()
  Object.assign(service, { token: 'fixture', state: { phase: 'ready', port: 1234 } })
  const original = globalThis.WebSocket
  let socket: EventTarget
  const sends: string[] = []
  class FakeSocket extends EventTarget {
    constructor() { super(); socket = this }
    send(text: string) { sends.push(text) }
    close() {}
  }
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket
  t.after(() => { globalThis.WebSocket = original })
  const failure = { reply: 'Unable to change volume', source: 'local', commandFailed: true }
  const signals: AbortSignal[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    signals.push(init.signal!)
    assert.equal(JSON.parse(String(init.body)).localOnly, true)
    return Response.json(failure)
  })
  const start = (signal?: AbortSignal) => service.voiceTurn({ localOnly: true }, () => {}, signal)
  const ready = () => socket.dispatchEvent(new MessageEvent('message', { data: '{"type":"ready"}' }))
  const fail = () => socket.dispatchEvent(new Event('error'))

  const before = new AbortController()
  const cancelled = start(before.signal)
  fail()
  before.abort()
  ready()
  assert.equal((await cancelled).error, 'cancelled')
  assert.equal(signals.length, 0)
  assert.deepEqual(sends, [])

  const during = new AbortController()
  const pending = start(during.signal)
  fail()
  await Promise.resolve()
  during.abort()
  assert.equal((await pending).error, 'cancelled')
  assert.equal(signals[0].aborted, true)

  const http = start()
  fail()
  assert.deepEqual(await http, { ok: true, ...failure })
  const stream = start()
  ready()
  socket!.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'done', data: failure }) }))
  assert.deepEqual(await stream, { ok: true, ...failure })
  assert.equal(signals.length, 2)
})
