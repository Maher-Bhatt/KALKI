import { accessWindow } from '../src/shared/accessWindow.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { featuresOf, hasPlan, nextPlan, normalizePlan, PLAN_LABEL, resolvePlan } from '../src/shared/entitlement.ts'

test('unknown or missing plans are Free, never paid', () => {
  for (const raw of [undefined, null, '', 'premium', 3, {}]) assert.equal(normalizePlan(raw), 'free')
  assert.equal(normalizePlan('PRO '), 'pro')
  assert.equal(normalizePlan('Ultra'), 'ultra')
})

test('Ultra includes Pro (the v2.0 sidebar showed Ultra as Free)', () => {
  assert.equal(hasPlan('ultra', 'pro'), true)
  assert.equal(hasPlan('ultra', 'ultra'), true)
  assert.equal(hasPlan('pro', 'ultra'), false)
  assert.equal(hasPlan('free', 'pro'), false)
  assert.equal(PLAN_LABEL[normalizePlan('ultra')], 'Ultra')
})

test('upgrade offers stop at Ultra', () => {
  assert.equal(nextPlan('free'), 'pro')
  assert.equal(nextPlan('pro'), 'ultra')
  assert.equal(nextPlan('ultra'), null)
})

test('features grow with the plan', () => {
  assert.ok(featuresOf('ultra').dailyMessages > featuresOf('pro').dailyMessages)
  assert.ok(featuresOf('pro').pets > featuresOf('free').pets)
  assert.equal(featuresOf('garbage').premiumVoices, false)
})

test('resolvePlan takes the fresher server answer', () => {
  assert.equal(resolvePlan({ account: 'free', accountAt: 1, quota: 'ultra', quotaAt: 2 }), 'ultra')
  assert.equal(resolvePlan({ account: 'ultra', accountAt: 3, quota: 'free', quotaAt: 2 }), 'ultra')
  assert.equal(resolvePlan({ account: 'pro' }), 'pro')
  assert.equal(resolvePlan({ quota: 'ultra' }), 'ultra')
  assert.equal(resolvePlan({}), 'free')
})

test('a cached Ultra account loses temporary access exactly at expiry', () => {
  assert.equal(accessWindow('ultra', 20, 19), 'ultra')
  for (const end of [undefined, NaN, Infinity, 19, 20]) assert.equal(accessWindow('ultra', end, 20), 'free')
  assert.equal(accessWindow('free', 30, 20), 'free')
})
