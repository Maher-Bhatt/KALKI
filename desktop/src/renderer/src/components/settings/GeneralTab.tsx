import type { Dispatch, SetStateAction } from 'react'
import { Check, Lock } from 'lucide-react'
import { PLAN_LABEL, type Plan } from '../../../../shared/entitlement'
import { ACCENTS, PALETTES, SCENES, paletteAllowed, sceneAllowed, type PaletteId, type SceneId } from '@/lib/theme'
import { kalki, type Prefs } from '@/lib/bridge'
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
        <Row
          title="Dark palette"
          hint={prefs.theme === 'light'
            ? 'Palettes change the dark theme. Switch to Dark or System to see them.'
            : 'Surface palettes for dark mode. Free includes Graphite and Rose Quartz; Pro unlocks 8; Ultra unlocks all 13, including True black and Neon Nocturne.'}
        >
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Dark palette">
            {PALETTES.map((pal) => {
              const allowed = paletteAllowed(pal.id, plan)
              const on = allowed && (prefs.palette ?? '') === pal.id
              const tier = pal.plan === 'free' ? '' : PLAN_LABEL[pal.plan]
              return (
                <button
                  key={pal.name}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={allowed ? pal.name : `${pal.name}, included with ${tier}`}
                  title={allowed ? pal.name : `${pal.name}: included with ${tier}`}
                  onClick={async () => {
                    if (!allowed) {
                      flash(`${pal.name} is included with ${tier}. See Plan to upgrade.`)
                      return
                    }
                    const next = await kalki().prefs.set({ palette: pal.id as PaletteId })
                    setPrefs(next)
                    flash((next.palette ?? '') === pal.id ? `Palette: ${pal.name}` : `${pal.name} isn't included in your plan yet.`)
                  }}
                  className={`kl-pal-card kl-btn-press group w-[118px] overflow-hidden rounded-xl text-left ${on ? 'is-on' : ''} ${allowed ? '' : 'opacity-60'}`}
                >
                  {/* A tiny window in this palette: sidebar, a card and an accent button. */}
                  <span className="relative flex h-[58px] w-full gap-1 p-1.5" style={{ background: pal.swatch[0] }} aria-hidden="true">
                    <span className="flex w-5 flex-col gap-1 rounded-[5px] p-1" style={{ background: pal.swatch[1] }}>
                      <span className="h-1 rounded-full bg-[var(--color-accent)]" />
                      <span className="h-1 rounded-full bg-white/15" />
                      <span className="h-1 rounded-full bg-white/15" />
                    </span>
                    <span className="flex flex-1 flex-col gap-1">
                      <span className="h-2 w-3/4 rounded-full bg-white/20" />
                      <span className="flex-1 rounded-[5px] p-1 ring-1 ring-white/[0.06]" style={{ background: pal.swatch[1] }}>
                        <span className="block h-1 w-2/3 rounded-full bg-white/15" />
                        <span className="mt-1 block h-2 w-7 rounded-full bg-[var(--color-accent)]" />
                      </span>
                    </span>
                    {on && <span className="kl-scene-check absolute right-1 top-1 grid size-4 place-items-center rounded-full"><Check size={10} strokeWidth={3} /></span>}
                    {!allowed && <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-px font-mono text-[8px] font-semibold uppercase text-white"><Lock size={7} />{tier}</span>}
                  </span>
                  <span className={`block truncate px-2 py-1.5 text-[11px] ${on ? 'font-medium text-text' : 'text-t2'}`}>{pal.name}</span>
                </button>
              )
            })}
          </div>
        </Row>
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
