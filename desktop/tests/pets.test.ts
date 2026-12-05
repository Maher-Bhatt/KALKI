import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyPetsPatch, cleanPets, petLimit, petsForPlan, rosterOf, skinAllowed } from '../src/shared/pets.ts'

const pet = (id: string, skin = 'classic') => ({ id, name: id.toUpperCase(), skin })

test('plan limits: Free 1, Pro 3, Ultra 6; unknown plans are Free', () => {
  assert.equal(petLimit('free'), 1)
  assert.equal(petLimit('pro'), 3)
  assert.equal(petLimit('ultra'), 6)
  assert.equal(petLimit('gold'), 1)
})

test('looks are gated by plan', () => {
  assert.equal(skinAllowed('classic', 'free'), true)
  assert.equal(skinAllowed('mint', 'free'), false)
  assert.equal(skinAllowed('mint', 'pro'), true)
  assert.equal(skinAllowed('onyx', 'pro'), false)
  assert.equal(skinAllowed('onyx', 'ultra'), true)
  assert.equal(skinAllowed('nope', 'ultra'), false)
})

test('a v2.0 profile becomes one pet named from petName', () => {
  assert.deepEqual(rosterOf(undefined, 'Sparky'), [{ id: 'bolt', name: 'Sparky', skin: 'classic' }])
  assert.deepEqual(rosterOf([], ''), [{ id: 'bolt', name: 'Bolt', skin: 'classic' }])
})

test('cleanPets drops bad ids, duplicates, empty names and unknown looks', () => {
  const out = cleanPets([pet('a'), pet('a'), { id: 'B!', name: 'x', skin: 'classic' }, { id: 'c', name: '  ', skin: 'mint' }, { id: 'd', name: '<D>', skin: 'zzz' }, 7])
  assert.deepEqual(out, [pet('a'), { id: 'd', name: 'D', skin: 'classic' }])
})

test('Free cannot add a second pet or a paid look', () => {
  const r = applyPetsPatch([pet('bolt')], [pet('bolt', 'mint'), pet('x')], undefined, 'bolt', 'free')
  assert.deepEqual(r.pets, [pet('bolt')])
  assert.equal(r.activePet, 'bolt')
})

test('Pro keeps three; the active pet must be one of them', () => {
  const r = applyPetsPatch([pet('bolt')], [pet('bolt'), pet('a', 'mint'), pet('b'), pet('c')], 'c', 'bolt', 'pro')
  assert.deepEqual(r.pets.map((p) => p.id), ['bolt', 'a', 'b'])
  assert.equal(r.pets[1].skin, 'mint')
  assert.equal(r.activePet, 'bolt')
})

test('a lapsed plan puts extra pets away and keeps their looks for later', () => {
  const stored = [pet('bolt', 'onyx'), pet('a', 'mint'), pet('b')]
  const shown = petsForPlan(stored, 'b', 'free')
  assert.deepEqual(shown.pets, [pet('bolt')])
  assert.equal(shown.active.id, 'bolt')
  // Renaming the one visible pet keeps the stored look and the put-away pets.
  const r = applyPetsPatch(stored, [{ id: 'bolt', name: 'Zed', skin: 'onyx' }], undefined, 'b', 'free')
  assert.deepEqual(r.pets, [{ id: 'bolt', name: 'Zed', skin: 'onyx' }, pet('a', 'mint'), pet('b')])
  assert.equal(r.activePet, 'bolt')
  // Back on Ultra, everything returns.
  assert.equal(petsForPlan(r.pets, 'b', 'ultra').active.id, 'b')
})

test('removing every pet leaves the default one', () => {
  const r = applyPetsPatch([pet('a')], [], undefined, 'a', 'pro')
  assert.deepEqual(r.pets, [{ id: 'bolt', name: 'Bolt', skin: 'classic' }])
  assert.equal(r.activePet, 'bolt')
})
