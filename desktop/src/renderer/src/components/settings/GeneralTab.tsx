import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, Download, ExternalLink, FolderUp, ImagePlus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import type { Plan } from '../../../../shared/entitlement'
import { DESKTOP_MARKETPLACE_THEMES } from '../../../../shared/marketplaceCatalog'
import { MARKETPLACE_PET_SPECIES } from '../../../../shared/pets'
import { looks } from '../../../../shared/Couture'
import { SceneArt } from '../SceneBackdrop'
import { ACCENTS, THEMES, SCENES, paletteAllowed, sceneAllowed, type CustomThemeManifest, type LiveThemeSpec } from '@/lib/theme'
import { kalki, type Prefs } from '@/lib/bridge'
import { usePlan } from '@/lib/plan'
import { LiveShaderArt } from '@/components/scenes/LiveShaderScenes'
import { Bolt } from '@/pet/Bolt'
import { setVoiceLanguageHint } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { BRIEFING_SECTIONS, LANGUAGES, type Values } from './settingsData'
import { Group, NumberInputRow, Row, Searchable, Segmented, TextInputRow, Toggle, stringList } from './SettingsControls'

interface WorkshopCatalogTheme {
  id: string
  kind: string
  name: string
  subtitle?: string
  tags?: string[]
  category?: string
  polarity?: 'dark' | 'light'
  themePolarity?: 'dark' | 'light'
  priceInr?: number
  priceUsd?: number
  badge?: string
  live?: LiveThemeSpec
  liveSpec?: LiveThemeSpec
  owned?: boolean
  pricing?: { currency?: 'INR' | 'USD'; finalAmount?: number; discountPercent?: number; isFree?: boolean }
}

const WORKSHOP_CATS = [
  { id: 'all', label: 'All' },
  { id: 'free', label: 'Starter Free' },
  { id: 'Pokemon-Style', label: 'Pokémon-Style' },
  { id: 'Superhero HUD', label: 'Superhero HUD' },
  { id: 'Gaming', label: 'Gaming' },
  { id: 'Sci-Fi & Cyber', label: 'Sci-Fi & Cyber' },
  { id: 'Anime & Nature', label: 'Anime & Nature' },
  { id: 'Minimal Light', label: 'Minimal Light' },
] as const

const MONEY = (amount: number, currency: 'INR' | 'USD'): string =>
  amount <= 0 ? 'Free' : currency === 'INR' ? `₹${Math.round(amount)}` : `$${amount.toFixed(2)}`

export function GeneralTab({
  values,
  prefs,
  plan,
  save,
  setPref,
  setPrefs,
  flash,
}: {
  values: Values
  prefs: Prefs
  plan: Plan
  save: (patch: Values, message?: string) => Promise<boolean>
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  setPrefs: Dispatch<SetStateAction<Prefs | null>>
  flash: (text: string) => void
}) {
  const briefingSelected = stringList(values.BRIEFING_SECTIONS, ['calendar', 'reminders', 'tasks', 'weather'])
  const cleanOwnerName = String(values.OWNER_NAME ?? '').replace(/^YourName$/, '')
  const cleanCity = String(values.OWNER_CITY ?? '').replace(/^YourCity$/, '')
  const cleanState = String(values.OWNER_STATE ?? '').replace(/^YourState$/, '')
  const cleanCountry = String(values.OWNER_COUNTRY ?? '').replace(/^YourCountry$/, '')
  const { ownedMarketplaceIds } = usePlan()
  const [workshopTab, setWorkshopTab] = useState<'discover' | 'library' | 'pets' | 'classic'>('discover')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [installedThemes, setInstalledThemes] = useState<CustomThemeManifest[]>([])
  const [catalogThemes, setCatalogThemes] = useState<WorkshopCatalogTheme[]>(() =>
    DESKTOP_MARKETPLACE_THEMES.map((t) => ({ ...t })),
  )
  const [catalogCurrency, setCatalogCurrency] = useState<'INR' | 'USD'>('INR')
  const [busyId, setBusyId] = useState('')
  const [syncingAll, setSyncingAll] = useState(false)

  const ownershipKey = JSON.stringify([plan,...ownedMarketplaceIds])
  const reloadWorkshop = useCallback(async () => {
    const k = kalki()
    const library=k.themes?.list().then(setInstalledThemes).catch(()=>undefined)
    const cat=await k.marketplace?.catalog().catch(()=>null)
    if (cat?.ok && Array.isArray(cat.items)) {
      const offers=new Map((cat.items as WorkshopCatalogTheme[]).filter(t=>t.kind==='theme').map(t=>[t.id,t]))
      setCatalogThemes(DESKTOP_MARKETPLACE_THEMES.map(t=>({...t,pricing:offers.get(t.id)?.pricing})))
      setCatalogCurrency(cat.currency==='USD'?'USD':'INR')
    }
    await library
  }, [])

  useEffect(() => {
    void reloadWorkshop()
    return kalki().themes?.onChanged((items) => setInstalledThemes(items ?? []))
  }, [reloadWorkshop,ownershipKey])

  const effectiveOwned = useMemo(
    () => new Set([...ownedMarketplaceIds].map((x) => x.toLowerCase())),
    [ownedMarketplaceIds],
  )

  const installedIds = useMemo(() => new Set(installedThemes.map((t) => t.id.toLowerCase())), [installedThemes])

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return catalogThemes.filter((it) => {
      const finalAmt = it.pricing?.finalAmount ?? it.priceInr ?? Infinity
      const tags = it.tags ?? []
      if (categoryFilter === 'free' && finalAmt > 0) return false
      if (categoryFilter !== 'all' && categoryFilter !== 'free') {
        if (it.category !== categoryFilter && !tags.includes(categoryFilter)) return false
      }
      if (!q) return true
      return (
        it.name.toLowerCase().includes(q) ||
        (it.subtitle || '').toLowerCase().includes(q) ||
        tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [catalogThemes, categoryFilter, searchQuery])

  return (
    <div className="kl-content-in">
      <Group title="Owner Profile">
        <TextInputRow
          title="Your name"
          hint="How KALKI greets and refers to you."
          label="Your name"
          value={cleanOwnerName}
          placeholder="Your name"
          maxLength={60}
          onCommit={(v) => void save({ OWNER_NAME: v || 'YourName' }, 'Name saved')}
        />
        <TextInputRow
          title="Preferred title / address"
          hint="Optional form of address KALKI uses out loud (e.g., Boss, Captain, or leave blank)."
          label="Preferred title"
          value={String(values.OWNER_TITLE ?? '')}
          placeholder="Leave blank or enter title"
          maxLength={50}
          onCommit={(v) => void save({ OWNER_TITLE: v }, 'Title saved')}
        />
        <Row title="Language & voice locale" hint="Used for speech recognition, TTS accent routing, humor localization, and replies.">
          <select
            aria-label="Language and locale"
            value={String(values.STT_LANGUAGE || 'en-IN')}
            onChange={(e) => {
              setVoiceLanguageHint(e.target.value)
              void save({ STT_LANGUAGE: e.target.value }, 'Language updated')
            }}
            className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
          >
            {(LANGUAGES.some(([c]) => c === values.STT_LANGUAGE) || !values.STT_LANGUAGE ? LANGUAGES : [[String(values.STT_LANGUAGE), String(values.STT_LANGUAGE) === 'hi-Latn' ? 'Hinglish (old setting)' : `English (${String(values.STT_LANGUAGE).slice(3)})`], ...LANGUAGES]).map(([code, lbl]) => <option key={code} value={code}>{lbl}</option>)}
          </select>
        </Row>
      </Group>

      <Group title="Location & Weather">
        <Row title="Use device location" hint="Uses Windows GPS/Wi-Fi (never your IP address) for local weather and time context.">
          <Toggle
            label="Use device location"
            on={Boolean(values.USE_DEVICE_LOCATION)}
            onChange={(v) => void save({ USE_DEVICE_LOCATION: v }, v ? 'Device location enabled' : 'Device location disabled')}
          />
        </Row>
        <TextInputRow
          title="City"
          hint="Fallback city for weather and local time."
          label="Owner city"
          value={cleanCity}
          placeholder="City"
          maxLength={100}
          onCommit={(v) => void save({ OWNER_CITY: v || 'YourCity' }, 'City saved')}
        />
        <TextInputRow
          title="State / Region"
          label="Owner state"
          value={cleanState}
          placeholder="State"
          maxLength={100}
          onCommit={(v) => void save({ OWNER_STATE: v || 'YourState' }, 'State saved')}
        />
        <TextInputRow
          title="Country"
          label="Owner country"
          value={cleanCountry}
          placeholder="Country"
          maxLength={100}
          onCommit={(v) => void save({ OWNER_COUNTRY: v || 'YourCountry' }, 'Country saved')}
        />
        <NumberInputRow
          title="Latitude (optional)"
          hint="Manual coordinate (-90 to 90) used when device location is off."
          label="Latitude"
          value={values.LATITUDE as number | null | undefined}
          min={-90}
          max={90}
          step={0.0001}
          allowEmpty
          placeholder="e.g. 19.07"
          onCommit={(v) => void save({ LATITUDE: v }, 'Latitude saved')}
        />
        <NumberInputRow
          title="Longitude (optional)"
          hint="Manual coordinate (-180 to 180) used when device location is off."
          label="Longitude"
          value={values.LONGITUDE as number | null | undefined}
          min={-180}
          max={180}
          step={0.0001}
          allowEmpty
          placeholder="e.g. 72.88"
          onCommit={(v) => void save({ LONGITUDE: v }, 'Longitude saved')}
        />
      </Group>

      <Group title="Theme & Motion">
        <Row title="Appearance mode" hint="Choosing a mode clears the current theme and accent. System follows Windows.">
          <Segmented
            label="Appearance theme"
            value={prefs.theme}
            options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]}
            onChange={(v) => {
              void setPref({ theme: v, palette:'', scene:'', customThemeId:'', accent:'' }, v === 'system' ? 'Following Windows' : `${v === 'light' ? 'Light' : 'Dark'} theme enabled`)
            }}
          />
        </Row>
        <Searchable keywords="theme themes palette live wallpaper engine marketplace pokemon marvel superhero gaming arc reactor spider web matrix synthwave sakura custom image">
          <div className="kl-set-row rule-b py-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[14px] font-medium text-text">
                  <Sparkles size={14} className="text-fil" />
                  <span>Appearance studio</span>
                  {plan !== 'free' && (
                    <span className="rounded-full bg-fil/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-fil">
                      {plan === 'ultra' ? 'Ultra · 35% off' : 'Pro · 20% off'}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[12px] leading-5 text-mut">
                  Choose a look for your desktop and notch, or bring your own wallpaper.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-fil/45 bg-fil/12 px-2.5 py-1.5 text-[11.5px] font-medium text-fil hover:bg-fil/20"
                >
                  <ExternalLink size={12} /> Full Marketplace
                </button>
                <button
                  type="button"
                  disabled={syncingAll}
                  onClick={async () => {
                    play('tick')
                    setSyncingAll(true)
                    await kalki().account.refresh?.().catch(() => undefined)
                    const res = await kalki().marketplace?.sync().catch(() => null)
                    await reloadWorkshop()
                    setSyncingAll(false)
                    flash(res ? `Synced account (${res.synced} new pack${res.synced === 1 ? '' : 's'})` : 'Refreshed library')
                  }}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text disabled:opacity-50"
                >
                  <RefreshCw size={12} className={syncingAll ? 'animate-spin' : ''} /> Sync Purchases
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    play('tick')
                    const res = await kalki().themes?.importWallpaper()
                    if (!res || res.cancelled) return
                    if (res.ok) {
                      const next = await kalki().prefs.get()
                      setPrefs(next)
                      void reloadWorkshop()
                      flash(`Applied wallpaper: ${res.theme?.name}`)
                    } else {
                      flash(res.error || 'Wallpaper import failed')
                    }
                  }}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text"
                >
                  <ImagePlus size={12} /> Custom Wallpaper
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    play('tick')
                    const res = await kalki().themes?.importFile()
                    if (!res || res.cancelled) return
                    if (res.ok) {
                      const next = await kalki().prefs.get()
                      setPrefs(next)
                      void reloadWorkshop()
                      flash(`Imported & applied: ${res.theme?.name}`)
                    } else {
                      flash(res.error || 'Import failed')
                    }
                  }}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text"
                >
                  <FolderUp size={12} /> Import Pack
                </button>
              </div>
            </div>

            {/* Workshop View Switcher + Search */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-inset/70 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['classic', 'Palettes & scenes'],
                  ['discover', `Live Themes (${catalogThemes.length})`],
                  ['library', `My Library (${installedThemes.length})`],
                  ['pets', `Collectible Pets (${MARKETPLACE_PET_SPECIES.length})`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { play('tick'); setWorkshopTab(key) }}
                    className={`rounded-lg px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                      workshopTab === key ? 'bg-fil text-on-fil' : 'text-mut hover:bg-overlay hover:text-text'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                {(prefs.customThemeId || prefs.scene || prefs.palette || prefs.accent) && (
                  <button
                    type="button"
                    onClick={async () => {
                      play('tick')
                      const next = await kalki().prefs.set({ customThemeId: '', scene: '', palette: '', theme: 'system', accent: '' })
                      setPrefs(next)
                      flash('Following Windows')
                    }}
                    className="rounded-lg px-2.5 py-1 text-[11px] text-faint hover:bg-overlay hover:text-text"
                  >
                    Reset to System
                  </button>
                )}
              </div>
              {workshopTab === 'discover' && (
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Pokémon, Marvel, Gaming, Cyber…"
                  aria-label="Search live themes"
                  className="w-60 rounded-lg border border-line bg-raised px-3 py-1 text-[12px] text-text placeholder:text-faint focus:border-fil focus:outline-none"
                />
              )}
            </div>

            {workshopTab==='classic' && <>
              <h3 className="text-sm font-semibold text-text">Palettes</h3>
              <div className="kl-studio-grid">
                {THEMES.map(t=>{
                  const allowed=paletteAllowed(t.id,plan)
                  const active=prefs.palette===t.id&&!prefs.scene&&!prefs.customThemeId
                  return <button type="button" key={t.id} disabled={!allowed} aria-pressed={active}
                    className="kl-pal-card rounded-xl border border-line p-3 text-left" title={t.blurb}
                    onClick={()=>void setPref({palette:t.id,theme:t.polarity,scene:'',customThemeId:'',accent:''},t.name)}>
                    <div className="flex h-16 items-end gap-1 rounded-lg p-2" style={{background:t.tokens.base}}>
                      {[t.tokens.raised,t.tokens.mut,t.tokens.fil,t.tokens.accent2].map((c,i)=><span key={i} className="h-7 flex-1 rounded-md" style={{background:c}}/>)}
                    </div>
                    <div className="mt-2 text-sm">{t.name}</div><span className="text-xs text-mut">{active?'Active':allowed?t.polarity:t.plan+' required'}</span>
                  </button>
                })}
              </div>
              <h3 className="text-sm font-semibold text-text">Illustrated scenes</h3>
              <div className="kl-studio-grid">{SCENES.filter(t=>t.id).map(t=>{
                const allowed=sceneAllowed(t.id,plan)
                return <button key={t.id} type="button" disabled={!allowed} aria-pressed={prefs.scene===t.id}
                  className="kl-pal-card rounded-xl border border-line p-2 text-left" title={t.blurb}
                  onClick={()=>void setPref({scene:t.id,palette:'',customThemeId:'',theme:'dark',accent:''},t.name)}>
                  <div className="kl-scene-mini aspect-video overflow-hidden rounded-lg"><SceneArt scene={t.id} className="size-full"/></div>
                  <div className="mt-2 text-sm">{t.name}</div><span className="text-xs text-mut">{prefs.scene===t.id?'Active':allowed?'Apply scene':t.plan+' required'}</span>
                </button>
              })}</div>
            </>}
            {workshopTab === 'discover' && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {WORKSHOP_CATS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => { play('tick'); setCategoryFilter(cat.id) }}
                      className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                        categoryFilter === cat.id ? 'bg-text font-semibold text-base' : 'bg-overlay text-mut hover:text-text'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {filteredCatalog.length===0 && <p role="status" className="py-6 text-center text-sm text-mut">No matches. Try a different style or clear the filter.</p>}
                <div className="kl-studio-grid">
                  {filteredCatalog.map((item) => {
                    const pack = DESKTOP_MARKETPLACE_THEMES.find(t=>t.id===item.id)
                    const live = pack?.live || item.live || item.liveSpec
                    const polarity = item.polarity || item.themePolarity || 'dark'
                    const price = item.pricing?.finalAmount ?? (catalogCurrency==='USD'?item.priceUsd:item.priceInr) ?? Infinity
                    const isFree = price <= 0 || item.pricing?.isFree === true
                    const isOwned = isFree || effectiveOwned.has(item.id.toLowerCase())
                    const isInstalled = installedIds.has(item.id.toLowerCase())
                    const isActive = isOwned && isInstalled && prefs.customThemeId === item.id && !prefs.scene
                    const busy = busyId === item.id

                    return (
                      <div
                        key={item.id}
                        className={`kl-pal-card group flex flex-col overflow-hidden rounded-xl border ${
                          isActive ? 'is-on border-fil bg-fil/8' : 'border-line bg-raised/70'
                        }`}
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-inset">
                          {live && <LiveShaderArt spec={live} mini className="size-full" />}
                           {pack && <div aria-hidden="true" className="kl-work-sample" style={{background:pack.tokens.glassBg,color:pack.tokens.text}}>
                            <span style={{background:pack.tokens.fil,color:pack.tokens.onFil}}>Focus</span>
                            <strong>25:00</strong>
                            <div>{[25,60,45,90,70,40,85].map((v,i)=><i key={i} style={{height:v+'%',background:i===3?pack.tokens.fil:pack.tokens.mut}}/>)}</div>
                          </div>}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
                          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/80 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
                            <span className="size-1.5 rounded-full" style={{ background: live?.glowA || '#f0a24f' }} />
                            Live · {polarity}
                          </span>
                          <span className={`absolute right-2 top-2 rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold backdrop-blur-sm ${
                            isActive ? 'bg-fil text-on-fil' : isOwned ? 'bg-base text-ok' : 'bg-black/80 text-white'
                          }`}>
                            {isActive ? 'Active' : isOwned ? (isFree ? 'Free' : 'Owned') : MONEY(price, catalogCurrency)}
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-2.5">
                          <div>
                            <div className="truncate text-[14px] font-semibold text-text">{item.name}</div>
                            <p className="m-0 mt-0.5 line-clamp-2 min-h-[28px] text-[12px] leading-3.5 text-mut">
                              {item.subtitle || (live ? `Animated ${live.preset.replace(/-/g, ' ')} shader` : 'Live theme pack')}
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-[11px] text-faint">
                              {item.category || item.tags?.find((t) => t !== 'Live' && t !== 'Dark' && t !== 'Light') || 'Live'}
                            </span>
                            {isOwned ? (
                              <button
                                type="button"
                                disabled={busy || isActive}
                                onClick={async () => {
                                  play('tick')
                                  if (isInstalled) {
                                    const next = await kalki().prefs.set({ customThemeId: item.id, scene: '', theme: polarity, accent: '' })
                                    setPrefs(next)
                                    flash(`Applied ${item.name}`)
                                    return
                                  }
                                  setBusyId(item.id)
                                  const res = await kalki().themes?.installFromSite(item.id).catch(()=>({ok:false,error:'Download unavailable. Try again.'}))
                                  setBusyId('')
                                  if (res?.ok) {
                                    const next = await kalki().prefs.get()
                                    setPrefs(next)
                                    void reloadWorkshop()
                                    flash(`Applied ${item.name}`)
                                  } else {
                                    flash(res?.error || `Install failed for ${item.name}`)
                                  }
                                }}
                                className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-2.5 py-1 text-[11px] font-medium text-on-fil disabled:opacity-50"
                              >
                                {isActive ? <><Check size={11} /> Active</> : busy ? 'Applying…' : isInstalled ? 'Apply' : <><Download size={11} /> Apply</>}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void kalki().openExternal?.(`https://www.getkalki.xyz/marketplace?item=${encodeURIComponent(item.id)}`)}
                                className="kl-btn-press inline-flex items-center gap-1 rounded-lg border border-fil/40 bg-fil/12 px-2.5 py-1 text-[11px] font-medium text-fil hover:bg-fil/20"
                              >
                                Unlock {MONEY(price, catalogCurrency)} <ExternalLink size={10} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            {workshopTab === 'library' && (
              installedThemes.length === 0 ? (
                <div className="rounded-xl border border-subtle bg-inset/60 p-5 text-center text-[12.5px] text-mut">
                  Your library is empty. Switch to <button type="button" onClick={() => setWorkshopTab('discover')} className="font-semibold text-fil underline">Live Themes</button> to download free animated shaders or import your own wallpaper!
                </div>
              ) : (
                <div className="kl-studio-grid">
                  {installedThemes.map((ct) => {
                    const active = prefs.customThemeId === ct.id && !prefs.scene
                    return (
                      <div key={ct.id} className={`overflow-hidden rounded-xl border ${active ? 'border-fil bg-fil/8' : 'border-line bg-raised/70'}`}>
                        <div className="relative aspect-video w-full overflow-hidden bg-inset">
                          {ct.live ? (
                            <LiveShaderArt spec={ct.live} mini className="size-full" />
                          ) : (
                            <div className="size-full" style={{ background: `linear-gradient(135deg, ${ct.tokens.void}, ${ct.tokens.raised}, ${ct.tokens.fil})` }} />
                          )}
                          <span className="absolute left-2 top-2 rounded-full bg-black/80 px-2 py-0.5 font-mono text-[10px] uppercase text-white">
                            {ct.live ? 'Live' : ct.polarity}
                          </span>
                        </div>
                        <div className="p-2.5">
                          <div className="truncate text-[14px] font-semibold text-text">{ct.name}</div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={active}
                              onClick={async () => {
                                const next = await kalki().prefs.set({ customThemeId: ct.id, scene: '', theme: ct.polarity, accent: '' })
                                setPrefs(next)
                                flash(`Applied ${ct.name}`)
                              }}
                              className="rounded-lg bg-fil px-2.5 py-1 text-[11px] font-medium text-on-fil disabled:opacity-50"
                            >
                              {active ? 'Active' : 'Apply Live'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await kalki().themes?.remove(ct.id)
                                if (r?.themes) setInstalledThemes(r.themes)
                                flash(`Removed ${ct.name}`)
                              }}
                              aria-label={`Remove ${ct.name}`}
                              className="rounded-lg p-1 text-mut hover:bg-dng/15 hover:text-dng"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            )}

            {workshopTab === 'pets' && (
              <div className="kl-studio-grid">
                {MARKETPLACE_PET_SPECIES.map((sp) => {
                  const sku = sp.skuId || ''
                  const owned = effectiveOwned.has(sku.toLowerCase())
                  return (
                    <div key={sp.id} className="flex items-center gap-3 rounded-xl border border-line bg-raised/70 p-2.5">
                      <Bolt pose="idle" size={100} paused species={sp.id} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold text-text" title={sp.name}>{sp.name}</div>
                        <p className="m-0 mt-0.5 line-clamp-2 text-[12px] leading-3.5 text-mut">{looks[sp.id]?.[0] ?? sp.blurb}</p>
                        <div className="mt-2">
                          {owned ? (
                            <button type="button" disabled={busyId===sku}
                              className="rounded-lg bg-fil px-3 py-2 text-xs font-medium text-on-fil"
                              onClick={async()=>{
                                setBusyId(sku)
                                try {
                                  await kalki().account.refresh?.().catch(()=>undefined)
                                  const result=await kalki().marketplace?.installFromSite(sku)
                                  if(result?.ok) setPrefs(await kalki().prefs.get())
                                  flash(result?.message || result?.error || 'Companion unavailable')
                                } catch {flash('Could not switch companions')} finally {setBusyId('')}
                              }}>{busyId===sku?'Applying…':'Use companion'}</button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void kalki().openExternal?.(`https://www.getkalki.xyz/marketplace?item=${encodeURIComponent(sku)}`)}
                              className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-2.5 py-1 text-[12px] font-medium text-on-fil"
                            >
                              View pack <ExternalLink size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </Searchable>
        <Row title="Accent colour" hint="Golden hour is the default. The colour is used for buttons, highlights and the sidebar.">
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Accent colour">
            {ACCENTS.map((a) => {
              const on = (prefs.accent ?? '') === a.id
              return (
                <button
                  key={a.name}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={a.name}
                  aria-label={a.name}
                  onClick={() => void setPref({ accent: a.id }, `Accent: ${a.name}`)}
                  className={`kl-btn-press grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-[var(--color-panel)] ${on ? 'ring-2 ring-[var(--color-text)]' : 'ring-1 ring-line hover:ring-lst'}`}
                  style={{ background: `radial-gradient(circle at 35% 30%, #fff6e6 0%, ${a.hex} 55%, ${a.hex} 100%)` }}
                >
                  {on && <span className="size-1.5 rounded-full bg-[#1a1008]/70" aria-hidden="true" />}
                </button>
              )
            })}
            <label className="ml-1 flex items-center gap-1.5 text-[11px] text-mut" title="Custom colour">
              <input
                type="color"
                aria-label="Custom accent colour"
                value={prefs.accent || '#f0a24f'}
                onChange={(e) => void setPref({ accent: e.target.value }, 'Accent saved')}
                className="size-7 cursor-pointer rounded-full border border-line bg-transparent p-0.5"
              />
              Custom
            </label>
          </div>
        </Row>
      </Group>

      <Group title="Startup & Morning Flow">
        <Row title="Start KALKI with Windows" hint="Runs quietly in the tray with your companion and notch.">
          <Toggle label="Start KALKI with Windows" on={prefs.launchAtLogin} onChange={(v) => void setPref({ launchAtLogin: v })} />
        </Row>
        <Row title="Greet on start" hint="Welcome you with a contextual greeting when KALKI starts or wakes.">
          <Toggle
            label="Greet on start"
            on={values.GREET_ON_START !== false}
            onChange={(v) => void save({ GREET_ON_START: v })}
          />
        </Row>
        <Row title="Open browser / UI on wake" hint="Automatically open the interface when waking from sleep.">
          <Toggle
            label="Open browser on wake"
            on={values.OPEN_BROWSER_ON_WAKE !== false}
            onChange={(v) => void save({ OPEN_BROWSER_ON_WAKE: v })}
          />
        </Row>
        <Row title="Daily briefing on start" hint="Read and surface your morning briefing on first launch each day.">
          <Toggle
            label="Daily briefing on start"
            on={values.BRIEFING_ON_START !== false}
            onChange={(v) => void save({ BRIEFING_ON_START: v })}
          />
        </Row>
        <div className="rule-b py-3.5">
          <div className="text-[13.5px] text-text">Briefing sections</div>
          <div className="mt-0.5 text-[12px] text-mut">Choose which blocks appear in your Today &amp; spoken morning briefing.</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {BRIEFING_SECTIONS.map(([id, label]) => {
              const active = briefingSelected.includes(id)
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    play('tick')
                    const next = active
                      ? briefingSelected.filter((x) => x !== id)
                      : [...briefingSelected, id]
                    const ordered = BRIEFING_SECTIONS.map(([k]) => k).filter((k) => next.includes(k))
                    void save({ BRIEFING_SECTIONS: ordered }, `${label} ${active ? 'removed' : 'added'}`)
                  }}
                  className={`rounded-full border px-3 py-1 text-[12px] transition-colors ${
                    active
                      ? 'border-fil bg-fil/15 text-text font-medium'
                      : 'border-line bg-raised text-mut hover:text-t2'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </Group>

      <Group title="Hardware Performance">
        <Row title="Low-End PC Mode" hint="Disables heavy Acrylic backdrop blur, frosted glow & shadow filters to boost FPS on older laptops.">
          <Toggle label="Low-End PC Mode" on={Boolean(prefs.lowEndMode)} onChange={(v) => void setPref({ lowEndMode: v }, v ? 'Lightweight graphics enabled' : 'Full glass graphics enabled')} />
        </Row>
        <Row title="Disable GPU acceleration (on restart)" hint="Advanced fallback if transparent overlays glitch or driver crashes occur; restart KALKI after toggling.">
          <Toggle label="Disable GPU acceleration" on={Boolean(prefs.disableGpu)} onChange={(v) => void setPref({ disableGpu: v }, 'Saved — applies next launch')} />
        </Row>
      </Group>
    </div>
  )
}
