/**
 * Settings, as hairline-ruled rows: what it is on the left, the control on the right.
 * Personal settings go to KALKI's service (/api/settings/save); window, pet, notch and
 * talk-button settings belong to this app (prefs). Everything else is in classic KALKI.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, LogOut, RefreshCw } from 'lucide-react'
import { kalki, type AccountState, type Prefs, type SyncState } from '@/lib/bridge'
import { play } from '@/audio/sfx'

type Values = Record<string, unknown>

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rule-b flex items-center gap-6 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] text-text">{title}</div>
        {hint && <div className="mt-0.5 text-[12px] leading-5 text-mut">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-faint">{title}</h2>
      {children}
    </section>
  )
}

function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg bg-raised p-0.5">
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value}
          onClick={() => { if (v !== value) { play('tick'); onChange(v) } }}
          className={`rounded-md px-3 py-1.5 text-[12.5px] ${v === value ? 'bg-float text-text' : 'text-mut hover:text-t2'}`}>
          {text}
        </button>
      ))}
    </div>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => { play('tick'); onChange(!on) }}
      className={`relative h-6 w-10 rounded-full transition-colors ${on ? 'bg-fil' : 'bg-float'}`}>
      <span className={`absolute top-1 size-4 rounded-full transition-all ${on ? 'left-5 bg-on-fil' : 'left-1 bg-mut'}`} />
    </button>
  )
}

function formatSyncTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function syncHint(sync: SyncState): string {
  const base = (() => {
    if (sync.phase === 'syncing') return 'Syncing chats…'
    if (sync.phase === 'synced' && sync.lastSyncedAt) return `Chats synced · ${formatSyncTime(sync.lastSyncedAt)}`
    if (sync.phase === 'offline') return sync.lastSyncedAt ? `Sync offline · last synced ${formatSyncTime(sync.lastSyncedAt)}` : 'Sync offline'
    if (sync.phase === 'error') return sync.error || 'Chat sync failed'
    return sync.lastSyncedAt ? `Chats synced · ${formatSyncTime(sync.lastSyncedAt)}` : 'Chats not synced yet'
  })()
  return sync.notice ? `${base} · ${sync.notice}` : base
}

export function SettingsPage() {
  const [values, setValues] = useState<Values | null>(null)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const [capturing, setCapturing] = useState(false)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [sync, setSync] = useState<SyncState>({ phase: 'idle', lastSyncedAt: null })

  useEffect(() => {
    kalki().account.get().then(setAccount)
    const offAccount = kalki().account.onChange(setAccount)
    kalki().sync.get().then(setSync)
    const offSync = kalki().sync.onChange(setSync)
    return () => { offAccount(); offSync() }
  }, [])

  useEffect(() => {
    kalki().get<{ settings?: Values }>('/api/settings/get').then((r) => {
      if (!r.ok) { setProblem("KALKI's settings couldn't be loaded."); return }
      const v = r.data.settings ?? {}
      setValues(v)
      setName(String(v.OWNER_NAME ?? '').replace(/^YourName$/, ''))
      setNotes(String(v.BEHAVIOR_NOTES ?? ''))
    })
    kalki().prefs.get().then(setPrefs)
    return kalki().prefs.onChange(setPrefs)
  }, [])

  const flash = (text: string) => {
    setSaved(text)
    setTimeout(() => setSaved((s) => (s === text ? '' : s)), 1800)
  }

  const save = async (patch: Values, message = 'Saved') => {
    setProblem('')
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/settings/save', patch)
    if (!r.ok || r.data?.ok === false) { setProblem(r.data?.error || "That couldn't be saved."); return }
    setValues((v) => ({ ...(v ?? {}), ...patch }))
    flash(message)
    // Name and personality travel with the account, so a new PC gets them back.
    void kalki().account.sync()
  }

  const setPref = async (patch: Partial<Prefs>, message = 'Saved') => {
    setPrefs(await kalki().prefs.set(patch))
    flash(message)
  }

  const captureKey = async () => {
    setCapturing(true)
    const key = await kalki().prefs.captureKey()
    setCapturing(false)
    if (key) {
      await setPref({ talkKey: key }, `Talk button is ${key.label}`)
      void kalki().account.sync()
    }
  }

  if (!values || !prefs) {
    return <div className="grid flex-1 place-items-center text-mut">{problem || 'Loading settings…'}</div>
  }

  const persona = ['buddy', 'savage', 'calm'].includes(String(values.PERSONA)) ? String(values.PERSONA) : values.ROAST_MODE ? 'savage' : 'buddy'
  const humor = [0, 1, 2].includes(Number(values.HUMOR_LEVEL)) ? Number(values.HUMOR_LEVEL) : 1
  const length = ['short', 'normal', 'detailed'].includes(String(values.REPLY_LENGTH)) ? String(values.REPLY_LENGTH) : 'normal'

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-10 py-9">
        <div className="mb-8 flex items-end justify-between">
          <h1 className="m-0 font-display text-[26px] font-semibold text-text">Settings</h1>
          <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{saved}</span>
        </div>
        {problem && <p role="alert" className="mb-6 rounded-lg border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">{problem}</p>}

        <Group title="Account">
          {account.phase === 'signedIn' ? (
            <Row title={account.user.name}
              hint={`${account.user.email}${account.offline ? ' · offline, using your saved sign-in' : ''} · ${syncHint(sync)}`}>
              <div className="flex items-center gap-2.5">
                {account.user.imageUrl && <img src={account.user.imageUrl} alt="" className="size-9 rounded-full" />}
                <button type="button" disabled={sync.phase === 'syncing'} onClick={() => { play('tick'); void kalki().sync.now() }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
                  <RefreshCw size={13} className={sync.phase === 'syncing' ? 'animate-spin' : ''} /> Sync now
                </button>
                <button type="button" onClick={() => void kalki().account.signOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                  <LogOut size={13} /> Sign out
                </button>
              </div>
            </Row>
          ) : (
            <Row title="Not signed in" hint="Sign in to keep your setup when you move to a new PC."><span /></Row>
          )}
        </Group>

        <Group title="You">
          <Row title="Your name" hint="How KALKI greets you.">
            <form onSubmit={(e) => { e.preventDefault(); void save({ OWNER_NAME: name.trim() }, 'Name saved') }}>
              <input aria-label="Your name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)}
                onBlur={() => { if (name.trim() !== String(values.OWNER_NAME ?? '')) void save({ OWNER_NAME: name.trim() }, 'Name saved') }}
                className="w-56 rounded-lg border border-line bg-inset px-3 py-1.5 text-[13px] text-text outline-none focus:border-lst" />
            </form>
          </Row>
        </Group>

        <Group title="Personality">
          <Row title="Persona" hint={persona === 'savage' ? 'Blunt, witty and free to swear. The AI service still applies its own rules.' : persona === 'calm' ? 'Laid-back and low-key. Says what matters.' : 'Warm, encouraging and on your side.'}>
            <Segmented label="Persona" value={persona} options={[['buddy', 'Buddy'], ['savage', 'Savage'], ['calm', 'Calm']]}
              onChange={(v) => void save({ PERSONA: v, ROAST_MODE: v === 'savage' }, 'Persona saved')} />
          </Row>
          <Row title="Humour" hint="How playful KALKI is.">
            <Segmented label="Humour" value={humor} options={[[0, 'None'], [1, 'Light'], [2, 'High']]}
              onChange={(v) => void save({ HUMOR_LEVEL: v }, 'Humour saved')} />
          </Row>
          <Row title="Reply length" hint="How much KALKI says when it answers.">
            <Segmented label="Reply length" value={length} options={[['short', 'Short'], ['normal', 'Normal'], ['detailed', 'Detailed']]}
              onChange={(v) => void save({ REPLY_LENGTH: v }, 'Reply length saved')} />
          </Row>
          <div className="rule-b py-3.5">
            <label htmlFor="notes" className="text-[13.5px] text-text">Your notes for KALKI</label>
            <div className="mt-0.5 text-[12px] text-mut">Anything it should know, like topics to avoid. Up to 800 characters.</div>
            <textarea id="notes" rows={3} maxLength={800} value={notes} onChange={(e) => setNotes(e.target.value)}
              onBlur={() => { if (notes !== String(values.BEHAVIOR_NOTES ?? '')) void save({ BEHAVIOR_NOTES: notes }, 'Notes saved') }}
              className="mt-2 w-full resize-none rounded-lg border border-line bg-inset px-3 py-2 text-[13px] leading-5 text-text outline-none focus:border-lst" />
            <div className="text-right font-mono text-[11px] text-faint">{notes.length}/800</div>
          </div>
        </Group>

        <Group title="Talking">
          <Row title="Talk button" hint={prefs.hotkeyAvailable === false ? "This PC doesn't allow a global talk button. Click the pet to talk instead." : 'Hold it from any app, say what you need, let go. A mouse side button works great.'}>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-line px-2.5 py-1 font-mono text-[12px] text-t2">
                {capturing ? 'Press a key…' : prefs.talkKey?.label ?? 'Not set'}
              </span>
              <button type="button" disabled={capturing || prefs.hotkeyAvailable === false} onClick={() => void captureKey()}
                className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">Change</button>
            </div>
          </Row>
          <Row title="Interface sounds" hint="Soft cues when KALKI starts and stops listening, and when an answer is ready.">
            <Toggle label="Interface sounds" on={prefs.sounds} onChange={(v) => void setPref({ sounds: v })} />
          </Row>
        </Group>

        <Group title="Pet and notch">
          <Row title="Show the pet" hint={prefs.petDocked ? "It's curled up in the notch. Click it there to bring it back out." : 'Drag it anywhere. Drop it into the notch at the top to tuck it away.'}>
            <Toggle label="Show the pet" on={prefs.petVisible} onChange={(v) => void setPref({ petVisible: v })} />
          </Row>
          <Row title="Meet the pet again" hint="Replays the introduction and setup.">
            <button type="button" onClick={() => void setPref({ onboarded: false, petVisible: true, petDocked: false }, 'Say hi!')}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">Replay</button>
          </Row>
          <Row title="Notch" hint="The tab at the top of your screen. It opens when you point at it.">
            <Segmented label="Notch" value={prefs.notchMode} options={[['always', 'Always'], ['hover', 'Only on hover'], ['off', 'Off']]}
              onChange={(v) => void setPref({ notchMode: v })} />
          </Row>
        </Group>

        <Group title="System">
          <Row title="Start KALKI with Windows" hint="Starts quietly in the background with the pet and notch. Applies to the installed app.">
            <Toggle label="Start KALKI with Windows" on={prefs.launchAtLogin} onChange={(v) => void setPref({ launchAtLogin: v })} />
          </Row>
          <Row title="More settings" hint="AI models, keys, integrations, privacy and backups are still in classic KALKI.">
            <button type="button" onClick={() => kalki().openClassic('settings')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
              Open <ExternalLink size={12} />
            </button>
          </Row>
        </Group>
      </div>
    </div>
  )
}
