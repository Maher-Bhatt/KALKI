import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyPetsPatch, cleanPets, defaultOutfit, outfitOf, petLimit, petsForPlan, rosterOf, speciesAllowed } from '../src/shared/pets.ts'

const pet = (id: string, species = 'bolt') => ({ id, name: id.toUpperCase(), species })

test('plan limits: Free 1, Pro 3, Ultra 6; unknown plans are Free', () => {
  assert.equal(petLimit('free'), 1)
  assert.equal(petLimit('pro'), 3)
  assert.equal(petLimit('ultra'), 6)
  assert.equal(petLimit('gold'), 1)
})

test('animals are gated by plan: Bolt free, cat and dog Pro, fox bunny panda Ultra', () => {
  assert.equal(speciesAllowed('bolt', 'free'), true)
  assert.equal(speciesAllowed('cat', 'free'), false)
  assert.equal(speciesAllowed('dog', 'pro'), true)
  assert.equal(speciesAllowed('fox', 'pro'), false)
  assert.equal(speciesAllowed('panda', 'ultra'), true)
  assert.equal(speciesAllowed('dragon', 'ultra'), false)
})

test('a v2.0 profile becomes one pet named from petName', () => {
  assert.deepEqual(rosterOf(undefined, 'Sparky'), [{ id: 'bolt', name: 'Sparky', species: 'bolt' }])
  assert.deepEqual(rosterOf([], ''), [{ id: 'bolt', name: 'Bolt', species: 'bolt' }])
})

test('cleanPets drops bad ids, duplicates, empty names and unknown looks', () => {
  const out = cleanPets([pet('a'), pet('a'), { id: 'B!', name: 'x', species: 'bolt' }, { id: 'c', name: '  ', species: 'cat' }, { id: 'd', name: '<D>', species: 'zzz' }, 7])
  assert.deepEqual(out, [pet('a'), { id: 'd', name: 'D', species: 'bolt' }])
})

test('Free cannot add a second pet or a paid look', () => {
  const r = applyPetsPatch([pet('bolt')], [pet('bolt', 'cat'), pet('x')], undefined, 'bolt', 'free')
  assert.deepEqual(r.pets, [pet('bolt')])
  assert.equal(r.activePet, 'bolt')
})

test('Pro keeps three; the active pet must be one of them', () => {
  const r = applyPetsPatch([pet('bolt')], [pet('bolt'), pet('a', 'cat'), pet('b'), pet('c')], 'c', 'bolt', 'pro')
  assert.deepEqual(r.pets.map((p) => p.id), ['bolt', 'a', 'b'])
  assert.equal(r.pets[1].species, 'cat')
  assert.equal(r.activePet, 'bolt')
})

test('a lapsed plan puts extra pets away and keeps their looks for later', () => {
  const stored = [pet('bolt', 'fox'), pet('a', 'cat'), pet('b')]
  const shown = petsForPlan(stored, 'b', 'free')
  assert.deepEqual(shown.pets, [pet('bolt')])
  assert.equal(shown.active.id, 'bolt')
  // Renaming the one visible pet keeps the stored look and the put-away pets.
  const r = applyPetsPatch(stored, [{ id: 'bolt', name: 'Zed', species: 'fox' }], undefined, 'b', 'free')
  assert.deepEqual(r.pets, [{ id: 'bolt', name: 'Zed', species: 'fox' }, pet('a', 'cat'), pet('b')])
  assert.equal(r.activePet, 'bolt')
  // Back on Ultra, everything returns.
  assert.equal(petsForPlan(r.pets, 'b', 'ultra').active.id, 'b')
})

test('removing every pet leaves the default one', () => {
  const r = applyPetsPatch([pet('a')], [], undefined, 'a', 'pro')
  assert.deepEqual(r.pets, [{ id: 'bolt', name: 'Bolt', species: 'bolt' }])
  assert.equal(r.activePet, 'bolt')
})

test('pets without an outfit wear their species default', () => {
  assert.deepEqual(outfitOf({ species: 'cat' }), defaultOutfit('cat'))
  assert.equal(defaultOutfit('cat').goggles, true)
  assert.notEqual(defaultOutfit('cat').hoodie, 'none')
})

test('outfits survive cleaning and bad hoodie colours become none', () => {
  const out = cleanPets([{ id: 'a', name: 'A', species: 'dog', outfit: { hoodie: 'crimson', goggles: false, watch: true, kicks: 'yes' } },
    { id: 'b', name: 'B', species: 'cat', outfit: { hoodie: '<script>' } }])
  assert.deepEqual(out[0].outfit, { hoodie: 'crimson', goggles: false, watch: true, kicks: false })
  assert.equal(out[1].outfit?.hoodie, 'none')
})

test('a pets patch keeps the chosen outfit', () => {
  const r = applyPetsPatch([pet('bolt')], [{ ...pet('bolt'), outfit: { hoodie: 'sky', goggles: true, watch: false, kicks: true } }], undefined, 'bolt', 'free')
  assert.equal(r.pets[0].outfit?.hoodie, 'sky')
})

test('Marketplace collectible pets & outfits unlock on Free plan and revoke cleanly when removed', () => {
  assert.equal(speciesAllowed('nova', 'free'), false)
  assert.equal(speciesAllowed('nova', 'free', ['pet-astronaut-nova']), true)
  assert.equal(petLimit('free', ['pet-astronaut-nova']), 2)

  const added = applyPetsPatch(
    [pet('bolt')],
    [pet('bolt'), pet('mkt-nova', 'nova')],
    'mkt-nova',
    'bolt',
    'free',
    ['pet-astronaut-nova'],
  )
  assert.equal(added.pets.length, 2)
  assert.equal(added.pets[1].species, 'nova')
  assert.equal(added.activePet, 'mkt-nova')

  // Refunding / revoking puts Nova away and returns cleanly to Bolt without crash
  const revoked = petsForPlan(added.pets, added.activePet, 'free', [])
  assert.equal(revoked.pets.length, 1)
  assert.equal(revoked.active.id, 'bolt')
})

test('26 collectible Marketplace pets are defined with distinct silhouettes and unlock cleanly', async () => {
  const { MARKETPLACE_PET_SPECIES } = await import('../src/shared/pets.ts')
  assert.equal(MARKETPLACE_PET_SPECIES.length, 26)
  const skus = MARKETPLACE_PET_SPECIES.map((s) => s.skuId!).filter(Boolean)
  assert.equal(petLimit('free', skus), 27)
  assert.equal(speciesAllowed('stark', 'free', ['pet-iron-mk85']), true)
  assert.equal(speciesAllowed('pika', 'free', ['pet-volt-pika']), true)
})

test('every marketplace companion has a distinct idle gesture and Bolt stays untouched',async()=>{
  const {signaturePose}=await import('../src/shared/companionMotion.ts')
  const {MARKETPLACE_PET_SPECIES}=await import('../src/shared/pets.ts')
  const motions=MARKETPLACE_PET_SPECIES.map(pet=>{
    const first=signaturePose(pet.id,.1)
    const next=signaturePose(pet.id,.65)
    assert.notDeepEqual(first,next,pet.id)
    return JSON.stringify([first,next])
  })
  assert.equal(new Set(motions).size,26)
  assert.deepEqual(signaturePose('bolt',1),{})
})

test('all 32 rigs have distinct idle movement, bounded joints and natural blinks', async () => {
  const { idleGesture, blinkHeight, dancePhase } = await import('../src/shared/companionMotion.ts')
  const { ALL_PET_SPECIES } = await import('../src/shared/pets.ts')
  const gestures = new Set<string>()
  for (const pet of ALL_PET_SPECIES) {
    const cycle = Array.from({ length: 150 }, (_, i) => idleGesture(pet.id, i / 10))
    gestures.add(JSON.stringify(cycle))
    assert.ok(cycle.every(frame => Object.values(frame).every(v => Number.isFinite(v) && Math.abs(v) < 180)), pet.id)
    assert.notDeepEqual(cycle[0], cycle[5])
  }
  assert.equal(gestures.size, ALL_PET_SPECIES.length)
  assert.equal(blinkHeight(0), 1)
  assert.ok(blinkHeight(70) < blinkHeight(32))
  assert.equal(blinkHeight(190), 1)
  for (const bpm of [72, 96, 120, 150]) {
    assert.ok(Math.abs(dancePhase(60 / bpm, bpm) - Math.PI) < 0.00001)
  }
})
