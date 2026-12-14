import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, Download, ExternalLink, FolderUp, Lock, Trash2 } from 'lucide-react'
import { PLAN_LABEL, hasPlan, type Plan } from '../../../../shared/entitlement'
import { ACCENTS, SCENES, THEMES, paletteAllowed, sceneAllowed, type CustomThemeManifest, type PaletteId, type SceneId } from '@/lib/theme'
import { normalizeThemeId } from '../../../../shared/theme'
import { kalki, type Prefs } from '@/lib/bridge'
import { usePlan } from '@/lib/plan'
import { SceneArt } from '@/components/SceneBackdrop'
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
  const { ownedMarketplaceIds } = usePlan()
  const [themeFilter, setThemeFilter] = useState<'all' | 'dark' | 'light' | 'downloaded'>('all')
  const [installedThemes, setInstalledThemes] = useState<CustomThemeManifest[]>([])
  const [syncingThemeId, setSyncingThemeId] = useState('')

  useEffect(() => {
    const k = kalki()
    void k.themes?.list().then((items) => setInstalledThemes(items ?? []))
    return k.themes?.onChanged((items) => setInstalledThemes(items ?? []))
  }, [])

  const activeCanonicalId = prefs.customThemeId ? '' : normalizeThemeId(prefs.palette ?? '')
  const filteredBuiltins = THEMES.filter((t) => themeFilter === 'all' || t.polarity === themeFilter)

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
        <Row title="Appearance mode" hint="Dark, light, or follow Windows (System) and switch when Windows does.">
          <Segmented
            label="Appearance theme"
            value={prefs.theme}
            options={[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]}
            onChange={(v) => {
              void setPref({ theme: v }, v === 'system' ? 'Following Windows' : `${v === 'light' ? 'Light' : 'Dark'} theme enabled`)
            }}
          />
        </Row>
        <Searchable keywords="scene scenes live animated theme themes backdrop background wallpaper premium campfire neon synthwave rain midnight golden amber aurora northern lights space sakura ocean bioluminescent matrix cyber volcano forge blizzard frost snow pookie pink cute hearts kawaii">
          <div className="kl-set-row rule-b py-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-[13.5px] text-text">Live Scenes</div>
                <div className="mt-0.5 text-[12px] leading-5 text-mut">Illustrated, GPU-light animated backdrops behind the app, with frosted glass panels and matching accents. Free includes Campfire; Pro adds 4 more, including Pookie Pink; Ultra unlocks all 12.</div>
              </div>
              {prefs.scene && sceneAllowed(prefs.scene, plan) && (
                <span className="text-[11.5px] text-mut">Scenes use dark mode and their own accent while on.</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Scene">
              {SCENES.map((sc) => {
                const allowed = sceneAllowed(sc.id, plan)
                const on = allowed && (prefs.scene ?? '') === sc.id
                const tier = sc.plan === 'free' ? '' : PLAN_LABEL[sc.plan]
                return (
                  <button
                    key={sc.id || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={allowed ? sc.name : `${sc.name}, included with ${tier}`}
                    onClick={async () => {
                      if (!allowed) { flash(`${sc.name} is included with ${tier}. See Plan to upgrade.`); return }
                      const next = await kalki().prefs.set({ scene: sc.id as SceneId })
                      setPrefs(next)
                      flash((next.scene ?? '') === sc.id ? (sc.id ? `Scene: ${sc.name}` : 'Scene off') : `${sc.name} isn't included in your plan yet.`)
                    }}
                    className={`kl-scene-card kl-btn-press group relative overflow-hidden rounded-2xl text-left ${on ? 'is-on' : ''}`}
                    style={sc.accent ? { ['--card-accent' as string]: sc.accent } : undefined}
                  >
                    <div className="kl-scene-mini relative aspect-[16/10] w-full overflow-hidden bg-inset">
                      {sc.id
                        ? <SceneArt scene={sc.id} className={`size-full transition-transform duration-700 ease-out group-hover:scale-[1.06] ${allowed ? '' : 'opacity-55 saturate-[.4]'}`} />
                        : (
                          <div className="kl-scene-plain grid size-full place-items-center">
                            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-t2">Plain surfaces</span>
                          </div>
                        )}
                      <div className="kl-scene-shade absolute inset-0" aria-hidden="true" />
                      {sc.id && allowed && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-white/90 backdrop-blur-sm">
                          <span className="kl-live-dot size-1.5 rounded-full" style={{ background: sc.accent || '#fff' }} aria-hidden="true" />Live
                        </span>
                      )}
                      {!allowed && (
                        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
                          <Lock size={9} aria-hidden="true" />{tier}
                        </span>
                      )}
                      {on && (
                        <span className="kl-scene-check absolute right-2 top-2 grid size-5 place-items-center rounded-full" aria-hidden="true">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      )}
                      <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5">
                        <div className="flex items-center gap-1.5">
                          {sc.accent && <span className="size-2 rounded-full ring-1 ring-white/40" style={{ background: sc.accent }} aria-hidden="true" />}
                          <span className="text-[13px] font-semibold text-white" style={{ textShadow: '0 1px 6px rgb(0 0 0 / .7)' }}>{sc.name}</span>
                        </div>
                        <div className="mt-0.5 line-clamp-1 text-[10.5px] text-white/70" style={{ textShadow: '0 1px 4px rgb(0 0 0 / .7)' }}>{sc.blurb}</div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </Searchable>
        <Searchable keywords="theme themes palette palettes appearance obsidian alabaster nordic parchment mocha vampire cyan solarized glacier ember linear opal alpenglow rosewater matrix dark light download website">
          <div className="kl-set-row rule-b py-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13.5px] text-text">Curated Themes (15 Free / Pro / Ultra)</div>
                <div className="mt-0.5 text-[12px] leading-5 text-mut">
                  Multi-layer dark &amp; light surfaces with paired accents. Sync any theme pack directly from <code className="font-mono text-t2">getkalki.xyz/themes</code> or import a <code className="font-mono text-t2">.kalkitheme.json</code> pack.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1.5 text-[11.5px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                >
                  <ExternalLink size={12} /> Marketplace
                </button>
                <button
                  type="button"
                  onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/themes')}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-fil/40 bg-fil/12 px-2.5 py-1.5 text-[11.5px] font-medium text-fil hover:bg-fil/20"
                >
                  <ExternalLink size={12} /> Browse getkalki.xyz/themes
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    play('tick')
                    const res = await kalki().themes?.importFile()
                    if (!res || res.cancelled) return
                    flash(res.ok ? `Imported & applied: ${res.theme?.name}` : (res.error || 'Import failed'))
                  }}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-t2 hover:text-text"
                >
                  <FolderUp size={12} /> Import .kalkitheme.json
                </button>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {([
                ['all', `All (${THEMES.length})`],
                ['dark', `Dark (${THEMES.filter((t) => t.polarity === 'dark').length})`],
                ['light', `Light (${THEMES.filter((t) => t.polarity === 'light').length})`],
                ['downloaded', `Synced (${installedThemes.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setThemeFilter(key)}
                  className={`rounded-full px-3 py-1 text-[11.5px] transition-colors ${
                    themeFilter === key ? 'bg-fil font-medium text-on-fil' : 'bg-overlay text-mut hover:text-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {themeFilter === 'downloaded' ? (
              installedThemes.length === 0 ? (
                <div className="rounded-xl border border-subtle bg-inset/60 p-4 text-center text-[12px] text-mut">
                  No custom synced theme packs installed yet. Download any theme from getkalki.xyz/themes or click Sync on a built-in card.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {installedThemes.map((ct) => {
                    const allowed =
                      hasPlan(plan, ct.tier) ||
                      (ct.marketplaceId
                        ? ownedMarketplaceIds.includes(ct.marketplaceId)
                        : ownedMarketplaceIds.includes(ct.id))
                    const active = prefs.customThemeId === ct.id || (!prefs.customThemeId && activeCanonicalId === ct.id)
                    return (
                      <div key={ct.id} className={`rounded-xl border p-3 ${active ? 'border-fil bg-fil/10' : 'border-line bg-raised/70'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] font-medium text-text">{ct.name}</span>
                          <span className="rounded-full bg-overlay px-2 py-0.5 font-mono text-[9.5px] uppercase text-t2">
                            {ct.polarity} · {ct.tier}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <span className="h-3 w-5 rounded" style={{ background: ct.tokens.base, border: '1px solid rgba(128,128,128,0.3)' }} />
                          <span className="h-3 w-5 rounded" style={{ background: ct.tokens.raised }} />
                          <span className="h-3 w-5 rounded" style={{ background: ct.tokens.fil }} />
                          <span className="h-3 w-5 rounded" style={{ background: ct.tokens.accent2 }} />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={!allowed}
                            onClick={async () => {
                              const next = await kalki().prefs.set({ customThemeId: ct.id, theme: ct.polarity, accent: '' })
                              setPrefs(next)
                              flash(`Applied ${ct.name}`)
                            }}
                            className="rounded-lg bg-fil px-2.5 py-1 text-[11px] font-medium text-on-fil disabled:opacity-45"
                          >
                            {active ? 'Active' : allowed ? 'Apply' : `Requires ${ct.tier}`}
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
                    )
                  })}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Curated themes">
                {filteredBuiltins.map((pal) => {
                  const allowed = paletteAllowed(pal.id, plan)
                  const on = allowed && !prefs.customThemeId && activeCanonicalId === pal.id
                  const tier = pal.plan === 'free' ? 'Free' : PLAN_LABEL[pal.plan]
                  const busySync = syncingThemeId === pal.id
                  return (
                    <div
                      key={pal.id}
                      className={`kl-pal-card group flex flex-col overflow-hidden rounded-xl border transition ${
                        on ? 'is-on border-fil bg-fil/8' : 'border-line bg-raised/60'
                      } ${allowed ? '' : 'opacity-70'}`}
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={allowed ? `${pal.name} (${pal.polarity})` : `${pal.name}, included with ${tier}`}
                        onClick={async () => {
                          if (!allowed) {
                            flash(`${pal.name} is included with ${tier}. Upgrade on getkalki.xyz/themes or Plan.`)
                            return
                          }
                          const next = await kalki().prefs.set({
                            palette: pal.id as PaletteId,
                            theme: pal.polarity,
                            customThemeId: '',
                            accent: '',
                          })
                          setPrefs(next)
                          flash(`Theme: ${pal.name}`)
                        }}
                        className="text-left"
                      >
                        <div className="relative flex h-[64px] w-full gap-1.5 p-2" style={{ background: pal.tokens.base }} aria-hidden="true">
                          <span className="flex w-7 flex-col gap-1 rounded-[6px] p-1" style={{ background: pal.tokens.panel, border: `1px solid ${pal.tokens.line}` }}>
                            <span className="h-1.5 rounded-full" style={{ background: pal.tokens.fil }} />
                            <span className="h-1 rounded-full opacity-35" style={{ background: pal.tokens.text }} />
                            <span className="h-1 rounded-full opacity-25" style={{ background: pal.tokens.text }} />
                          </span>
                          <span className="flex flex-1 flex-col gap-1">
                            <span className="flex items-center justify-between gap-1 rounded-[5px] px-1.5 py-1" style={{ background: pal.tokens.raised, border: `1px solid ${pal.tokens.line}` }}>
                              <span className="h-1.5 w-10 rounded-full opacity-70" style={{ background: pal.tokens.text }} />
                              <span className="size-2 rounded-full" style={{ background: pal.tokens.accent2 }} />
                            </span>
                            <span className="flex flex-1 items-end justify-between rounded-[6px] p-1.5" style={{ background: pal.tokens.panel, border: `1px solid ${pal.tokens.line}` }}>
                              <span className="h-1 w-12 rounded-full opacity-35" style={{ background: pal.tokens.mut }} />
                              <span className="h-2.5 w-8 rounded-full" style={{ background: pal.tokens.fil }} />
                            </span>
                          </span>
                          {on && <span className="kl-scene-check absolute right-1.5 top-1.5 grid size-4 place-items-center rounded-full"><Check size={10} strokeWidth={3} /></span>}
                          {!allowed && (
                            <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/65 px-1.5 py-px font-mono text-[8.5px] font-semibold uppercase text-white">
                              <Lock size={8} />{tier}
                            </span>
                          )}
                        </div>
                        <div className="px-2.5 pt-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`truncate text-[12.5px] ${on ? 'font-semibold text-text' : 'font-medium text-t2'}`}>{pal.name}</span>
                            <span className="shrink-0 rounded-full bg-overlay px-1.5 py-px font-mono text-[9px] uppercase text-mut">
                              {pal.polarity} · {tier}
                            </span>
                          </div>
                          <p className="m-0 mt-0.5 line-clamp-2 min-h-[28px] text-[10.5px] leading-3.5 text-faint">{pal.blurb}</p>
                        </div>
                      </button>
                      <div className="mt-1 flex items-center justify-between border-t border-subtle/60 px-2.5 py-1.5">
                        <div className="flex items-center gap-1" aria-hidden="true">
                          {pal.swatch.map((hex) => (
                            <span key={hex} className="size-2.5 rounded-full ring-1 ring-white/15" style={{ background: hex }} />
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={busySync}
                          onClick={async () => {
                            play('tick')
                            setSyncingThemeId(pal.id)
                            const res = await kalki().themes?.installFromSite(pal.id)
                            setSyncingThemeId('')
                            if (res?.ok) {
                              const items = await kalki().themes?.list()
                              if (items) setInstalledThemes(items)
                              flash(`Synced ${pal.name} from getkalki.xyz`)
                            } else {
                              flash(res?.error || `Sync failed for ${pal.name}`)
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-mut hover:bg-overlay hover:text-text disabled:opacity-50"
                        >
                          <Download size={10} /> {busySync ? 'Syncing…' : 'Sync Web'}
                        </button>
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
