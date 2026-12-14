/**
 * Synced and imported .kalkitheme.json packs stored under userData/themes/, plus
 * full KALKI Marketplace entitlements reconciliation (themes, collectible pets,
 * outfit packs, bundles, and refund revocation).
 */
import { app, BrowserWindow, dialog } from 'electron'
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { hasPlan } from '../shared/entitlement'
import { ALL_PET_SPECIES, applyPetsPatch, outfitOf, rosterOf, speciesAllowed } from '../shared/pets'
import {
  THEMES,
  validateThemeManifest,
  type CustomThemeManifest,
  type PaletteId,
} from '../shared/theme'
import { ACCOUNT_URL, accountFetch } from './account'
import { currentOwnedMarketplaceIds, currentPlan } from './accountUtils'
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
  const secret = (process.env.KALKI_MARKETPLACE_SIGNING_SECRET || process.env.KALKI_THEME_SIGNING_SECRET)?.trim()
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

export function isThemeEntitled(manifest: CustomThemeManifest): boolean {
  const owned = currentOwnedMarketplaceIds()
  if (manifest.marketplaceId && owned.includes(manifest.marketplaceId)) return true
  if (owned.includes(manifest.id)) return true
  return hasPlan(currentPlan(), manifest.tier)
}

export function saveThemeManifest(
  raw: unknown,
  applyNow = true,
): { ok: true; theme: CustomThemeManifest; prefs: Prefs } | { ok: false; error: string } {
  const manifest = validateThemeManifest(raw)
  if (!manifest) return { ok: false, error: 'Invalid .kalkitheme.json format or unsafe color token.' }
  if (!verifyOptionalSignature(manifest)) return { ok: false, error: 'Theme signature verification failed.' }
  if (!isThemeEntitled(manifest)) {
    return {
      ok: false,
      error: `${manifest.name} requires KALKI ${manifest.tier.toUpperCase()} or Marketplace unlock.`,
    }
  }
  const dir = themesDir()
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${manifest.id}.kalkitheme.json`), JSON.stringify(manifest, null, 2), 'utf8')

  const builtinMatch = THEMES.find((t) => t.id === manifest.id)
  const nextPrefs = applyNow
    ? updatePrefs({
        theme: manifest.polarity,
        palette: (builtinMatch ? builtinMatch.id : prefs().palette) as PaletteId,
        customThemeId: builtinMatch ? '' : manifest.id,
        accent: '',
      })
    : prefs()
  const all = listInstalledThemes()
  broadcastThemes(all)
  if (applyNow) broadcastPrefs(nextPrefs)
  return { ok: true, theme: manifest, prefs: nextPrefs }
}

function applyPetPackManifest(pkg: Record<string, unknown>): { ok: boolean; label?: string; error?: string } {
  const rawSpecies = (pkg.species && typeof pkg.species === 'object' ? pkg.species : null) as Record<string, unknown> | null
  const speciesId = typeof rawSpecies?.id === 'string' ? rawSpecies.id.trim().toLowerCase() : ''
  const speciesMeta = ALL_PET_SPECIES.find((s) => s.id === speciesId)
  if (!speciesMeta) return { ok: false, error: 'Pet species not supported in this version of KALKI.' }

  const owned = currentOwnedMarketplaceIds()
  const plan = currentPlan()
  if (!speciesAllowed(speciesMeta.id, plan, owned)) {
    return { ok: false, error: `Unlock ${speciesMeta.name} in KALKI Marketplace first.` }
  }

  const cur = prefs()
  const currentRoster = rosterOf(cur.pets, cur.petName)
  const existing = currentRoster.find((p) => p.species === speciesMeta.id)
  let nextPets = currentRoster
  let nextActive = existing?.id ?? cur.activePet
  if (!existing) {
    const newId = `mkt-${speciesMeta.id}`
    nextPets = [...currentRoster, { id: newId, name: speciesMeta.name, species: speciesMeta.id }]
    nextActive = newId
  }
  const patched = applyPetsPatch(currentRoster, nextPets, nextActive, cur.activePet, plan, owned)
  const nextPrefs = updatePrefs({
    pets: patched.pets,
    activePet: patched.activePet,
    petName: patched.pets.find((p) => p.id === patched.activePet)?.name ?? speciesMeta.name,
  })
  broadcastPrefs(nextPrefs)
  return { ok: true, label: speciesMeta.name }
}

function applyOutfitPackManifest(pkg: Record<string, unknown>): { ok: boolean; label?: string; error?: string } {
  const def = (pkg.defaultAccessory && typeof pkg.defaultAccessory === 'object'
    ? pkg.defaultAccessory
    : null) as Record<string, unknown> | null
  const cur = prefs()
  const owned = currentOwnedMarketplaceIds()
  const plan = currentPlan()
  const currentRoster = rosterOf(cur.pets, cur.petName)
  const activeId = cur.activePet || currentRoster[0]?.id || 'bolt'
  const updatedRoster = currentRoster.map((p) => {
    if (p.id !== activeId) return p
    const base = outfitOf(p)
    return {
      ...p,
      outfit: {
        hoodie: typeof def?.hoodie === 'string' ? def.hoodie : base.hoodie,
        goggles: typeof def?.glasses === 'string' ? def.glasses !== 'none' : base.goggles,
        watch: typeof def?.watch === 'boolean' ? def.watch : base.watch,
        kicks: base.kicks,
      },
    }
  })
  const patched = applyPetsPatch(currentRoster, updatedRoster, activeId, activeId, plan, owned)
  const nextPrefs = updatePrefs({ pets: patched.pets, activePet: patched.activePet })
  broadcastPrefs(nextPrefs)
  return { ok: true, label: String(pkg.name || 'Outfit Pack') }
}

function applyMarketplacePackageObject(raw: unknown): { ok: boolean; message?: string; theme?: CustomThemeManifest; error?: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Malformed marketplace pack.' }
  const obj = raw as Record<string, unknown>
  const kind = typeof obj.kind === 'string' ? obj.kind : 'theme'

  if (kind === 'bundle' && Array.isArray(obj.items)) {
    const names: string[] = []
    for (const child of obj.items) {
      const r = applyMarketplacePackageObject(child)
      if (r.ok && r.message) names.push(r.message)
    }
    return names.length > 0
      ? { ok: true, message: `Installed bundle (${names.join(', ')})` }
      : { ok: false, error: 'Bundle contained no installable packs for your account.' }
  }

  if (kind === 'pet') {
    const res = applyPetPackManifest(obj)
    return res.ok ? { ok: true, message: `Companion unlocked & summoned: ${res.label}` } : { ok: false, error: res.error }
  }

  if (kind === 'outfit') {
    const res = applyOutfitPackManifest(obj)
    return res.ok ? { ok: true, message: `Equipped outfit: ${res.label}` } : { ok: false, error: res.error }
  }

  const saved = saveThemeManifest(raw, true)
  return saved.ok ? { ok: true, theme: saved.theme, message: `Synced & applied theme: ${saved.theme.name}` } : { ok: false, error: saved.error }
}

export async function installThemeFromSite(themeId: string): Promise<{ ok: boolean; theme?: CustomThemeManifest; error?: string }> {
  const cleanId = themeId.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(cleanId)) {
    return { ok: false, error: 'Invalid theme identifier.' }
  }
  try {
    let r = await accountFetch<unknown>(`/api/themes/${encodeURIComponent(cleanId)}/download`)
    if (r.status === 404) {
      r = await accountFetch<unknown>(`/api/marketplace/items/${encodeURIComponent(cleanId)}/download`)
    }
    if (r.status === 401) {
      return { ok: false, error: 'Sign in inside KALKI Settings > Account to sync Pro/Ultra or Marketplace themes from getkalki.xyz.' }
    }
    if (r.status === 403) {
      const msg = (r.data as { error?: string } | undefined)?.error
      return { ok: false, error: msg || 'Your current plan does not include this theme yet.' }
    }
    if (r.status !== 200 || !r.data) {
      return { ok: false, error: `Could not download theme from ${ACCOUNT_URL} (HTTP ${r.status || 'network'}).` }
    }
    const saved = saveThemeManifest(r.data, true)
    return saved.ok ? { ok: true, theme: saved.theme } : { ok: false, error: saved.error }
  } catch {
    return { ok: false, error: `Unable to reach ${ACCOUNT_URL} right now.` }
  }
}

export async function installMarketplacePackFromSite(
  packId: string,
): Promise<{ ok: boolean; message?: string; theme?: CustomThemeManifest; error?: string }> {
  const cleanId = packId.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(cleanId)) {
    return { ok: false, error: 'Invalid marketplace pack identifier.' }
  }
  try {
    const r = await accountFetch<unknown>(`/api/marketplace/items/${encodeURIComponent(cleanId)}/download`)
    if (r.status === 401) {
      return { ok: false, error: 'Sign in inside KALKI Settings > Account to install this Marketplace pack.' }
    }
    if (r.status === 403) {
      const msg = (r.data as { error?: string } | undefined)?.error
      return { ok: false, error: msg || 'Unlock this pack on getkalki.xyz/marketplace first.' }
    }
    if (r.status !== 200 || !r.data) {
      return { ok: false, error: `Could not download pack from ${ACCOUNT_URL} (HTTP ${r.status || 'network'}).` }
    }
    return applyMarketplacePackageObject(r.data)
  } catch {
    return { ok: false, error: `Unable to reach ${ACCOUNT_URL} right now.` }
  }
}

export async function reconcileMarketplaceEntitlements(): Promise<{ synced: number; revoked: number }> {
  try {
    const r = await accountFetch<{
      plan?: string
      expandedOwnedIds?: string[]
      revokedIds?: string[]
      packages?: Array<{ id: string; kind: string; manifest: Record<string, unknown> }>
    }>('/api/marketplace/entitlements')
    if (r.status !== 200 || !r.data) return { synced: 0, revoked: 0 }

    let synced = 0
    let revoked = 0
    for (const badId of r.data.revokedIds ?? []) {
      const target = join(themesDir(), `${String(badId).toLowerCase()}.kalkitheme.json`)
      if (existsSync(target)) {
        try {
          rmSync(target, { force: true })
          revoked++
        } catch {
          /* ignore */
        }
      }
      if (prefs().customThemeId === badId) {
        const nextPrefs = updatePrefs({ customThemeId: '' })
        broadcastPrefs(nextPrefs)
      }
    }

    for (const pkg of r.data.packages ?? []) {
      if (pkg.kind === 'theme' && pkg.manifest) {
        const target = join(themesDir(), `${String(pkg.id).toLowerCase()}.kalkitheme.json`)
        if (!existsSync(target)) {
          const saved = saveThemeManifest(pkg.manifest, false)
          if (saved.ok) synced++
        }
      }
    }

    // Re-clamp active pet & hoodie entitlements cleanly if any item was refunded
    if (Array.isArray(r.data.revokedIds) && r.data.revokedIds.length > 0) {
      const cur = prefs()
      const owned = r.data.expandedOwnedIds ?? currentOwnedMarketplaceIds()
      const patched = applyPetsPatch(rosterOf(cur.pets, cur.petName), rosterOf(cur.pets, cur.petName), cur.activePet, cur.activePet, currentPlan(), owned)
      const nextPrefs = updatePrefs({ pets: patched.pets, activePet: patched.activePet })
      broadcastPrefs(nextPrefs)
      broadcastThemes(listInstalledThemes())
    }

    return { synced, revoked }
  } catch {
    return { synced: 0, revoked: 0 }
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
    const saved = saveThemeManifest(raw, true)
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
