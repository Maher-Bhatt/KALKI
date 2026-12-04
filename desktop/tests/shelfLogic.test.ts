import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SHELF_MAX, mergeShelf, type PathInfo } from '../src/main/shelfLogic.ts'

const root = process.platform === 'win32' ? 'C:\\shelf\\' :'/shelf/'
const exists = (p: string): PathInfo | null => (p.includes('missing') ? null : { size: 5, isDir: p.endsWith('dir') })

test('only absolute paths that exist get on the shelf', () => {
  const out = mergeShelf([], [`${root}a.txt`, 'relative.txt', `${root}missing.txt`, 42, '', `${root}x\0y`], exists, 1)
  assert.deepEqual(out.map((i) => i.name), ['a.txt'])
  assert.equal(mergeShelf(out, 'not an array', exists), out)
})

test('a file dropped again moves to the top instead of duplicating', () => {
  let s = mergeShelf([], [`${root}a.txt`, `${root}b.txt`, `${root}a.txt`], exists, 1)
  assert.deepEqual(s.map((i) => i.name), ['a.txt', 'b.txt'])
  s = mergeShelf(s, [`${root}b.txt`], exists, 2)
  assert.deepEqual(s.map((i) => i.name), ['b.txt', 'a.txt'])
  assert.equal(mergeShelf([], [`${root}some.dir`], exists)[0].isDir, true)
})

test('the shelf keeps at most SHELF_MAX items', () => {
  const many = Array.from({ length: SHELF_MAX + 5 }, (_, i) => `${root}f${i}.txt`)
  let s = mergeShelf([], many.slice(0, 8), exists)
  s = mergeShelf(s, many.slice(8), exists)
  assert.equal(s.length, SHELF_MAX)
  assert.equal(s[0].name, 'f8.txt')
})
