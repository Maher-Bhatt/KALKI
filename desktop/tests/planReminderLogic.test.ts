import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanBillingInfo, dueReminder, pruneShown, type BillingInfo } from '../src/main/planReminderLogic.ts'

const H = 3_600_000
const D = 24 * H
const NOW = Date.UTC(2026, 11, 6, 6)
const none = new Set<string>()

const ending = (left: number, extra: Partial<BillingInfo> = {}): BillingInfo => ({ plan: 'pro', status: 'cancelled', until: NOW + left, ...extra })

test('a renewing plan is never nagged', () => {
  assert.equal(dueReminder({ plan: 'pro', status: 'active', until: NOW + H }, NOW, none), null)
  assert.equal(dueReminder(null, NOW, none), null)
})

test('an ending plan gets 3-day, 1-day, today and ended reminders, each once', () => {
  assert.equal(dueReminder(ending(5 * D), NOW, none), null)
  const r3 = dueReminder(ending(2.5 * D), NOW, none)
  assert.match(r3!.title, /ends in 3 days/)
  assert.equal(dueReminder(ending(2.5 * D), NOW, new Set([r3!.key])), null, 'not shown twice')
  assert.match(dueReminder(ending(20 * H), NOW, none)!.title, /ends tomorrow/)
  assert.match(dueReminder(ending(3 * H), NOW, none)!.title, /ends today/)
  assert.match(dueReminder(ending(-H), NOW, none)!.title, /has ended/)
  assert.equal(dueReminder(ending(-5 * D), NOW, none), null, 'long ended: quiet')
})

test('a gift says gifted', () => {
  assert.match(dueReminder(ending(20 * H, { provider: 'manual' }), NOW, none)!.title, /gifted KALKI Pro ends tomorrow/)
})

test('a failing renewal reminds at most once a day', () => {
  const b: BillingInfo = { plan: 'ultra', status: 'pending', until: NOW - H }
  const r = dueReminder(b, NOW, none)!
  assert.match(r.title, /Ultra payment/)
  assert.equal(dueReminder(b, NOW + 2 * H, new Set([r.key])), null)
  assert.ok(dueReminder(b, NOW + D, new Set([r.key])), 'next day again')
})

test('a trial mentions 3-day trial wording', () => {
  assert.match(dueReminder(ending(20 * H, { plan: 'ultra', provider: 'trial' }), NOW, none)!.title, /3-day KALKI Ultra trial ends tomorrow/)
  assert.match(dueReminder(ending(-H, { plan: 'ultra', provider: 'trial' }), NOW, none)!.title, /trial has ended/)
})

test('cleanBillingInfo and pruneShown', () => {
  assert.equal(cleanBillingInfo({ plan: 'free', status: 'active', until: 1 }), null)
  assert.deepEqual(cleanBillingInfo({ plan: 'pro', status: 'cancelled', until: 5, provider: 'manual' }), { plan: 'pro', status: 'cancelled', until: 5, provider: 'manual' })
  assert.deepEqual(cleanBillingInfo({ plan: 'ultra', status: 'cancelled', until: 5, provider: 'trial' }), { plan: 'ultra', status: 'cancelled', until: 5, provider: 'trial' })
  assert.deepEqual(pruneShown([`3d:${NOW}`, `ended:${NOW - 60 * D}`], NOW), [`3d:${NOW}`])
})
