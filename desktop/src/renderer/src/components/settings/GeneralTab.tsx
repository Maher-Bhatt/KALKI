import { type Dispatch, type SetStateAction } from 'react'
import { Palette } from 'lucide-react'
import { setVoiceLanguageHint } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { type Prefs } from '@/lib/bridge'
import { BRIEFING_SECTIONS, LANGUAGES, type Values } from './settingsData'
import { Group, NumberInputRow, Row, TextInputRow, Toggle, stringList } from './SettingsControls'

export function GeneralTab({
  values,
  prefs,
  save,
  setPref,
  onOpenThemes,
}: {
  values: Values
  prefs: Prefs
  save: (patch: Values, message?: string) => Promise<boolean>
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  onOpenThemes?: () => void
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
        <Row title="App language and voice" hint="Choose the language for the app, voice recognition and replies.">
          <select
            aria-label="Language and locale"
            value={String(values.STT_LANGUAGE || 'en-IN')}
            onChange={(e) => {
              const next = e.target.value
              void save({ STT_LANGUAGE: next }, 'Language updated').then(ok => { if (ok) setVoiceLanguageHint(next) })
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

      <Group title="Appearance & Themes">
        <Row title="Themes, palettes & live scenes" hint="Customize dark/light mode, 15 color palettes, pixel landscapes, and custom wallpapers in Theme Studio.">
          <button
            type="button"
            onClick={() => { play('tick'); onOpenThemes?.() }}
            className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg border border-fil/45 bg-fil/12 px-3 py-1.5 text-[12px] font-medium text-fil hover:bg-fil/20"
          >
            <Palette size={13} /> Open Themes Studio →
          </button>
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
