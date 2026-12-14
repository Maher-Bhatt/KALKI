/**
 * Synced and imported .kalkitheme.json packs stored under userData/themes/.
 * Every pack passes strict schema and safe-color validation before saving or applying.
 */
import { app, BrowserWindow, dialog } from 'electron'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { hasPlan } from '../shared/entitlement'
import {
  THEMES,
  validateThemeManifest,
  type CustomThemeManifest,
  type PaletteId,
} from '../shared/theme'
import { ACCOUNT_URL, accountFetch } from './account'
import { currentPlan } from './accountUtils'
import { prefs, updatePrefs, type Prefs } from './prefs'

const themesDir = (): string => join(app.getPath('userData'), 'themes')

function broadcastThemes(items: CustomThemeManifest[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('kalki:themes:changed', items)
  }
}

export function broadcastPrefs(p: Prefs): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('kalki:prefs', p)
  }
}

function verifyOptionalSignature(manifest: CustomThemeManifest): boolean {
  const secret = process.env.KALKI_THEME_SIGNING_SECRET?.trim()
  if (!secret || !manifest.signature) return true
  const { signature: _sig, ...unsigned } = manifest
  const expected = createHmac('sha256', secret).update(JSON.stringify(unsigned)).digest('hex')
  return manifest.signature === expected
}

export function listInstalledThemes(): CustomThemeManifest[] {
  const dir = themesDir()
  if (!existsSync(dir)) return []
  const items: CustomThemeManifest[] = []
  try {
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.kalkitheme.json') && !file.endsWith('.json')) continue
      try {
        const raw = JSON.parse(readFileSync(join(dir, file), 'utf8'))
        const valid = validateThemeManifest(raw)
        if (valid && verifyOptionalSignature(valid)) items.push(valid)
      } catch {
        /* ignore malformed theme file */
      }
    }
  } catch {
    return []
  }
  return items.sort((a, b) => a.name.localeCompare(b.name))
}

export function saveThemeManifest(raw: unknown): { ok: true; theme: CustomThemeManifest; prefs: Prefs } | { ok: false; error: string } {
  const manifest = validateThemeManifest(raw)
  if (!manifest) return { ok: false, error: 'Invalid .kalkitheme.json format or unsafe color token.' }
  if (!verifyOptionalSignature(manifest)) return { ok: false, error: 'Theme signature verification failed.' }
  const plan = currentPlan()
  if (!hasPlan(plan, manifest.tier)) {
    return {
      ok: false,
      error: `${manifest.name} requires KALKI ${manifest.tier.toUpperCase()}. Upgrade at getkalki.xyz/pricing.`,
    }
  }
  const dir = themesDir()
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${manifest.id}.kalkitheme.json`), JSON.stringify(manifest, null, 2), 'utf8')

  const builtinMatch = THEMES.find((t) => t.id === manifest.id)
  const nextPrefs = updatePrefs({
    theme: manifest.polarity,
    palette: (builtinMatch ? builtinMatch.id : prefs().palette) as PaletteId,
    customThemeId: builtinMatch ? '' : manifest.id,
    accent: '',
  })
  const all = listInstalledThemes()
  broadcastThemes(all)
  broadcastPrefs(nextPrefs)
  return { ok: true, theme: manifest, prefs: nextPrefs }
}

export async function installThemeFromSite(themeId: string): Promise<{ ok: boolean; theme?: CustomThemeManifest; error?: string }> {
  const cleanId = themeId.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(cleanId)) {
    return { ok: false, error: 'Invalid theme identifier.' }
  }
  try {
    const r = await accountFetch<unknown>(`/api/themes/${encodeURIComponent(cleanId)}/download`)
    if (r.status === 401) {
      return { ok: false, error: 'Sign in inside KALKI Settings > Account to sync Pro/Ultra themes from getkalki.xyz.' }
    }
    if (r.status === 403) {
      const msg = (r.data as { error?: string } | undefined)?.error
      return { ok: false, error: msg || 'Your current plan does not include this theme yet.' }
    }
    if (r.status !== 200 || !r.data) {
      return { ok: false, error: `Could not download theme from ${ACCOUNT_URL} (HTTP ${r.status || 'network'}).` }
    }
    const saved = saveThemeManifest(r.data)
    return saved.ok ? { ok: true, theme: saved.theme } : { ok: false, error: saved.error }
  } catch {
    return { ok: false, error: `Unable to reach ${ACCOUNT_URL} right now.` }
  }
}

export async function importThemeFile(): Promise<{ ok: boolean; cancelled?: boolean; theme?: CustomThemeManifest; error?: string }> {
  const picked = await dialog.showOpenDialog({
    title: 'Import KALKI Theme Pack',
    properties: ['openFile'],
    filters: [{ name: 'KALKI Theme Pack', extensions: ['kalkitheme.json', 'json'] }],
  })
  if (picked.canceled || picked.filePaths.length === 0) {
    return { ok: false, cancelled: true }
  }
  try {
    const raw = JSON.parse(readFileSync(picked.filePaths[0], 'utf8'))
    const saved = saveThemeManifest(raw)
    return saved.ok ? { ok: true, theme: saved.theme } : { ok: false, error: saved.error }
  } catch {
    return { ok: false, error: 'Could not read or parse that theme JSON file.' }
  }
}

export function removeInstalledTheme(id: string): { ok: boolean; themes: CustomThemeManifest[] } {
  const cleanId = id.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(cleanId)) {
    return { ok: false, themes: listInstalledThemes() }
  }
  const target = join(themesDir(), `${cleanId}.kalkitheme.json`)
  try {
    if (existsSync(target)) rmSync(target, { force: true })
  } catch {
    /* ignore */
  }
  if (prefs().customThemeId === cleanId) {
    const nextPrefs = updatePrefs({ customThemeId: '' })
    broadcastPrefs(nextPrefs)
  }
  const all = listInstalledThemes()
  broadcastThemes(all)
  return { ok: true, themes: all }
}
