import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { uiStrings } from '../scripts/uiStrings.ts'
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
      assert.notEqual(lines.name, enLines.name)
      assert.notEqual(lines.lang, enLines.lang)
      assert.notEqual(lines.copilot, enLines.copilot, `${code}.lines.copilot fell back to English`)
      assert.notEqual(c.copilotSub, en.copilotSub, `${code}.copilotSub fell back to English`)
      assert.notEqual(c.welcomeTrialFree, en.welcomeTrialFree, `${code}.welcomeTrialFree fell back to English`)
    }
  }
})

test('all UI packs cover the account, shell and Ultra flow with nonempty values', () => {
  const keys = ['Home', 'Settings', 'App language and voice', 'Switch account', 'Your name',
    'Next', 'Open KALKI', 'Trial ends', 'What’s included', 'Congratulations!', 'All six companions',
    'Your free 3-day Ultra trial is active.', 'No automatic charge. You’ll move to Free unless you subscribe.']
  for (const { code } of LANGUAGES.slice(1)) {
    const stem = code === 'hi-Latn' ? code : code.split('-')[0]
    const pack = JSON.parse(readFileSync(new URL('../src/renderer/src/locales/' + stem + '.json', import.meta.url), 'utf8'))
    for (const key of keys) assert.ok(pack[key]?.trim(), code + ' missing ' + key)
    assert.ok(Object.values(pack).every(value => typeof value === 'string' && !!value.trim()))
  }
})

test('UI compilation preserves untrusted text, form values, commands and conversation data', () => {
  const input = '<button title="Open KALKI" value="Save" onClick={() => send("Play music")}>Home {user.name}{reply}{on ? "Save" : "Back"}</button>'
  const output = uiStrings(input, 'sample.tsx')
  assert.ok(output.includes('title={__kalkiText("Open KALKI")}'))
  assert.ok(output.includes('{__kalkiText("Home ")}{user.name}{reply}'))
  assert.ok(output.includes('on ? __kalkiText("Save") : __kalkiText("Back")'))
  assert.ok(output.includes('value="Save" onClick={() => send("Play music")}'))
})

test('every microphone setup status and recovery prompt has a translation', () => {
  const file = new URL('../src/renderer/src/components/onboarding/OnboardingSetupSteps.tsx', import.meta.url)
  const keys = new Set<string>()
  uiStrings(readFileSync(file, 'utf8'), file.pathname, key => {
    if (/microphone|test your mic|recording apps|No sound yet|Test again/i.test(key)) keys.add(key)
  })
  assert.ok(keys.has('Microphone access blocked') && keys.has('Test again'))
  for (const { code } of LANGUAGES.slice(1)) {
    const stem = code === 'hi-Latn' ? code : code.split('-')[0]
    const pack = JSON.parse(readFileSync(new URL('../src/renderer/src/locales/' + stem + '.json', import.meta.url), 'utf8'))
    for (const key of keys) assert.ok(pack[key]?.trim() && pack[key] !== key, code + ' missing ' + key)
  }
})
