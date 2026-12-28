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

import { readFileSync } from 'node:fs'
import { needsShortcut, releaseContent, sameKey, shouldShowRelease } from '../src/renderer/src/lib/releaseGuide.ts'

test('new accounts and upgrades see the installed version once, independent of updater channel', () => {
  assert.equal(shouldShowRelease(null, '2.5.0'), false)
  assert.equal(shouldShowRelease({ onboarded: false }, '2.5.0'), false)
  assert.equal(shouldShowRelease({ onboarded: true }, ''), false)
  assert.equal(shouldShowRelease({ onboarded: true }, '2.5.0'), true)
  const returning = { onboarded: true, seenReleases: ['2.4.6', '2.5.0'] }
  assert.equal(shouldShowRelease(returning, '2.5.0'), false)
  assert.equal(shouldShowRelease(returning, '2.5.1'), true)
  assert.equal(shouldShowRelease(returning, '2.4.6'), false)
})

test('the shipping version has bundled previews, including when no updater notes were saved', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const { cards, notes } = releaseContent(version, { version: '0.0.1', notes: 'Old release' })
  assert.equal(notes, '')
  assert.ok(cards.length > 0, 'Add the release highlights to lib/releaseGuide.ts before packaging')
  assert.equal(new Set(cards.map(c => c.icon)).size, cards.length)
  for (const card of cards) {
    assert.ok(card.title.trim() && card.hint.trim())
    if (card.page === 'settings') assert.ok(card.tab)
  }
  assert.deepEqual(releaseContent('9.9.9', { version: '9.9.9', notes: ' New release ' }), { cards: [], notes: 'New release' })
})

test('2.5.1 release guide covers the visible music, Notch, Copilot, Shield and pet updates', () => {
  const cards = releaseContent('2.5.1').cards
  assert.equal(cards.length, 5)
  assert.deepEqual(new Set(cards.map((card) => card.icon)), new Set(['music', 'notch', 'copilot', 'privacy', 'bolt']))
})

test('absent and conflicting keys prompt assignment, unavailable hardware and separate buttons do not', () => {
  const key = { kind: 'key', code: 8, label: 'F8' } as const
  const mouse = { kind: 'mouse', code: 8, label: 'Mouse 8' } as const
  assert.equal(needsShortcut({ talkKey: null, copilotKey: key }), true)
  assert.equal(needsShortcut({ talkKey: key }), true)
  assert.equal(needsShortcut({ talkKey: key, copilotKey: key }), true)
  assert.equal(needsShortcut({ talkKey: null, hotkeyAvailable: false }), false)
  assert.equal(needsShortcut({ talkKey: key, copilotKey: mouse }), false)
  assert.equal(sameKey(key, { ...key, label: 'different label' }), true)
})
