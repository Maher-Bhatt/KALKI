import { useState, type Dispatch, type SetStateAction } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, ShieldAlert } from 'lucide-react'
import type { Plan } from '../../../../shared/entitlement'
import { petsForPlan, rosterOf } from '../../../../shared/pets'
import { kalki, type Prefs, type RageState } from '@/lib/bridge'
import { usePlan } from '@/lib/plan'
import { play } from '@/audio/sfx'
import { Companion3DPreview } from '@/components/Companion3DPreview'
import { PetRoster } from '@/components/PetRoster'
import type { Values } from './settingsData'
import { CommaListRow, Group, NumberInputRow, Row, Searchable, Segmented, Toggle, stringList } from './SettingsControls'

export function CompanionTab({
  values,
  prefs,
  plan,
  shortcutDraft,
  setShortcutDraft,
  rageState,
  setRageState,
  setRageConsentOpen,
  save,
  setPref,
  flash,
}: {
  values: Values
  prefs: Prefs
  plan: Plan
  shortcutDraft: string
  setShortcutDraft: Dispatch<SetStateAction<string>>
  rageState: RageState | null
  setRageState: Dispatch<SetStateAction<RageState | null>>
  setRageConsentOpen: Dispatch<SetStateAction<boolean>>
  save: (patch: Values, message?: string) => Promise<boolean>
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  flash: (text: string) => void
}) {
  const { ownedMarketplaceIds } = usePlan()
  const [showRageDrawer, setShowRageDrawer] = useState(false)
  const distractionApps = stringList(values.FOCUS_DISTRACTION_APPS, [])

  return (
    <div className="kl-content-in">
      <Group title="Dynamic Notch & Overlay">
        <Row title="Notch visibility" hint="The pill at the top of your screen. Expands on hover.">
          <Segmented label="Notch visibility" value={prefs.notchMode} options={[['always', 'Always'], ['hover', 'Reveal at top edge'], ['off', 'Off']]}
            onChange={(v) => void setPref({ notchMode: v })} />
        </Row>
        <Row title="Hide in fullscreen" hint="Movies, games and slides get the whole screen. The notch and Bolt come back when you leave fullscreen.">
          <Toggle label="Hide in fullscreen" on={prefs.hideInFullscreen !== false}
            onChange={(v) => void setPref({ hideInFullscreen: v })} />
        </Row>
        <Row title="App scenes" hint="A short animation in the notch when you switch to a known app: a cinema intro for movies, a prompt for code, bubbles for chat.">
          <Toggle label="App scenes" on={prefs.appScenes !== false}
            onChange={(v) => void setPref({ appScenes: v })} />
        </Row>
        <Row title="Display positioning" hint="Centre at the top notch or float cleanly in Desktop corner.">
          <Segmented
            label="Notch position mode"
            value={prefs.notchPositionMode || 'notch'}
            options={[['notch', 'Top Notch'], ['desktop', 'Desktop Mode']]}
            onChange={(v) => void setPref({ notchPositionMode: v }, 'Notch position updated')}
          />
        </Row>
        <Row title="Show lyrics" hint="Shows the line being sung under the song in the notch. Looks up the song title and artist on lrclib.net (free) and keeps the lyrics on this PC.">
          <Toggle label="Show lyrics" on={prefs.lyrics !== false}
            onChange={(v) => void setPref({ lyrics: v }, v ? 'Lyrics on' : 'Lyrics off')} />
        </Row>
        <Row title="First-minute tour" hint="A 15-second look at the notch, Bolt and your talk key, using the real windows.">
          <button type="button" onClick={() => void kalki().tour?.start()}
            className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">Show me around again</button>
        </Row>
        <Row title="App tour" hint="About a minute: KALKI opens every page in turn, says what it's for and what to try, and your pet acts it out.">
          <button type="button" onClick={() => window.dispatchEvent(new Event('kalki:app-tour'))}
            className="kl-btn-press surface-pill rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">Take the app tour</button>
        </Row>
        <Row title="Clipboard history" hint="The notch keeps your last 10 copied texts so you can copy them again. Kept in memory only, never saved or synced, and cleared when you quit. Copies that password managers mark as private are skipped.">
          <Toggle label="Clipboard history" on={prefs.clipboardHistory !== false}
            onChange={(v) => void setPref({ clipboardHistory: v }, v ? 'Clipboard history on' : 'Clipboard history off and cleared')} />
        </Row>
        <Row title="Hide overlays from screen share" hint="Hides the notch and floating companion from OBS, Discord and screen capture apps.">
          <Toggle label="Hide overlays from screen share" on={prefs.notchContentProtected}
            onChange={(v) => void setPref({ notchContentProtected: v })} />
        </Row>
        <Row title="Cinema Quiet Guard" hint="Pause unsolicited alerts, companion motion, and popups when watching movies or fullscreen video.">
          <Toggle
            label="Cinema Quiet Guard"
            on={prefs.cinemaQuietEnabled !== false && values.CINEMA_QUIET_ENABLED !== false}
            onChange={(v) => {
              void setPref({ cinemaQuietEnabled: v }, v ? 'Cinema Quiet Guard enabled' : 'Cinema Quiet Guard disabled')
              void save({ CINEMA_QUIET_ENABLED: v }, v ? 'Cinema Quiet Guard enabled' : 'Cinema Quiet Guard disabled')
            }}
          />
        </Row>
        <Row title="Visual screen guide pointer" hint="Fly the companion pointer over highlighted UI buttons during step-by-step walkthroughs.">
          <Toggle label="Visual screen guide pointer" on={prefs.screenGuidePointer !== false}
            onChange={(v) => void setPref({ screenGuidePointer: v })} />
        </Row>
      </Group>

      <Group title="Focus Automation">
        <Row title="Auto Do-Not-Disturb during focus" hint="Hold non-critical alerts and engage OS quiet mode during active focus sessions.">
          <Toggle
            label="Focus DND"
            on={prefs.focusDndEnabled !== false && values.FOCUS_DND_ENABLED !== false}
            onChange={(v) => {
              void setPref({ focusDndEnabled: v }, 'Focus DND updated')
              void save({ FOCUS_DND_ENABLED: v }, 'Focus DND updated')
            }}
          />
        </Row>
        <NumberInputRow
          title="Pomodoro work duration"
          hint="Length of each focus sprint in minutes (1–240)."
          label="Pomodoro work minutes"
          value={Number(values.FOCUS_POMODORO_WORK_MINS ?? 25)}
          min={1}
          max={240}
          suffix="min"
          onCommit={(v) => { if (v !== null) void save({ FOCUS_POMODORO_WORK_MINS: v }, 'Work duration saved') }}
        />
        <NumberInputRow
          title="Pomodoro break duration"
          hint="Length of each recovery break in minutes (1–60)."
          label="Pomodoro break minutes"
          value={Number(values.FOCUS_POMODORO_BREAK_MINS ?? 5)}
          min={1}
          max={60}
          suffix="min"
          onCommit={(v) => { if (v !== null) void save({ FOCUS_POMODORO_BREAK_MINS: v }, 'Break duration saved') }}
        />
        <CommaListRow
          title="Distraction apps"
          hint="Comma-separated app names (e.g., discord.exe, steam.exe) that trigger a focus nudge."
          label="Focus distraction apps"
          items={distractionApps}
          placeholder="discord.exe, steam.exe"
          onCommit={(next) => void save({ FOCUS_DISTRACTION_APPS: next }, 'Distraction apps saved')}
        />
      </Group>

      <Group title="Desktop companion">
        {(() => {
          const out = petsForPlan(rosterOf(prefs.pets, prefs.petName), prefs.activePet ?? '', plan, ownedMarketplaceIds).active
          return <Companion3DPreview name={out.name} species={out.species} outfit={out.outfit} eyeColor={prefs.companionStyle === 'custom' ? prefs.companionAccentColor || '#62f3ff' : undefined} />
        })()}
        <Searchable keywords="your pets companion bolt name look skin colour add pet send out active marketplace">
          <PetRoster
            plan={plan}
            ownedMarketplaceIds={ownedMarketplaceIds}
            pets={prefs.pets}
            activePet={prefs.activePet}
            petName={prefs.petName}
            save={(patch, message) => setPref(patch, message)}
            flash={flash}
          />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-fil/30 bg-fil/8 px-3.5 py-2.5 text-[12px]">
            <span className="text-t2">Explore 22 companions in varsity jackets, puffers, tailored suits and capes.</span>
            <button
              type="button"
              onClick={() => void kalki().openExternal?.('https://www.getkalki.xyz/marketplace')}
              className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-2.5 py-1 text-[11px] font-medium text-on-fil"
            >
              Browse Collectible Pets <ExternalLink size={11} />
            </button>
          </div>
        </Searchable>
        <Row title="Launch floating desktop pet with KALKI" hint="Controls whether the floating companion opens automatically on startup.">
          <Toggle
            label="Enable desktop pet"
            on={Boolean(prefs?.petVisible) && prefs?.companionVisibility !== 'hidden'}
            onChange={(v) => {
              void setPref({ petVisible: v, companionVisibility: v ? 'always' : 'hidden' }, v ? 'Desktop pet on' : 'Desktop pet off')
            }}
          />
        </Row>
        <Row title="Appearance style" hint="Bolt the robot, a glowing orb, the holographic companion, or Bolt with your own eye colour.">
          <Segmented
            label="Companion style"
            value={prefs.companionStyle ?? (prefs.companionMode === 'orb' ? 'orb' : 'pet')}
            options={[['pet', 'Bolt'], ['orb', 'Orb'], ['futuristic', 'Holo'], ['custom', 'Bolt, my colour']]}
            onChange={(v) => void setPref({ companionStyle: v, companionMode: v === 'orb' ? 'orb' : 'pet' }, 'Appearance updated')}
          />
        </Row>
        {(prefs.companionStyle === 'futuristic' || prefs.companionStyle === 'custom') && (
          <Row title="Companion accent colour" hint="Bolt's eye colour, or the holographic companion's glow.">
            <input
              type="color"
              aria-label="Companion accent colour"
              value={prefs.companionAccentColor || '#38bdf8'}
              onChange={(e) => void setPref({ companionAccentColor: e.target.value })}
              className="size-8 cursor-pointer rounded-lg border border-line bg-transparent p-0.5"
            />
          </Row>
        )}
        <Row title="Visibility mode" hint="Keep companion visible, show only while speaking/acting, or hide completely.">
          <Segmented
            label="Visibility mode"
            value={prefs.companionVisibility ?? (prefs.companionMode === 'interaction' ? 'interaction' : prefs.petVisible ? 'always' : 'hidden')}
            options={[['always', 'Always'], ['interaction', 'Interactions only'], ['hidden', 'Hidden']]}
            onChange={(v) => void setPref({
              companionVisibility: v,
              petVisible: v !== 'hidden',
              companionMode: v === 'interaction' ? 'interaction' : (prefs.companionStyle === 'orb' ? 'orb' : 'pet'),
            }, 'Visibility updated')}
          />
        </Row>
        <Row title="Screen corner placement" hint="Snap the companion to a corner or drag freely for Custom placement.">
          <select
            aria-label="Corner placement"
            value={prefs.companionCorner || 'bottom-right'}
            onChange={(e) => void setPref({ companionCorner: e.target.value as Prefs['companionCorner'] }, 'Corner updated')}
            className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
          >
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="top-right">Top Right</option>
            <option value="top-left">Top Left</option>
            <option value="custom">Custom (free drag)</option>
          </select>
        </Row>
        <Row title="Autonomy behaviour" hint="Controls how often the companion wanders, perches on windows, or lounges on its own.">
          <Segmented
            label="Autonomy level"
            value={prefs.companionAutonomy || 'calm'}
            options={[['off', 'Off'], ['calm', 'Calm'], ['lively', 'Lively']]}
            onChange={(v) => void setPref({ companionAutonomy: v }, 'Autonomy updated')}
          />
        </Row>
        <Row title="Show / Hide shortcut" hint="Global keyboard shortcut to show or hide the companion anywhere.">
          <div className="flex items-center gap-2">
            <input
              aria-label="Show or hide companion shortcut"
              value={shortcutDraft}
              onChange={(e) => setShortcutDraft(e.target.value)}
              placeholder="Alt+Shift+K"
              className="w-36 rounded-lg border border-line bg-inset px-2.5 py-1 font-mono text-[12px] text-text outline-none focus:border-lst"
            />
            <button
              type="button"
              onClick={() => void setPref({ companionShortcut: shortcutDraft.trim() }, 'Companion shortcut saved')}
              className="rounded-lg bg-raised px-3 py-1 text-[12px] text-t2 hover:bg-overlay"
            >
              Apply
            </button>
          </div>
        </Row>
        <Row title="Replay onboarding" hint="Replays the welcome introduction and hardware setup.">
          <button type="button" onClick={() => void setPref({ onboarded: false }, 'Starting setup…')}
            className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">Replay</button>
        </Row>
      </Group>

      {prefs.labsEnabled && <Group title="Fun / Rage Lock">
        <Row
          title="Companion Rage Lock drawer"
          hint={
            prefs.rageLockEnabled && prefs.rageLockConsentAt
              ? `Armed (${prefs.rageLockThreshold ?? 6} pokes) · Click to expand safety controls & preview.`
              : 'Off by default. Optional playful prank that locks Windows after rapid repeated pokes.'
          }
        >
          <button
            type="button"
            aria-expanded={showRageDrawer}
            onClick={() => { play('tick'); setShowRageDrawer((v) => !v) }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] font-medium text-t2 hover:bg-overlay"
          >
            {showRageDrawer ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {showRageDrawer ? 'Hide Rage Lock' : 'Configure Rage Lock'}
          </button>
        </Row>
        {showRageDrawer && (
          <div className="pt-3">
            <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn/10 px-3.5 py-2.5 text-[12.5px] leading-5 text-t2">
              <ShieldAlert size={15} className="mt-0.5 shrink-0 text-warn" />
              <div>
                <span className="font-medium text-text">Optional fun mode (off by default):</span> rapid repeated clicks on the floating companion trigger a 3-second glitch countdown and lock Windows via native LockWorkStation. You will need your Windows PIN or password to resume.
              </div>
            </div>
            <Row
              title="Lock Windows after repeated pokes"
              hint={prefs.rageLockConsentAt ? 'Explicitly consented. Cancels automatically on drag, voice activity, or Escape.' : 'Requires explicit confirmation the first time you arm it.'}
            >
              <Toggle
                label="Lock Windows after repeated pokes"
                on={Boolean(prefs.rageLockEnabled && prefs.rageLockConsentAt)}
                onChange={(nextOn) => {
                  if (nextOn) {
                    setRageConsentOpen(true)
                  } else {
                    void setPref({ rageLockEnabled: false }, 'Rage lock disarmed')
                  }
                }}
              />
            </Row>
            <Row title="Poke threshold" hint="Number of deliberate single clicks within 12 seconds required to trigger.">
              <select
                aria-label="Poke threshold"
                value={prefs.rageLockThreshold ?? 6}
                onChange={(e) => void setPref({ rageLockThreshold: Number(e.target.value) }, 'Threshold updated')}
                className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
              >
                {[5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>{n} pokes</option>
                ))}
              </select>
            </Row>
            <Row title="Countdown & safety guards" hint="Drag, active voice turns, Escape key, or the Cancel Lock button abort immediately.">
              <span className="font-mono text-[12px] text-mut">Fixed 3s · Esc to abort</span>
            </Row>
            <Row title="When it snaps" hint="Lock only, or lock Windows and then put the PC to sleep.">
              <select
                aria-label="Rage action"
                value={prefs.rageLockAction ?? 'lock'}
                onChange={(e) => void setPref({ rageLockAction: e.target.value === 'sleep' ? 'sleep' : 'lock' }, 'Rage action updated')}
                className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
              >
                <option value="lock">Lock the PC</option>
                <option value="sleep">Lock, then sleep</option>
              </select>
            </Row>
            <Row title="Warning & glitch sound" hint="Play volume-capped feedback tones during escalation (respects global Sound toggle).">
              <Toggle
                label="Rage warning & glitch sound"
                on={prefs.rageLockSound !== false}
                onChange={(v) => void setPref({ rageLockSound: v }, 'Rage audio updated')}
              />
            </Row>
            <Row
              title="Safe preview & cooldown"
              hint={
                rageState?.lastOutcome
                  ? `Last status: ${rageState.lastOutcome}`
                  : 'Run the full visual glitch and Escape countdown without actually locking Windows.'
              }
            >
              <div className="flex flex-wrap items-center justify-end gap-2">
                {rageState && rageState.cooldownUntil > Date.now() && (
                  <button
                    type="button"
                    onClick={() => {
                      play('tick')
                      void kalki().pet.rageResetCooldown?.().then(setRageState)
                    }}
                    className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12px] text-mut hover:text-text"
                  >
                    Reset cooldown
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    play('tick')
                    void kalki().pet.rageStartPreview?.().then((res) => {
                      if (res && !res.started && res.block) flash(`Preview skipped (${res.block})`)
                    })
                  }}
                  className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] font-medium text-text hover:bg-overlay"
                >
                  Preview reaction (will NOT lock PC)
                </button>
              </div>
            </Row>
          </div>
        )}
      </Group>}
    </div>
  )
}
