import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOUR, clampStop, shouldOfferTour } from '../src/renderer/src/lib/appTour.ts'

test('every stop is a different page with short, filled-in copy', () => {
  assert.ok(TOUR.length >= 8 && TOUR.length <= 14)
  assert.equal(new Set(TOUR.map((s) => s.page)).size, TOUR.length)
  for (const s of TOUR) {
    assert.ok(s.title && s.body && s.say, s.page)
    assert.ok(s.pill.length <= 60, `pill too long: ${s.pill}`)
    assert.ok(s.say.length <= 160, `line too long to say: ${s.page}`)
  }
  assert.equal(TOUR[0].page, 'home')
  assert.equal(TOUR[TOUR.length - 1].page, 'settings')
})

test('stops clamp at both ends', () => {
  assert.equal(clampStop(-1), 0)
  assert.equal(clampStop(99), TOUR.length - 1)
  assert.equal(clampStop(Number.NaN), 0)
})

test('offered once, after onboarding and the notch tour', () => {
  assert.equal(shouldOfferTour({ onboarded: true, tourDone: true }), true)
  assert.equal(shouldOfferTour({ onboarded: true, tourDone: false }), false)
  assert.equal(shouldOfferTour({ onboarded: false, tourDone: true }), false)
  assert.equal(shouldOfferTour({ onboarded: true, tourDone: true, appTourDone: true }), false)
  assert.equal(shouldOfferTour(null), false)
})
