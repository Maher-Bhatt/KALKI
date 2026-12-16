import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, ExternalLink, FolderUp, ImagePlus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import type { Plan } from '../../../../shared/entitlement'
import { SceneArt } from '../SceneBackdrop'
import { ACCENTS, THEMES, SCENES, PIXEL_THEMES, paletteAllowed, sceneAllowed, type CustomThemeManifest } from '@/lib/theme'
import { kalki, type Prefs } from '@/lib/bridge'
import { LiveShaderArt } from '@/components/scenes/LiveShaderScenes'
import { setVoiceLanguageHint } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { BRIEFING_SECTIONS, LANGUAGES, type Values } from './settingsData'
import { Group, NumberInputRow, Row, Searchable, Segmented, TextInputRow, Toggle, stringList } from './SettingsControls'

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
  const [workshopTab, setWorkshopTab] = useState<'classic' | 'library'>(() =>
    prefs.customThemeId ? 'library' : 'classic',
  )
  const [installedThemes, setInstalledThemes] = useState<CustomThemeManifest[]>([])
  const [syncingAll, setSyncingAll] = useState(false)

  const reloadLibrary = useCallback(async () => {
    const items = await kalki().themes?.list().catch(() => null)
    if (Array.isArray(items)) setInstalledThemes(items)
  }, [])

  useEffect(() => {
    void reloadLibrary()
    return kalki().themes?.onChanged((items) => setInstalledThemes(items ?? []))
  }, [reloadLibrary])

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
                  <ExternalLink size={12} /> Browse Marketplace
                </button>
                <button
                  type="button"
                  disabled={syncingAll}
                  onClick={async () => {
                    play('tick')
                    setSyncingAll(true)
                    await kalki().account.refresh?.().catch(() => undefined)
                    const res = await kalki().marketplace?.sync().catch(() => null)
                    await reloadLibrary()
                    setSyncingAll(false)
                    if (res && res.synced > 0) setWorkshopTab('library')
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
                      await reloadLibrary()
                      setWorkshopTab('library')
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
                      await reloadLibrary()
                      setWorkshopTab('library')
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

            {/* Clean Settings View Switcher: Built-in Palettes & Scenes vs Downloaded My Library */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-inset/70 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['classic', 'Palettes & scenes'],
                  ['library', `My Library (${installedThemes.length})`],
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
              <section className="space-y-2" aria-label="Pixel landscapes">
                <h3 className="text-sm font-semibold text-text">Pixel landscapes</h3>
                <p className="text-xs text-mut">Included with KALKI. Choose a landscape for the app and notch. Open the notch to see it move.</p>
                <div className="kl-studio-grid">{PIXEL_THEMES.map(t => {
                  const selected = prefs.customThemeId === t.id && !prefs.scene
                  return <button type="button" key={t.id} aria-pressed={selected}
                    className="kl-pal-card rounded-xl border border-line p-2 text-left"
                    onClick={() => void setPref({customThemeId:t.id,scene:'',palette:'',theme:'dark',accent:''},t.name)}>
                    <LiveShaderArt spec={t.live!} mini className="aspect-video w-full rounded-lg"/>
                    <div className="mt-2 flex items-center justify-between text-sm">{t.name}
                      {selected && <span className="text-xs text-accent">Active</span>}</div>
                    <div className="mt-1 text-xs text-mut">{t.blurb}</div>
                  </button>
                })}</div>
              </section>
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
            {workshopTab === 'library' && (
              installedThemes.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-subtle bg-inset/60 p-6 text-center text-[12.5px] text-mut">
                  <p className="m-0 max-w-md">
                    Your theme library is empty. Claim free live packs or unlock custom themes on{' '}
                    <button
                      type="button"
                      onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
                      className="font-semibold text-fil underline"
                    >
                      getkalki.xyz/marketplace
                    </button>
                    , then click Install in KALKI or Sync Purchases.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
                      className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[11.5px] font-medium text-on-fil"
                    >
                      <ExternalLink size={12} /> Open Marketplace
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        play('tick')
                        setSyncingAll(true)
                        await kalki().account.refresh?.().catch(() => undefined)
                        const res = await kalki().marketplace?.sync().catch(() => null)
                        await reloadLibrary()
                        setSyncingAll(false)
                        flash(res ? `Synced account (${res.synced} new pack${res.synced === 1 ? '' : 's'})` : 'Refreshed library')
                      }}
                      className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-3 py-1.5 text-[11.5px] text-t2 hover:text-text"
                    >
                      <RefreshCw size={12} /> Sync Purchases
                    </button>
                  </div>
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
                          {active && (
                            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-fil px-2 py-0.5 font-mono text-[9px] font-semibold text-on-fil">
                              <Check size={9} /> Active
                            </span>
                          )}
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
