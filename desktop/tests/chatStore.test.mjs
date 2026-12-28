import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { create } from 'zustand'
import { runInNewContext } from 'node:vm'

// Exercise the real state transitions with deterministic IPC order, without opening Electron.
function chatHarness() {
  const src = readFileSync(new URL('../src/renderer/src/state/store.ts', import.meta.url), 'utf8')
  const js = stripTypeScriptTypes(src).replace(/^import .*$/gm, '').replace(/^export /gm, '')
  let serial = 0
  const pending = [], saves = [], sends = []
  const api = {
    post(path, req) {
      if (path.endsWith('/list')) return new Promise(resolve => pending.push(resolve))
      if (path.endsWith('/save')) saves.push(req.thread)
      return Promise.resolve({ ok: false })
    },
    chat: { start: async (_, options) => { sends.push(options); return true } },
  }
  const runtime = runInNewContext(js + '\n;({ useStore, onFrame, finish, restoreRecentConversations, saveThread, startStore })', {
    create, uid: prefix => prefix + ++serial, kalki: () => api,
  })
  const list = { ok: true, data: { threads: ['A','B'].map(id => ({ id, messages: [{role:'user', content:id, id}] })) } }
  return { ...runtime, state: runtime.useStore.getState, resolve: index => pending[index](list), saves, sends }
}

test('last thread selection wins over earlier requests and startup hydration', async () => {
  const { state, resolve, restoreRecentConversations } = chatHarness()
  const start = restoreRecentConversations()
  const a = state().loadThread('A')
  const b = state().loadThread('B')
  resolve(2); await b
  resolve(1); await a
  resolve(0); await start
  assert.equal(state().threadId, 'B')
})

test('a delayed thread cannot replace a fresh answer or redirect its save', async () => {
  const { state, resolve, onFrame, finish, saves } = chatHarness()
  const old = state().loadThread('B')
  state().newConversation()
  const target = state().threadId
  await state().send('Two plus three?', 'typed')
  const id = state().streamingId
  resolve(0); await old
  onFrame({ id, payload: { token: 'Five' } })
  finish(id, { id })
  assert.equal(saves[0].id, target)
  assert.equal(saves[0].messages.at(-1).content, 'Five')
})

for (const end of [{ error: 'disconnected' }, { stopped: true }]) {
  test('interrupted answers stay visible and out of future prompts ' + JSON.stringify(end), async () => {
    const { state, sends, saves, onFrame, finish } = chatHarness()
    await state().send('Count to four', 'typed')
    const id = state().streamingId
    onFrame({ id, payload: { token: 'one two' } })
    finish(id, { id, ...end })
    assert.equal(state().messages.at(-1).content, 'one two')
    assert.equal(saves[0].messages.at(-1).failed, true)
    await state().send('What next?', 'typed')
    assert.ok(!sends.at(-1).messages.some(m => m.content === 'one two'))
  })
}

test('a failed save can retry without sending a second prompt', async () => {
  const { state, finish, saveThread, sends, saves } = chatHarness()
  await state().send('Save this', 'typed')
  const id = state().streamingId
  finish(id, { id })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(state().saveErrorFor, state().threadId)
  await saveThread()
  assert.equal(saves.length, 2)
  assert.equal(saves[0].id, saves[1].id)
  assert.equal(sends.length, 1)
})

test('startStore tolerates companion window bridges without chat, sidecar, or activeThread.onChange', async () => {
  const src = readFileSync(new URL('../src/renderer/src/state/store.ts', import.meta.url), 'utf8')
  const js = stripTypeScriptTypes(src).replace(/^import .*$/gm, '').replace(/^export /gm, '')
  for (const [win, bridge] of [
    // Notch-like bridge without chat or activeThread.onChange
    ['notch', { sidecar: async () => ({ phase: 'starting' }), onSidecar: () => () => {}, events: { on: () => () => {} }, account: { onChange: () => () => {} }, activeThread: { get: async () => 't1' } }],
    // Pet-like bridge without sidecar, onSidecar, activeThread, or chat
    ['pet', { events: { on: () => () => {} }, account: { onChange: () => () => {} } }],
  ]) {
    const runtime = runInNewContext(js + '\n;({ startStore, useStore })', {
      create, uid: prefix => prefix + '1', kalki: () => bridge,
      document: { addEventListener: () => {}, hidden: false },
      location: { search: `?win=${win}` },
    })
    assert.doesNotThrow(() => runtime.startStore())
    await new Promise(resolve => setImmediate(resolve))
  }
})
