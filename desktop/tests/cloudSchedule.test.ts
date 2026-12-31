import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coalescePlanReads, syncDelay } from '../src/main/cloudSchedule.ts'

test('main and notch share a read without sharing data across login changes', async () => {
  let calls = 0
  let now = 0
  const load = coalescePlanReads(async () => ({ ok: true, id: ++calls }), () => now)
  const account = {}
  const main = load(account)
  now = 6000
  const notch = load(account)
  assert.equal(main, notch)
  assert.equal((await main).id, 1)
  assert.equal((await load(account)).id, 1)
  assert.equal((await load({})).id, 2)
  now += 5001
  assert.equal((await load(account)).id, 3)
})

test('failed and rejected reads can be retried', async () => {
  let n = 0
  const load = coalescePlanReads(async () => {
    if (++n === 1) throw new Error('offline')
    return { ok: n > 2 }
  })
  const account = {}
  await assert.rejects(load(account))
  assert.equal((await load(account)).ok, false)
  assert.equal((await load(account)).ok, true)
})

test('idle sync backs off after empty passes and resets on activity', () => {
  assert.deepEqual([1,2,3,4,0].map(n => syncDelay(n) / 60000), [5,15,30,30,5])
  let at = 0
  const times: number[] = []
  for (let pass = 1; at <= 90; pass++) {
    times.push(at)
    at += syncDelay(pass) / 60000
  }
  assert.deepEqual(times.filter(t => t >= 30), [50,80])
})
