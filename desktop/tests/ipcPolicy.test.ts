import test from 'node:test'
import assert from 'node:assert/strict'
import { permitsChannel, permitsRoute } from '../src/main/ipcPolicy.ts'

test('restrict desktop permissions to registered window roles', () => {
  for (const role of ['pointer', 'glitch', 'auth', 'pet', 'notch', null] as const) {
    assert.equal(permitsChannel(role, 'kalki:live:start'), false)
    assert.equal(permitsChannel(role, 'kalki:settings:save'), false)
    assert.equal(permitsRoute(role, 'POST', '/api/settings/save'), false)
    assert.equal(permitsRoute(role, 'POST', '/api/chat'), false)
  }
  for (const route of ['live/start', 'guide/start', 'system/lock_workstation', 'unlisted']) {
    assert.equal(permitsRoute('main', 'POST', '/api/' + route), false)
  }
  assert.equal(permitsRoute('main', 'POST', '/api/settings/save'), true)
  assert.equal(permitsRoute('notch', 'GET', '/api/media/now_json'), true)
  assert.equal(permitsRoute('notch', 'POST', '/api/media/now_json'), false)
  assert.equal(permitsRoute('pet', 'POST', '/api/pet/react'), true)
  assert.equal(permitsRoute('pet', 'GET', '/api/plan/status'), true)
  assert.equal(permitsChannel('pet', 'kalki:account'), true)
  assert.equal(permitsChannel('pet', 'kalki:account:signOut'), false)
  assert.equal(permitsChannel('auth', 'kalki:account:signIn'), true)
  assert.equal(permitsChannel('notch', 'kalki:voice:ask'), true)
  assert.equal(permitsChannel('notch', 'kalki:thread:getActive'), true)
  assert.equal(permitsChannel('notch', 'kalki:live:text'), true)
  assert.equal(permitsChannel('pointer', 'kalki:guide:getState'), true)
})
