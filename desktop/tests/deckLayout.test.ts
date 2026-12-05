import assert from 'node:assert/strict'
import test from 'node:test'
import { DECK_COLS, deckHeight, packDeck } from '../src/renderer/src/notch/deckLayout.ts'

const full = (rows: ReturnType<typeof packDeck>) => rows.every((r) => r.reduce((n, t) => n + t.span, 0) === DECK_COLS)

test('the default deck packs into two full rows', () => {
  const rows = packDeck(['talk', 'music', 'focus', 'modes', 'next', 'pc'])
  assert.equal(rows.length, 2)
  assert.ok(full(rows))
})

test('a small tile fills an earlier gap and every row is full', () => {
  const rows = packDeck(['talk', 'music', 'toggles', 'shelf', 'pc', 'clipboard', 'focus'])
  assert.deepEqual(rows[0].map((t) => t.id), ['talk', 'music', 'focus'])
  assert.ok(full(rows))
})

test('the panel is only as tall as its rows', () => {
  assert.equal(deckHeight(['talk', 'music', 'focus', 'modes', 'next', 'pc'], 424), 52 + 2 * 84 + 6)
  assert.equal(deckHeight(['talk'], 424), 52 + 84)
  assert.equal(deckHeight(Array.from({ length: 12 }, (_, i) => `t${i}`), 200), 200)
})
