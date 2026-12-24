import assert from 'node:assert/strict'
import test from 'node:test'
import { LANGUAGES, MEET_STAGES, OB_COPY } from '../src/renderer/src/components/onboarding/onboardingCopy.ts'

test('OB_COPY covers all 8 onboarding languages with complete keys and zero English fallbacks', () => {
  const expectedCodes = ['en', 'hi-Latn', 'hi-IN', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'nl-NL']
  assert.deepEqual(Object.keys(OB_COPY).sort(), [...expectedCodes].sort())
  assert.equal(LANGUAGES.length, 8)
  assert.equal(MEET_STAGES.includes('copilot'), true)

  const en = OB_COPY.en
  const enLines = en.lines('Maher', 'Mouse 5', 'F8')

  for (const code of expectedCodes) {
    const c = OB_COPY[code]
    assert.ok(c.lookTitle.trim().length > 0, `${code}.lookTitle missing`)
    assert.ok(c.lookSub.trim().length > 0, `${code}.lookSub missing`)
    assert.ok(c.copilotTitle.trim().length > 0, `${code}.copilotTitle missing`)
    assert.ok(c.copilotSub.trim().length > 0, `${code}.copilotSub missing`)
    assert.ok(c.welcomeTrialActive('2d').trim().length > 0, `${code}.welcomeTrialActive missing`)
    assert.ok(c.welcomeFoundersLive(42, 100).includes('42'), `${code}.welcomeFoundersLive missing count`)
    assert.ok(c.welcomeFoundersMine(7).includes('#7'), `${code}.welcomeFoundersMine missing number`)
    for (const step of ['personality', 'talk', 'copilot', 'notch'] as const) {
      assert.ok(c.stepLabels[step]?.trim().length > 0, `${code}.stepLabels.${step} missing`)
    }
    const lines = c.lines('Maher', 'Mouse 5', 'F8')
    assert.ok(lines.copilot.trim().length > 0, `${code}.lines.copilot missing`)
    if (code !== 'en') {
      assert.notEqual(lines.copilot, enLines.copilot, `${code}.lines.copilot fell back to English`)
      assert.notEqual(c.copilotSub, en.copilotSub, `${code}.copilotSub fell back to English`)
      assert.notEqual(c.welcomeTrialFree, en.welcomeTrialFree, `${code}.welcomeTrialFree fell back to English`)
    }
  }
})
