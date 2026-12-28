import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trustedUpdateConfig, compareVersions, friendlyUpdateError, notesToText, whatsNewFor } from '../src/main/updaterLogic.ts'

test('release notes become plain text', () => {
  assert.equal(notesToText('<h2>New</h2><ul><li>Pets &amp; outfits</li><li><b>Faster</b> notch</li></ul>'), 'New\n\n• Pets & outfits\n• Faster notch')
  assert.equal(notesToText('## Fixes\n- music on YouTube\n- **notch** clicks'), 'Fixes\n• music on YouTube\n• notch clicks')
  assert.equal(notesToText([{ version: '2.4.0', note: 'one' }, { version: '2.3.1', note: 'two' }]), 'one\ntwo')
  assert.equal(notesToText(null), '')
  assert.ok(notesToText('word '.repeat(600), 100).endsWith('…'))
})

test('errors read like a person wrote them', () => {
  assert.match(friendlyUpdateError('net::ERR_INTERNET_DISCONNECTED'), /Couldn't reach/)
  assert.match(friendlyUpdateError('getaddrinfo ENOTFOUND github.com'), /Couldn't reach/)
  assert.match(friendlyUpdateError('sha512 checksum mismatch'), /safety check/)
  assert.match(friendlyUpdateError('weird'), /try again later/)
})

test('versions compare numerically', () => {
  assert.equal(compareVersions('2.10.0', '2.9.3'), 1)
  assert.equal(compareVersions('v2.4.0', '2.4.0'), 0)
  assert.equal(compareVersions('2.4.0-beta.1', '2.4.0'), -1)
  assert.equal(compareVersions('2.3.0', '2.4.0'), -1)
})

test("what's new shows once, for the version that's running", () => {
  assert.deepEqual(whatsNewFor({ version: '2.4.0', notes: 'x' }, '2.4.0'), { version: '2.4.0', notes: 'x' })
  assert.equal(whatsNewFor({ version: '2.4.0', notes: 'x', seen: true }, '2.4.0'), null)
  assert.equal(whatsNewFor({ version: '2.4.0', notes: 'x' }, '2.3.0'), null)
  assert.equal(whatsNewFor('junk', '2.4.0'), null)
})

test('direct Windows updates require the approved feed and valid publisher metadata when present', () => {
  const feed = { provider: 'generic', url: 'https://www.getkalki.xyz/updates' }
  assert.equal(trustedUpdateConfig(feed), true)
  for (const publisherName of ['', null, [], [''], 42]) {
    assert.equal(trustedUpdateConfig({ ...feed, publisherName }), false)
  }
  assert.equal(trustedUpdateConfig({ ...feed, publisherName: ['Example publisher'] }), true)
  assert.equal(trustedUpdateConfig({ ...feed, url: '', publisherName: 'Example publisher' }), false)
  assert.equal(trustedUpdateConfig({ ...feed, url: '' }), false)
})

test('beta update numbers sort numerically and build metadata never replays the release tour', () => {
  assert.equal(compareVersions('2.5.1-beta.10', '2.5.1-beta.2'), 1)
  assert.equal(compareVersions('2.5.1-beta.1+mac', '2.5.1-beta.1+linux'), 0)
  assert.equal(compareVersions('2.5.1-beta', '2.5.1-beta.1'), -1)
  assert.equal(compareVersions('2.5.1-beta.11', '2.5.1'), -1)
})
