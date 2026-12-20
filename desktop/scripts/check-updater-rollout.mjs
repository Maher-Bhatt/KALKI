import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { NsisUpdater } from 'electron-updater'
import { parseUpdateInfo } from 'electron-updater/out/providers/Provider.js'

const [metadataPath, currentVersion = '0.0.0'] = process.argv.slice(2)
if (!metadataPath) {
  console.error('Usage: node desktop/scripts/check-updater-rollout.mjs <channel.yml> [installed-version]')
  process.exit(2)
}

const metadata = parseUpdateInfo(
  await readFile(metadataPath, 'utf8'),
  basename(metadataPath),
  pathToFileURL(resolve(metadataPath))
)
const percentage = metadata.stagingPercentage
assert.ok(Number.isInteger(percentage) && percentage >= 1 && percentage <= 100, 'Expected a 1–100% staged rollout')

const userDataPath = await mkdtemp(join(tmpdir(), 'kalki-updater-rollout-'))
try {
  async function checkOffer(version, suffix, expected, cohort) {
    // electron-updater reads the last four UUID bytes from its persisted profile ID.
    await writeFile(join(userDataPath, '.updaterId'), `00000000-0000-4000-8000-${suffix}`, 'ascii')
    const updater = new NsisUpdater(undefined, { version, userDataPath })
    updater.logger = null
    assert.equal(await updater.isUpdateAvailable(metadata), expected, cohort)
  }

  await checkOffer(currentVersion, '000000000000', true, 'The eligible older app must receive the update')
  await checkOffer(currentVersion, '0000fffffffe', percentage === 100, 'The last cohort must wait for a full rollout')
  await checkOffer(metadata.version, '000000000000', false, 'The candidate must not offer itself')
} finally {
  await rm(userDataPath, { recursive: true, force: true })
}

console.log(`NSIS updater verified ${currentVersion} → ${metadata.version} at ${percentage}% staging.`)
