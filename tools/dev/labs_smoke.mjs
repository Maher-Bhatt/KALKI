// Same Chromium prerequisites as onboarding_smoke.mjs. No live approvals or sidecar.
import assert from 'node:assert/strict'
import { launchFixture } from './renderer_fixture.mjs'

const { browser, code } = await launchFixture(`
import { createRoot } from 'react-dom/client'
import { SearchPalette } from '@/components/SearchPalette'
import { NotificationsPopover } from '@/components/NotificationsPopover'
import { useStore } from '@/state/store'

const alert = { id: 'a', title: 'Notice', message: 'One\\nTwo\\nThree' }
window.routes = []
window.kalki = {
  events: { on: () => () => {} },
  get: async () => ({ ok: true, data: { alerts: [alert] } }),
  post: async (path) => {
    if (path === '/api/alerts/ack') alert.acknowledged = true
    if (path === '/api/alerts/dismiss') alert.dismissed = true
    return { ok: true, data: { pending: [{ id:'p', description:'Pending fixture' }] } }
  },
  showMain: page => window.routes.push(page)
}
useStore.setState({sidecar:{phase:'ready'}})
const app = createRoot(document.body.appendChild(document.createElement('div')))
window.mount = (palette, labsEnabled) => app.render(palette
  ? <SearchPalette open labsEnabled={labsEnabled} onClose={() => {}} />
  : <NotificationsPopover labsEnabled={labsEnabled} />)
`)
try {
  for (const enabled of [false, true]) {
    const page = await browser.newPage()
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => route.abort())
    await page.addScriptTag({ content: code })
    const mount = palette => page.evaluate(args => window.mount(...args), [palette, enabled])
    const button = name => page.getByRole('button', { name, exact: true })
    await mount(true)
    await page.getByText('Open Integrations', { exact: true }).waitFor()
    for (const title of ['Open Alerts', 'Open Designs', 'Open Activities', 'Open System & Security', 'Open Analytics', 'Open Routines']) {
      assert.equal(await page.getByText(title, { exact: true }).count(), Number(enabled), title)
    }
    await mount(false)
    await button('Notifications').click()
    await page.getByText('Pending fixture').waitFor()
    assert.equal(await button('All alerts').count(), Number(enabled))
    if (enabled) {
      await button('All alerts').click()
      assert.deepEqual(await page.evaluate(() => window.routes), ['alerts'])
    } else {
      await page.getByText('Notice', { exact: true }).click()
      assert.equal(await page.getByText('One Two Three').evaluate(el => el.classList.contains('line-clamp-2')), false)
      await button('Mark read').press('Enter')
      await button('Mark read').waitFor({ state: 'detached' })
      await button('Dismiss alert').click()
      await page.getByText('Notice', { exact: true }).waitFor({ state: 'detached' })
      assert.deepEqual(await page.evaluate(() => window.routes), [])
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Labs on/off passed palette, alert routing, pending approval visibility, read and dismiss checks')
} finally {
  await browser.close()
}
