// Uses desktop dependencies and the same Chromium setup as onboarding_smoke.mjs.
// Mount the real talk step and VoiceTab without a microphone or a global keyboard hook.
import assert from 'node:assert/strict'
import { launchFixture } from './renderer_fixture.mjs'

const fixture = `
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { OnboardingSetupSteps } from '@/components/onboarding/OnboardingSetupSteps'
import { VoiceTab } from '@/components/settings/VoiceTab'

window.writes = []
window.kalki = {
  account: { sync: async () => {} },
  prefs: {
    captureKey: () => new Promise(resolve => { window.cancel = () => resolve(null) }),
    cancelCapture: () => window.cancel()
  }
}
function Fixture({ screen, mode }) {
  const [prefs, setPrefs] = useState({
    hotkeyAvailable: mode !== 'off', hotkeyCaptureAvailable: mode === 'hook',
    talkKey: { kind: 'key', code: 3640, label: 'Right Alt' }
  })
  const [capturing, setCapturing] = useState(false)
  async function save(patch) {
    window.writes.push(patch)
    setPrefs({ ...prefs, ...patch })
  }
  async function captureTalkKey(preset) {
    setCapturing(true)
    const key = preset ?? await window.kalki.prefs.captureKey()
    if (key) await save({ talkKey: key })
    setCapturing(false)
  }
  return screen === 'setup'
    ? <OnboardingSetupSteps stage="talk" copy={{}} prefs={prefs} talkKey={prefs.talkKey}
        capturing={capturing} captureTalkKey={captureTalkKey} micLevel={0} micReady="idle" />
    : <VoiceTab values={{}} voiceCatalog={[]} langVoices={{options: []}} prefs={prefs}
        setPref={save} flash={msg => { throw Error(msg) }} />
}
const app = createRoot(document.body.appendChild(document.createElement('div')))
window.mount = (screen, mode) => app.render(<Fixture key={screen+mode} screen={screen} mode={mode} />)
`
const { browser, code } = await launchFixture(fixture)
try {
  for (const screen of ['setup', 'settings']) {
    const page = await browser.newPage()
    page.setDefaultTimeout(4000)
    page.on('pageerror', error => console.error(error))
    await page.route('**/*', route => route.abort())
    await page.addScriptTag({ content: code })
    const button = name => page.getByRole('button', { name, exact: true })
    const mount = mode => page.evaluate(([s, m]) => window.mount(s, m), [screen, mode])
    await mount('poll')
    await button('Mouse 5').click()
    assert.equal(await button('Mouse 5').getAttribute('aria-pressed'), 'true')
    await button('Right Alt').click()
    assert.equal(await button('Right Alt').getAttribute('aria-pressed'), 'true')
    await mount('hook')
    const change = button(screen === 'setup' ? 'Change button' : 'Change')
    await change.click()
    await button('Cancel capture').click()
    await change.waitFor()
    await mount('off')
    await change.waitFor({ state: 'detached' })
    assert.equal(await button('Mouse 5').count(), 0)
    assert.deepEqual(await page.evaluate(() => window.writes.map(p => p.talkKey.label)), ['Mouse 5', 'Right Alt'])
    await page.close()
    console.log(screen + ' passed preset selection, cancel without saving and disabled hotkeys')
  }
} finally {
  await browser.close()
}
