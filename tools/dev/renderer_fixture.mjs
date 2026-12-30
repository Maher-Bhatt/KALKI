import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const root = fileURLToPath(new URL('../../desktop/', import.meta.url)).replaceAll('\\', '/')
const desktop = createRequire(new URL('../../desktop/package.json', import.meta.url))
const { build } = await import(pathToFileURL(desktop.resolve('vite')))
const entry = root + 'renderer-fixture.jsx'

export async function launchFixture(fixture) {
  const result = await build({
    configFile: false, root, logLevel: 'error',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    resolve: { alias: { '@': root + 'src/renderer/src' } },
    plugins: [{ name: 'talk-fixture', load(id) { if (id.replaceAll('\\', '/') === entry.replaceAll('\\', '/')) return fixture },
      resolveId(id) { if (id === entry) return entry } }],
    build: { write: false, lib: { entry, name: 'Fixture', formats: ['iife'] } }
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  return { browser, code: result[0].output[0].code }
}
