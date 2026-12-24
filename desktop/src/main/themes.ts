import { bundledLook } from '../shared/theme'
/**
 * Synced and imported .kalkitheme.json packs stored under userData/themes/, plus
 * full KALKI Marketplace entitlements reconciliation (themes, collectible pets,
 * outfit packs, bundles, and refund revocation).
 */
import { app, BrowserWindow, dialog } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { hasPlan } from '../shared/entitlement'
import { resolvePack, buildLocalMarketplaceThemeManifest, DESKTOP_MARKETPLACE_THEMES } from '../shared/marketplaceCatalog'
import { ALL_PET_SPECIES, applyPetsPatch, outfitOf, rosterOf, speciesAllowed } from '../shared/pets'
import {
  THEMES,
  validateThemeManifest,
  type CustomThemeManifest,
  type PaletteId,
} from '../shared/theme'
import { ACCOUNT_URL, accountFetch, accountState } from './account'
import { currentOwnedMarketplaceIds, currentPlan } from './accountUtils'
import { prefs, updatePrefs, type Prefs } from './prefs'

const themesDir = (): string => join(app.getPath('userData'), 'themes')

export function broadcastThemes(items: CustomThemeManifest[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('kalki:themes:changed', items)
  }
}

export function broadcastPrefs(p: Prefs): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('kalki:prefs', p)
  }
}

function verifiedTheme(raw:unknown) {
  const parsed=validateThemeManifest(raw)
  if(!parsed || bundledLook(parsed.id)) return null
  const builtIn=THEMES.find(t=>t.id===parsed.id)
  if(builtIn){
    if(!hasPlan(currentPlan(),builtIn.plan)) return null
    return {...parsed,name:builtIn.name,tokens:builtIn.tokens,tier:builtIn.plan,polarity:builtIn.polarity,live:undefined,marketplaceId:undefined}
  }
  return resolvePack(parsed,currentOwnedMarketplaceIds(),currentPlan())
}

export function listInstalledThemes(): CustomThemeManifest[] {
  const dir = themesDir()
  const items: CustomThemeManifest[] = []
  try {
    for (const file of (existsSync(dir) ? readdirSync(dir) : [])) {
      if (!file.endsWith('.kalkitheme.json') && !file.endsWith('.json')) continue
      try {
        if(statSync(join(dir,file)).size>8*1024*1024) continue
        const raw = JSON.parse(readFileSync(join(dir, file), 'utf8'))
        const valid = verifiedTheme(raw)
        if (valid && isThemeEntitled(valid)) items.push(valid)
      } catch {
        /* ignore malformed theme file */
      }
    }
  } catch {
    // Local files may be unavailable. Bundled packs still work offline.
  }
  const present = new Set(items.map(item => item.id))
  const owned = new Set(currentOwnedMarketplaceIds())
  const isUltra = currentPlan() === 'ultra'
  for (const pack of DESKTOP_MARKETPLACE_THEMES) {
    if (present.has(pack.id) || (!owned.has(pack.id) && !(isUltra && pack.priceInr > 0))) continue
    const item = buildLocalMarketplaceThemeManifest(pack.id)
    if (item) items.push(item)
  }
  return items.sort((a, b) => a.name.localeCompare(b.name))
}

export function isThemeEntitled(manifest: CustomThemeManifest): boolean {
  const owned = currentOwnedMarketplaceIds()
  if (manifest.marketplaceId) return !!resolvePack(manifest, owned, currentPlan())
  return hasPlan(currentPlan(), manifest.tier)
}

export function saveThemeManifest(
  raw: unknown,
  applyNow = true,
): { ok: true; theme: CustomThemeManifest; prefs: Prefs } | { ok: false; error: string } {
  const manifest = verifiedTheme(raw)
  if (!manifest) return { ok: false, error: 'Invalid .kalkitheme.json format or unsafe color token.' }
  if (!isThemeEntitled(manifest)) {
    return {
      ok: false,
      error: `${manifest.name} requires KALKI ${manifest.tier.toUpperCase()} or Marketplace unlock.`,
    }
  }
  const dir = themesDir()
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${manifest.id}.kalkitheme.json`), JSON.stringify(manifest, null, 2), 'utf8')

  const builtinMatch = THEMES.find((t) => t.id === manifest.id && !manifest.live)
  const nextPrefs = applyNow
    ? updatePrefs({
        theme: manifest.polarity,
        palette: (builtinMatch ? builtinMatch.id : prefs().palette) as PaletteId,
        customThemeId: builtinMatch ? '' : manifest.id,
        scene: '',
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
  const tryLocalFallback = () => {
    const catalogMatch = DESKTOP_MARKETPLACE_THEMES.find((t) => t.id === cleanId)
    const owned = currentOwnedMarketplaceIds()
    if (!catalogMatch) return null
    if (catalogMatch.priceInr > 0 && !owned.includes(cleanId) && currentPlan() !== 'ultra') return null
    const localManifest = buildLocalMarketplaceThemeManifest(cleanId)
    if (!localManifest) return null
    const saved = saveThemeManifest(localManifest, true)
    return saved.ok ? { ok: true, theme: saved.theme } : { ok: false, error: saved.error }
  }
  // Apply known included or already owned artwork without waiting for a network request.
  const bundled = tryLocalFallback()
  if (bundled) return bundled
  try {
    let r = await accountFetch<unknown>(`/api/themes/${encodeURIComponent(cleanId)}/download`)
    if (r.status === 404) {
      r = await accountFetch<unknown>(`/api/marketplace/items/${encodeURIComponent(cleanId)}/download`)
    }
    if (r.status === 401) {
      const local = tryLocalFallback()
      if (local) return local
      return { ok: false, error: 'Sign in inside KALKI Settings > Account to sync Pro/Ultra or Marketplace themes from getkalki.xyz.' }
    }
    if (r.status === 403) {
      const msg = (r.data as { error?: string } | undefined)?.error
      return { ok: false, error: msg || 'Your current plan does not include this theme yet.' }
    }
    if (r.status !== 200 || !r.data) {
      const local = tryLocalFallback()
      if (local) return local
      return { ok: false, error: `Could not download theme from ${ACCOUNT_URL} (HTTP ${r.status || 'network'}).` }
    }
    if ((r.data as {id?:string}).id !== cleanId) return {ok:false,error:'Unexpected pack ID.'}
    const saved = saveThemeManifest(r.data, true)
    return saved.ok ? { ok: true, theme: saved.theme } : { ok: false, error: saved.error }
  } catch {
    const local = tryLocalFallback()
    if (local) return local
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
  const tryLocalPack = () => {
    const owned = currentOwnedMarketplaceIds()
    const petMeta = ALL_PET_SPECIES.find((s) => s.skuId === cleanId)
    if (petMeta) {
      if (owned.includes(cleanId)) {
        const res = applyPetPackManifest({ species: { id: petMeta.id } })
        return res.ok ? { ok: true, message: `Companion unlocked & summoned: ${res.label}` } : { ok: false, error: res.error }
      }
      return null
    }
    const localTheme = buildLocalMarketplaceThemeManifest(cleanId)
    const meta = DESKTOP_MARKETPLACE_THEMES.find((t) => t.id === cleanId)
    if (localTheme && meta && (meta.priceInr <= 0 || owned.includes(cleanId) || currentPlan() === 'ultra')) {
      const saved = saveThemeManifest(localTheme, true)
      return saved.ok ? { ok: true, theme: saved.theme, message: `Downloaded & applied: ${saved.theme.name}` } : { ok: false, error: saved.error }
    }
    return null
  }
  const ready = tryLocalPack()
  if (ready) return ready
  try {
    const r = await accountFetch<unknown>(`/api/marketplace/items/${encodeURIComponent(cleanId)}/download`)
    if (r.status === 401) {
      const local = tryLocalPack()
      if (local) return local
      return { ok: false, error: 'Sign in inside KALKI Settings > Account to install this Marketplace pack.' }
    }
    if (r.status === 403) {
      const msg = (r.data as { error?: string } | undefined)?.error
      return { ok: false, error: msg || 'Unlock this pack on getkalki.xyz/marketplace first.' }
    }
    if (r.status !== 200 || !r.data) {
      const local = tryLocalPack()
      if (local) return local
      return { ok: false, error: `Could not download pack from ${ACCOUNT_URL} (HTTP ${r.status || 'network'}).` }
    }
    return applyMarketplacePackageObject(r.data)
  } catch {
    const local = tryLocalPack()
    if (local) return local
    return { ok: false, error: `Unable to reach ${ACCOUNT_URL} right now.` }
  }
}

export async function fetchMarketplaceCatalog(): Promise<{
  ok: boolean
  source: 'remote' | 'offline'
  currency: 'INR' | 'USD'
  ownedIds: string[]
  items: unknown[]
}> {
  const owned = new Set(currentOwnedMarketplaceIds())
  try {
    const r = await accountFetch<{
      currency?: 'INR' | 'USD'
      ownedIds?: string[]
      items?: Array<{ id?: string; kind?: string }>
    }>('/api/marketplace/catalog')
    if (r.status === 200 && r.data && Array.isArray(r.data.items) && r.data.items.length >= DESKTOP_MARKETPLACE_THEMES.length) {
      return {
        ok: true,
        source: 'remote',
        currency: r.data.currency === 'USD' ? 'USD' : 'INR',
        ownedIds: Array.isArray(r.data.ownedIds) ? r.data.ownedIds : Array.from(owned),
        items: r.data.items,
      }
    }
  } catch {
    /* fall through to bundled live catalog */
  }
  const isUltra = currentPlan() === 'ultra'
  const items = DESKTOP_MARKETPLACE_THEMES.map((t) => ({
    ...t,
    owned: t.priceInr <= 0 || owned.has(t.id),
    includedWithPlan: isUltra && t.priceInr > 0 && !owned.has(t.id),
    pricing: {
      currency: 'INR' as const,
      baseAmount: t.priceInr,
      finalAmount: isUltra ? 0 : t.priceInr,
      discountPercent: isUltra && t.priceInr > 0 ? 100 : 0,
      isFree: t.priceInr <= 0 || isUltra,
    },
  }))
  return {
    ok: true,
    source: 'offline',
    currency: 'INR',
    ownedIds: Array.from(owned),
    items,
  }
}

export async function importWallpaperImage(): Promise<{ ok: boolean; cancelled?: boolean; theme?: CustomThemeManifest; error?: string }> {
  const picked = await dialog.showOpenDialog({
    title: 'Choose Custom Live Wallpaper Image',
    properties: ['openFile'],
    filters: [{ name: 'Wallpaper Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  })
  if (picked.canceled || picked.filePaths.length === 0) {
    return { ok: false, cancelled: true }
  }
  const filePath = picked.filePaths[0]
  try {
    const st = statSync(filePath)
    if (st.size > 5 * 1024 * 1024) {
      return { ok: false, error: 'Wallpaper image must be under 5 MB.' }
    }
    const ext = extname(filePath).toLowerCase().replace('.', '')
    const mime = ext === 'jpg' ? 'jpeg' : ext
    const dataUrl = `data:image/${mime};base64,${readFileSync(filePath).toString('base64')}`
    const baseName = basename(filePath, extname(filePath)).replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'Wallpaper'
    const slug = baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 22) || 'custom'
    const manifest: CustomThemeManifest = {
      schemaVersion: 1,
      appMinVersion: '2.4.2',
      id: `wp-${slug}-${Date.now().toString(36).slice(-4)}`,
      name: `${baseName.slice(0, 32)} (Live)`,
      blurb: 'Custom desktop wallpaper with translucent dark glass & accent glow',
      author: 'Custom Wallpaper',
      tier: 'free',
      polarity: 'dark',
      tokens: {
        void: '#090b10', inset: '#090b10', base: '#0c0f16', raised: '#151a26',
        overlay: '#19202e', float: '#19202e', panel: '#111520', panel2: '#151a26',
        line: 'rgba(240, 162, 79, 0.24)', ls: 'rgba(255, 255, 255, 0.10)', lst: 'rgba(240, 162, 79, 0.42)',
        text: '#f8fafc', t2: '#dbe4f0', mut: '#9aa5b8', faint: '#69758a',
        fil: '#f0a24f', onFil: '#1a1008', accent2: '#38bdf8',
        ok: '#34d399', warn: '#fbbf24', dng: '#fb7185',
        glassBg: 'rgba(12, 15, 22, 0.80)',
      },
      live: {
        preset: 'cyber-hud',
        bgTop: '#090b10',
        bgBottom: '#111622',
        glowA: '#f0a24f',
        glowB: '#38bdf8',
        particleColor: '#f0a24f',
        speed: 0.7,
        scanlines: false,
        wallpaperUrl: dataUrl,
      },
    }
    const saved = saveThemeManifest(manifest, true)
    return saved.ok ? { ok: true, theme: saved.theme } : { ok: false, error: saved.error }
  } catch {
    return { ok: false, error: 'Could not import that wallpaper image.' }
  }
}

/** Revoke applied artwork even while offline. Keep files for renewal or later purchases. */
export function refreshThemeAccess(): void {
  const items = listInstalledThemes()
  const active = prefs().customThemeId
  const pack = active && buildLocalMarketplaceThemeManifest(active)
  if (pack && !isThemeEntitled(pack)) {
    broadcastPrefs(updatePrefs({ customThemeId: '' }))
  }
  broadcastThemes(items)
}

export async function reconcileMarketplaceEntitlements(): Promise<{ synced: number; revoked: number }> {
  try {
    const session = accountState()
    const r = await accountFetch<{
      plan?: string
      expandedOwnedIds?: string[]
      revokedIds?: string[]
      packages?: Array<{ id: string; kind: string; manifest: Record<string, unknown> }>
    }>('/api/marketplace/entitlements')
    if (session !== accountState() || r.status !== 200 || !r.data) return { synced: 0, revoked: 0 }

    let synced = 0
    let revoked = 0
    for (const badId of r.data.revokedIds ?? []) {
      if(currentPlan() === 'ultra' || r.data.expandedOwnedIds?.includes(badId) || !DESKTOP_MARKETPLACE_THEMES.some(t=>t.id===badId)) continue
      const target = join(themesDir(), `${String(badId).toLowerCase()}.kalkitheme.json`)
      if (existsSync(target)) {
        try {
          const saved = validateThemeManifest(JSON.parse(readFileSync(target,'utf8')))
          if (saved?.marketplaceId !== badId || saved.id !== badId) continue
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
      if (pkg.kind === 'theme' && pkg.manifest?.id === pkg.id && DESKTOP_MARKETPLACE_THEMES.some(t=>t.id===pkg.id)) {
        const target = join(themesDir(), `${String(pkg.id).toLowerCase()}.kalkitheme.json`)
        if (!existsSync(target)) {
          const saved = saveThemeManifest(pkg.manifest, false)
          if (saved.ok) synced++
        }
      }
    }

    // Re-clamp active pet & hoodie entitlements and stale unowned Ultra-trial themes cleanly on downgrade
    const activeCustomId = prefs().customThemeId
    if (activeCustomId && DESKTOP_MARKETPLACE_THEMES.some((t) => t.id === activeCustomId)) {
      const manifest = buildLocalMarketplaceThemeManifest(activeCustomId)
      if (!manifest || !isThemeEntitled(manifest)) {
        const nextPrefs = updatePrefs({ customThemeId: '' })
        broadcastPrefs(nextPrefs)
      }
    }
    if (Array.isArray(r.data.revokedIds) && r.data.revokedIds.length > 0) {
      const cur = prefs()
      const owned = r.data.expandedOwnedIds ?? currentOwnedMarketplaceIds()
      const patched = applyPetsPatch(rosterOf(cur.pets, cur.petName), rosterOf(cur.pets, cur.petName), cur.activePet, cur.activePet, currentPlan(), owned)
      const nextPrefs = updatePrefs({ pets: patched.pets, activePet: patched.activePet })
      broadcastPrefs(nextPrefs)
      broadcastThemes(listInstalledThemes())
    }

    if (synced || revoked) refreshThemeAccess()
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
    if(statSync(picked.filePaths[0]).size>8*1024*1024) return {ok:false,error:'Theme files must be under 8 MB.'}
    const raw = JSON.parse(readFileSync(picked.filePaths[0], 'utf8'))
    if(raw?.marketplaceId) return {ok:false,error:'Install official packs from the Appearance studio.'}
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
