import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CLIP_MAX, CLIP_TEXT_MAX, pushClip, type ClipEntry } from '../src/main/clipLogic.ts'

test('newest copy goes first and a repeat moves up instead of duplicating', () => {
  let list: ClipEntry[] = []
  list = pushClip(list, 'alpha', 1)
  list = pushClip(list, 'beta', 2)
  list = pushClip(list, 'alpha', 3)
  assert.deepEqual(list.map((e) => e.text), ['alpha', 'beta'])
})

test('blank copies are ignored and text is trimmed and capped', () => {
  assert.deepEqual(pushClip([], '   \r\n  '), [])
  const long = pushClip([], `  ${'x'.repeat(CLIP_TEXT_MAX + 50)}  `)
  assert.equal(long[0].text.length, CLIP_TEXT_MAX)
  assert.equal(pushClip([], 'a\r\nb')[0].text, 'a\nb')
})

test('only the last CLIP_MAX copies are kept', () => {
  let list: ClipEntry[] = []
  for (let i = 0; i < CLIP_MAX + 5; i++) list = pushClip(list, `copy ${i}`, i)
  assert.equal(list.length, CLIP_MAX)
  assert.equal(list[0].text, `copy ${CLIP_MAX + 4}`)
})
