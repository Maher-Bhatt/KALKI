/**
 * Tabbed Settings: General (Profile, Audio devices, Talk button, Wake word, Personality),
 * Companion (Floating companion style, Notch, Screen-share protection, Startup),
 * Alerts (Sound/Speak notification preferences), and Account & Cloud Sync.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Bell, Bot, CheckCircle2, Download, KeyRound, Lock, LogOut, RefreshCw, ShieldAlert, Sliders, Trash2, Upload, UserCircle2, Volume2, VolumeX } from 'lucide-react'
import { kalki, type AccountState, type DiagnosticsState, type Prefs, type RageState, type SyncState, type UpdateState } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { speak } from '@/audio/speech'
import { probeMicrophone, setVoiceLanguageHint } from '@/audio/voiceEngine'
import { Companion3DPreview } from '@/components/Companion3DPreview'
import { useStore } from '@/state/store'

type Values = Record<string, unknown>
type SettingsTab = 'general' | 'ai' | 'companion' | 'alerts' | 'account'

interface VoiceCatalogItem {
  id: string
  label: string
  accent: string
  tier: 'free' | 'pro'
  locked: boolean
  desc?: string
}

const DEFAULT_VOICE_CATALOG: VoiceCatalogItem[] = [
  { id: 'en-US-AndrewNeural', label: 'Andrew', accent: 'US Warm', tier: 'free', locked: false },
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava', accent: 'US Expressive', tier: 'pro', locked: true },
  { id: 'en-US-BrianMultilingualNeural', label: 'Brian', accent: 'Multilingual Deep', tier: 'pro', locked: true },
  { id: 'en-US-EmmaMultilingualNeural', label: 'Emma', accent: 'Multilingual Clear', tier: 'pro', locked: true },
  { id: 'en-US-AriaNeural', label: 'Aria', accent: 'US Lively', tier: 'pro', locked: true },
  { id: 'en-IN-NeerjaNeural', label: 'Neerja', accent: 'IN Natural', tier: 'pro', locked: true },
  { id: 'en-US-SteffanNeural', label: 'Steffan', accent: 'US Studio', tier: 'pro', locked: true },
]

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
          className={`rounded-md px-3 py-1.5 text-[12.5px] transition-colors ${v === value ? 'bg-float text-text' : 'text-mut hover:text-t2'}`}>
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

const ALERT_ROWS: Array<[string, string, string]> = [
  ['REMINDER', 'Reminders', 'Chime or speak when a scheduled reminder triggers'],
  ['CALENDAR', 'Upcoming events', '15-minute heads-up before meetings'],
  ['APPROVAL', 'Action approvals', 'Notice when KALKI asks to approve an action'],
  ['SECURITY', 'Security alerts', 'Process or threat warnings from local protection'],
  ['SYSTEM', 'System health', 'High CPU, memory or low disk space alerts'],
]

const SECRET_ROWS: Array<[string, string, string]> = [
  ['GROQ_API_KEY', 'Groq API key', 'Fast LLM chat & Whisper voice transcription (gsk_...)'],
  ['OPENAI_API_KEY', 'OpenAI API key', 'GPT models, Whisper & DALL-E image generation (sk-...)'],
  ['GEMINI_API_KEY', 'Google Gemini key', 'Gemini models, vision & Imagen generation'],
  ['ANTHROPIC_API_KEY', 'Anthropic API key', 'Claude models'],
  ['REPLICATE_API_TOKEN', 'Replicate API token', 'Cloud Flux / SDXL image generation'],
  ['ELEVENLABS_API_KEY', 'ElevenLabs API key', 'Optional neural speech synthesis'],
]

const LANGUAGES = [
  ['en-IN', 'English (India)'],
  ['en-US', 'English (US)'],
  ['en-GB', 'English (UK)'],
  ['hi-Latn', 'Hinglish'],
  ['hi-IN', 'Hindi (हिन्दी)'],
  ['es-ES', 'Spanish (Español)'],
  ['fr-FR', 'French (Français)'],
  ['de-DE', 'German (Deutsch)'],
  ['ja-JP', 'Japanese (日本語)'],
]

const TEST_VOICE_LINES: Record<string, Record<string, string>> = {
  'hi-Latn': {
    savage: 'Mic aur speaker dono tight hain bhai — ab seedha kaam bata, scene set kar dete hain.',
    buddy: 'Awaz bilkul clear aa rahi hai — bolo, aaj kya todna hai?',
    calm: 'Audio check clear hai. Jab bolo tab shuru karte hain.',
  },
  'hi-IN': {
    savage: 'आवाज़ पूरी तरह दमदार और साफ़ है — अब फालतू बात छोड़ो और असली काम बताओ।',
    buddy: 'कल्कि की आवाज़ बिल्कुल साफ़ आ रही है — बताइए आज क्या करना है?',
    calm: 'आवाज़ साफ़ और स्थिर है। जब आप तैयार हों तब शुरू करें।',
  },
  'es-ES': {
    savage: 'Audio al cien y con carácter — suelta lo que haga falta que hoy rompemos récords.',
    buddy: 'Prueba de voz de KALKI lista y clara — ¿qué hacemos hoy?',
    calm: 'Audio comprobado con claridad. Listo cuando quieras.',
  },
  'fr-FR': {
    savage: 'Son nickel et niveau max — balance ton vrai problème qu’on règle ça vite.',
    buddy: 'Test audio KALKI parfait — on attaque quoi maintenant ?',
    calm: 'Test vocal clair et posé. Prêt quand tu veux.',
  },
  'de-DE': {
    savage: 'Audio sitzt glasklar — genug geredet, gib mir jetzt die harte Aufgabe.',
    buddy: 'KALKI Soundcheck glasklar — womit legen wir los?',
    calm: 'Sprachausgabe klar und ruhig. Bereit, wenn du es bist.',
  },
  'ja-JP': {
    savage: '音声チェック完了、キレも抜群だ。さあ、本気のタスクを持ってきな。',
    buddy: 'KALKIの音声チェック完了、バッチリ聞こえてるよ！',
    calm: '音声チェック完了です。落ち着いていつでもどうぞ。',
  },
  default: {
    savage: 'Audio check locked and loaded — quit stalling and hand me something worth my CPU.',
    buddy: 'KALKI audio check — loud, warm, and ready whenever you are.',
    calm: 'KALKI voice check complete. Clear and steady.',
  },
}

const STYLE_PRESETS = ['professional', 'casual', 'friendly', 'playful', 'technical', 'minimal'] as const

export function SettingsPage() {
  const sidecar = useStore((s) => s.sidecar)
  const [tab, setTab] = useState<SettingsTab>('general')
  const [values, setValues] = useState<Values | null>(null)
  const [restarting, setRestarting] = useState(false)
  const [secretStatus, setSecretStatus] = useState<Record<string, boolean>>({})
  const [cacheSize, setCacheSize] = useState('')
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({})
  const [testingVoice, setTestingVoice] = useState(false)
  const [voiceCatalog, setVoiceCatalog] = useState<VoiceCatalogItem[]>(DEFAULT_VOICE_CATALOG)
  const [voicePlan, setVoicePlan] = useState<string>('free')
  const [connResult, setConnResult] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const backupRef = useRef<HTMLInputElement>(null)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const [capturing, setCapturing] = useState(false)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [previewSample, setPreviewSample] = useState('')
  const [previewBusy, setPreviewBusy] = useState(false)
  const [shortcutDraft, setShortcutDraft] = useState('Alt+Shift+K')
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [sync, setSync] = useState<SyncState>({ phase: 'idle', lastSyncedAt: null })
  const [updates, setUpdates] = useState<UpdateState | null>(null)
  const [diagnostics, setDiagnostics] = useState<DiagnosticsState | null>(null)
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([])
  const [rageState, setRageState] = useState<RageState | null>(null)
  const [rageConsentOpen, setRageConsentOpen] = useState(false)
  const [showKeyVault, setShowKeyVault] = useState(false)
  const [micDiag, setMicDiag] = useState<{ status: 'idle' | 'testing' | 'ok' | 'error'; detail: string }>({
    status: 'idle',
    detail: '',
  })

  useEffect(() => {
    if (!rageConsentOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setRageConsentOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rageConsentOpen])

  const refreshDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      setInputs(list.filter((d) => d.kind === 'audioinput'))
      setOutputs(list.filter((d) => d.kind === 'audiooutput'))
    } catch {
      /* Permissions may hide device labels until mic is used once. */
    }
  }, [])

  useEffect(() => {
    const k = kalki()
    k.account.get().then(setAccount)
    const offAccount = k.account.onChange(setAccount)
    k.sync.get().then(setSync)
    const offSync = k.sync.onChange(setSync)
    void k.updates?.get().then(setUpdates).catch(() => undefined)
    const offUpdates = k.updates?.onChange(setUpdates) ?? (() => {})
    void k.diagnostics?.get().then(setDiagnostics).catch(() => undefined)
    void k.pet.rageStatus?.().then(setRageState).catch(() => undefined)
    const offRage = k.pet.onRageState?.(setRageState) ?? (() => {})
    void refreshDevices()
    return () => { offAccount(); offSync(); offUpdates(); offRage() }
  }, [refreshDevices])

  const reloadSettings = useCallback(async () => {
    if (sidecar.phase === 'starting') return
    const r = await kalki().get<{ settings?: Values; secretStatus?: Record<string, boolean>; cacheSize?: string }>('/api/settings/get')
    if (!r.ok) {
      setProblem("KALKI's settings couldn't be loaded.")
      return
    }
    setProblem('')
    const v = r.data.settings ?? {}
    setValues(v)
    setSecretStatus(r.data.secretStatus ?? {})
    setCacheSize(r.data.cacheSize ?? '')
    setName(String(v.OWNER_NAME ?? '').replace(/^YourName$/, ''))
    setNotes(String(v.BEHAVIOR_NOTES ?? ''))
    void kalki().get<{ ok?: boolean; plan?: string; voices?: VoiceCatalogItem[] }>('/api/tts/voices').then((vr) => {
      if (vr.ok && vr.data?.voices && Array.isArray(vr.data.voices) && vr.data.voices.length > 0) {
        setVoiceCatalog(vr.data.voices)
        if (vr.data.plan) setVoicePlan(vr.data.plan)
      }
    }).catch(() => undefined)
  }, [sidecar.phase])

  useEffect(() => {
    if (sidecar.phase === 'ready') void reloadSettings()
    kalki().prefs.get().then((p) => {
      setPrefs(p)
      if (p.companionShortcut) setShortcutDraft(p.companionShortcut)
    })
    return kalki().prefs.onChange(setPrefs)
  }, [reloadSettings, sidecar.phase])

  const flash = (text: string) => {
    setSaved(text)
    setTimeout(() => setSaved((s) => (s === text ? '' : s)), 1800)
  }

  const save = async (patch: Values, message = 'Saved') => {
    setProblem('')
    const r = await kalki().post<{ ok?: boolean; error?: string; secretStatus?: Record<string, boolean> }>('/api/settings/save', patch)
    if (!r.ok || r.data?.ok === false) { setProblem(r.data?.error || "That couldn't be saved."); return }
    setValues((v) => ({ ...(v ?? {}), ...patch }))
    if (r.data?.secretStatus) setSecretStatus(r.data.secretStatus)
    flash(message)
    void kalki().account.sync()
  }

  const clearSecretKey = async (key: string, label: string) => {
    setProblem('')
    const r = await kalki().post<{ ok?: boolean; error?: string; secretStatus?: Record<string, boolean> }>('/api/settings/save', { clearKeys: [key] })
    if (!r.ok || r.data?.ok === false) { setProblem(r.data?.error || "Couldn't clear key."); return }
    if (r.data?.secretStatus) setSecretStatus(r.data.secretStatus)
    flash(`${label} cleared`)
  }

  const exportBackup = async () => {
    play('tick')
    const r = await kalki().get<Record<string, unknown>>('/api/settings/export')
    const payload = r.ok && r.data && r.data.ok !== false ? r.data : (values ?? {})
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kalki_backup_${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    flash('Backup exported (secrets excluded)')
  }

  const importBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setProblem('Backup file must be a JSON object.')
        return
      }
      await save(parsed as Values, 'Backup restored')
      await reloadSettings()
    } catch {
      setProblem('Could not read that backup file.')
    }
  }

  const setPref = async (patch: Partial<Prefs>, message = 'Saved') => {
    setPrefs(await kalki().prefs.set(patch))
    flash(message)
  }

  const toggleWakeWord = async (on: boolean) => {
    await setPref({ wakeWordEnabled: on }, on ? 'Wake word on' : 'Push-to-talk active')
    await save({ LISTEN_MODE: on ? 'always' : 'push' }, on ? 'Wake word enabled' : 'Push-to-talk saved')
    await kalki().post(on ? '/api/listener/resume' : '/api/listener/pause', {})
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
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div className="glass-card max-w-[420px] space-y-3 p-6">
          <p className="m-0 text-[14px] text-t2">
            {sidecar.phase === 'starting' ? 'Connecting to KALKI service…' : (problem || sidecar.detail || 'Loading settings…')}
          </p>
          {sidecar.phase !== 'starting' && (
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => void reloadSettings()}
                className="surface-pill rounded-lg px-3 py-1.5 text-[12.5px] text-text">Retry</button>
              {kalki().sidecarRestart && (
                <button type="button" disabled={restarting}
                  onClick={async () => { setRestarting(true); await kalki().sidecarRestart?.(); setRestarting(false); void reloadSettings() }}
                  className="rounded-lg bg-fil px-3 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40">
                  {restarting ? 'Restarting…' : 'Restart Service'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  const persona = ['buddy', 'savage', 'calm'].includes(String(values.PERSONA)) ? String(values.PERSONA) : values.ROAST_MODE ? 'savage' : 'buddy'
  const humor = [0, 1, 2].includes(Number(values.HUMOR_LEVEL)) ? Number(values.HUMOR_LEVEL) : 1
  const length = ['short', 'normal', 'detailed'].includes(String(values.REPLY_LENGTH)) ? String(values.REPLY_LENGTH) : 'normal'

  const TABS: Array<[SettingsTab, string, typeof Sliders]> = [
    ['general', 'General', Sliders],
    ['ai', 'AI & Keys', KeyRound],
    ['companion', 'Companion', Bot],
    ['alerts', 'Alerts', Bell],
    ['account', 'Account', UserCircle2],
  ]

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[780px] px-10 py-8 kl-content-in">
        <div className="mb-5 flex items-end justify-between">
          <h1 className="m-0 font-display text-[26px] font-semibold text-text">Settings</h1>
          <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{saved}</span>
        </div>

        <div
          role="tablist"
          aria-label="Settings categories"
          className="rule-b mb-7 flex gap-1"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            const ids = TABS.map(([id]) => id)
            const cur = ids.indexOf(tab)
            const next = ids[(cur + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]
            play('tick')
            setTab(next)
          }}
        >
          {TABS.map(([id, label, Icon]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
              onClick={() => { play('tick'); setTab(id) }}
              className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-[13px] transition-colors ${tab === id ? 'text-text' : 'text-mut hover:text-t2'}`}>
              <Icon size={14} aria-hidden="true" />
              {label}
              {tab === id && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-fil" />}
            </button>
          ))}
        </div>

        {problem && <p role="alert" className="mb-6 rounded-lg border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">{problem}</p>}

        {tab === 'general' && (
          <div className="kl-content-in">
            <Group title="You">
              <Row title="Your name" hint="How KALKI greets you.">
                <form onSubmit={(e) => { e.preventDefault(); void save({ OWNER_NAME: name.trim() }, 'Name saved') }}>
                  <input aria-label="Your name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)}
                    onBlur={() => { if (name.trim() !== String(values.OWNER_NAME ?? '')) void save({ OWNER_NAME: name.trim() }, 'Name saved') }}
                    className="w-56 rounded-lg border border-line bg-inset px-3 py-1.5 text-[13px] text-text outline-none focus:border-lst" />
                </form>
              </Row>
              <Row title="Appearance" hint="Choose dark near-black or warm light interface.">
                <Segmented label="Appearance theme" value={prefs.theme} options={[['dark', 'Dark'], ['light', 'Light']]}
                  onChange={(v) => void setPref({ theme: v }, `${v === 'light' ? 'Light' : 'Dark'} theme enabled`)} />
              </Row>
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
                  {LANGUAGES.map(([code, lbl]) => <option key={code} value={code}>{lbl}</option>)}
                </select>
              </Row>
            </Group>

            <Group title="Audio">
              <Row title="Microphone" hint="Used when you hold your talk button.">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Microphone"
                    value={prefs.inputDeviceId}
                    onChange={(e) => void setPref({ inputDeviceId: e.target.value }, 'Microphone updated')}
                    className="max-w-[240px] rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
                  >
                    <option value="">System default</option>
                    {inputs.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>
                    ))}
                  </select>
                  <button type="button" aria-label="Refresh audio devices" onClick={() => void refreshDevices()}
                    className="rounded-lg bg-raised p-2 text-mut hover:bg-overlay hover:text-text"><RefreshCw size={13} /></button>
                </div>
              </Row>
              <Row title="Output device" hint="Where KALKI's voice replies play.">
                <select
                  aria-label="Output device"
                  value={prefs.outputDeviceId}
                  onChange={(e) => void setPref({ outputDeviceId: e.target.value }, 'Speaker updated')}
                  className="max-w-[240px] rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
                >
                  <option value="">System default</option>
                  {outputs.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Speaker ${i + 1}`}</option>
                  ))}
                </select>
              </Row>
              <Row title="Speaking volume" hint="Loudness of spoken replies.">
                <div className="flex items-center gap-3">
                  <button type="button" aria-label={prefs.speechMuted ? 'Unmute speech' : 'Mute speech'}
                    onClick={() => void setPref({ speechMuted: !prefs.speechMuted })}
                    className="rounded-lg bg-raised p-1.5 text-t2 hover:bg-overlay">
                    {prefs.speechMuted ? <VolumeX size={14} className="text-dng" /> : <Volume2 size={14} />}
                  </button>
                  <input type="range" min={0} max={100} value={prefs.speechMuted ? 0 : prefs.speechVolume}
                    onChange={(e) => void setPref({ speechVolume: Number(e.target.value), speechMuted: false })}
                    className="w-36 accent-[var(--color-fil)]" />
                  <span className="w-10 text-right font-mono text-[12px] text-t2">{prefs.speechMuted ? '0%' : `${prefs.speechVolume}%`}</span>
                  <button
                    type="button"
                    disabled={testingVoice}
                    onClick={() => {
                      setTestingVoice(true)
                      const langKey = String(values.STT_LANGUAGE || 'en-IN')
                      const pool = TEST_VOICE_LINES[langKey] ?? TEST_VOICE_LINES.default
                      const sampleLine = pool[persona] ?? pool.buddy
                      void speak(sampleLine, () => undefined, {
                        muted: prefs.speechMuted,
                        volume: prefs.speechVolume,
                        outputDeviceId: prefs.outputDeviceId,
                        texture: prefs.voiceTexture ?? 'natural',
                      }).then((p) => (p ? p.done : Promise.resolve())).finally(() => setTestingVoice(false))
                    }}
                    className="rounded-lg bg-raised px-2.5 py-1 text-[12px] text-t2 hover:bg-overlay disabled:opacity-40"
                  >
                    {testingVoice ? 'Playing…' : 'Test voice'}
                  </button>
                </div>
              </Row>
            </Group>

            <Group title="Talking">
              <Row title="Talk button" hint={prefs.hotkeyAvailable === false ? "This PC doesn't allow a global talk button. Click the companion to talk instead." : 'Hold it from any app, say what you need, let go.'}>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-line px-2.5 py-1 font-mono text-[12px] text-t2">
                    {capturing ? 'Press a key…' : prefs.talkKey?.label ?? 'Not set'}
                  </span>
                  <button type="button" disabled={capturing || prefs.hotkeyAvailable === false} onClick={() => void captureKey()}
                    className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">Change</button>
                </div>
              </Row>
              <Row title="Wake word listener" hint="Keep background voice wake listener active.">
                <Toggle label="Wake word listener" on={prefs.wakeWordEnabled} onChange={(v) => void toggleWakeWord(v)} />
              </Row>
              <Row title="Keep microphone warm" hint="Hold microphone ready between turns so talking starts immediately with zero startup delay.">
                <Toggle label="Keep microphone warm" on={prefs.keepMicWarm !== false} onChange={(v) => void setPref({ keepMicWarm: v })} />
              </Row>
              <Row
                title="Live Mic & Talk Button Diagnostics"
                hint={
                  micDiag.detail ||
                  'Test live microphone pickup level and verify Mouse 5 / hotkey capture readiness.'
                }
              >
                <div className="flex items-center gap-2">
                  {micDiag.status === 'ok' && (
                    <span className="rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10.5px] text-ok">READY</span>
                  )}
                  {micDiag.status === 'error' && (
                    <span className="rounded-full bg-dng/15 px-2 py-0.5 font-mono text-[10.5px] text-dng">ISSUE</span>
                  )}
                  <button
                    type="button"
                    disabled={micDiag.status === 'testing'}
                    onClick={async () => {
                      play('tick')
                      setMicDiag({ status: 'testing', detail: 'Listening for 1.2s — speak normally…' })
                      const [probe, hookDiag] = await Promise.all([
                        probeMicrophone(1200, prefs.inputDeviceId),
                        kalki().voice.diag?.().catch(() => null) ?? Promise.resolve(null),
                      ])
                      const hookStr = hookDiag
                        ? `Hook: ${hookDiag.uiohookStarted ? 'uIOhook' : ''}${hookDiag.uiohookStarted && hookDiag.win32FallbackActive ? '+' : ''}${hookDiag.win32FallbackActive ? 'Win32' : ''}${!hookDiag.uiohookStarted && !hookDiag.win32FallbackActive ? 'Unavailable' : ''}${hookDiag.uipiBlocked ? ' (foreground app elevated)' : ''}`
                        : 'Hook: ready'
                      if (!probe.ok) {
                        setMicDiag({ status: 'error', detail: `${probe.error || 'Mic unavailable'} · ${hookStr}` })
                        return
                      }
                      const rmsPct = Math.round(probe.rms * 1000) / 10
                      setMicDiag({
                        status: 'ok',
                        detail: `${probe.label} · peak ${rmsPct}% · ${hookStr}`,
                      })
                      void refreshDevices()
                    }}
                    className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-45"
                  >
                    {micDiag.status === 'testing' ? 'Testing mic…' : 'Test Mic & Hook'}
                  </button>
                </div>
              </Row>
              <Row title="Interface sounds" hint="Soft cues when KALKI starts and stops listening, and when an answer is ready.">
                <Toggle label="Interface sounds" on={prefs.sounds} onChange={(v) => void setPref({ sounds: v })} />
              </Row>
            </Group>

            <Group title="Personality & Behaviour">
              <Row title="Persona" hint={persona === 'savage' ? 'Badass Pro Max — fearless swagger, lethal wit, zero fluff across every language.' : persona === 'calm' ? 'Laid-back and low-key. Says what matters.' : 'Warm, encouraging and on your side.'}>
                <Segmented label="Persona" value={persona} options={[['buddy', 'Buddy'], ['savage', 'Savage'], ['calm', 'Calm']]}
                  onChange={(v) => void save({ PERSONA: v, ROAST_MODE: v === 'savage' }, 'Persona saved')} />
              </Row>
              <Row title="Style preset" hint="Fine-tunes tone & formatting across workspaces.">
                <select
                  aria-label="Style preset"
                  value={String(values.STYLE_PRESET ?? '')}
                  onChange={(e) => void save({ STYLE_PRESET: e.target.value }, 'Style preset saved')}
                  className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] capitalize text-text outline-none"
                >
                  <option value="">Persona pure (Default)</option>
                  {STYLE_PRESETS.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
                </select>
              </Row>
              <Row title="Humour" hint="Slide between strictly serious (0), balanced wit (1), and expressive playfulness (2).">
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={1}
                    aria-label="Humour slider"
                    value={humor}
                    onChange={(e) => void save({ HUMOR_LEVEL: Number(e.target.value) }, 'Humour saved')}
                    className="w-32 accent-[var(--color-fil)]"
                  />
                  <span className="w-14 text-right font-mono text-[11.5px] text-t2">
                    {humor === 0 ? 'None' : humor === 1 ? 'Light' : 'High'}
                  </span>
                </div>
              </Row>
              <Row title="Reply length" hint="How much KALKI says when it answers.">
                <Segmented label="Reply length" value={length} options={[['short', 'Short'], ['normal', 'Normal'], ['detailed', 'Detailed']]}
                  onChange={(v) => void save({ REPLY_LENGTH: v }, 'Reply length saved')} />
              </Row>
              <Row title="Proactive interactions" hint="Allow KALKI to offer contextual check-ins when a focus timer or milestone finishes.">
                <Toggle label="Proactive interactions" on={values.PROACTIVE_INTERACTIONS !== false}
                  onChange={(v) => void save({ PROACTIVE_INTERACTIONS: v })} />
              </Row>
              <div className="rule-b py-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <label htmlFor="notes" className="text-[13.5px] text-text">Your notes & custom instructions</label>
                    <div className="mt-0.5 text-[12px] text-mut">Anything KALKI should follow or avoid. Up to 800 characters.</div>
                  </div>
                  <span className="font-mono text-[11px] text-faint">{notes.length}/800</span>
                </div>
                <textarea id="notes" rows={3} maxLength={800} value={notes} onChange={(e) => setNotes(e.target.value)}
                  className="w-full resize-none rounded-lg border border-line bg-inset px-3 py-2 text-[13px] leading-5 text-text outline-none focus:border-lst" />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={previewBusy}
                    onClick={() => {
                      play('tick')
                      setPreviewBusy(true)
                      void kalki().post<{ ok?: boolean; preview?: string }>('/api/personality/preview', {
                        persona,
                        humor,
                        replyLength: length,
                        stylePreset: String(values.STYLE_PRESET ?? ''),
                        language: String(values.STT_LANGUAGE || 'en-IN'),
                        notes,
                      }).then((r) => {
                        setPreviewBusy(false)
                        if (r.ok && r.data?.preview) setPreviewSample(r.data.preview)
                      })
                    }}
                    className="surface-pill rounded-lg px-3 py-1 text-[12px] text-t2 hover:text-text"
                  >
                    {previewBusy ? 'Generating…' : 'Preview voice & tone'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotes(String(values.BEHAVIOR_NOTES ?? ''))}
                    className="surface-pill rounded-lg px-3 py-1 text-[12px] text-mut hover:text-text"
                  >
                    Revert
                  </button>
                  <button
                    type="button"
                    onClick={() => void save({ BEHAVIOR_NOTES: notes }, 'Notes saved')}
                    className="rounded-lg bg-fil px-3.5 py-1 text-[12px] font-semibold text-on-fil"
                  >
                    Save Notes
                  </button>
                </div>
                {previewSample && (
                  <div className="rounded-xl border border-fil/30 bg-fil/8 px-3.5 py-2.5 text-[12.5px] text-text">
                    <span className="mr-1.5 font-mono text-[10px] uppercase tracking-wider text-fil">Sample reply:</span>
                    {previewSample}
                  </div>
                )}
              </div>
            </Group>
          </div>
        )}

        {tab === 'ai' && (
          <div className="kl-content-in">
            <Group title="Voice & Model Routing">
              <Row title="Voice synthesis engine" hint="Neural HD keeps one humanized voice online across every device; falls back offline automatically.">
                <Segmented label="TTS engine" value={String(values.TTS_PROVIDER || 'edge')}
                  options={[['edge', 'Neural HD'], ['hybrid', 'Hybrid'], ['sapi', 'Offline Fast'], ['groq', 'Groq'], ['elevenlabs', 'ElevenLabs']]}
                  onChange={(v) => void save({ TTS_PROVIDER: v }, 'TTS engine saved')} />
              </Row>
              <div className="rule-b py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] text-text">KALKI voice</div>
                    <div className="mt-0.5 text-[12px] leading-5 text-mut">
                      {voicePlan === 'pro'
                        ? 'Pro unlocked — choose any neural voice across your devices.'
                        : 'Signature voice on Free / Closed Beta (auto-switches to native regional neural voices when you pick Hindi, Hinglish, Spanish, French, German, or Japanese).'}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-fil">
                    {voicePlan === 'pro' ? 'Pro' : 'Closed Beta · 1 Voice'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {voiceCatalog.map((vc) => {
                    const activeVoice = String(values.TTS_VOICE || 'en-US-AndrewNeural') === vc.id || (vc.id === 'en-US-AndrewNeural' && String(values.TTS_VOICE || '').toLowerCase().includes('andrew'))
                    return (
                      <button
                        key={vc.id}
                        type="button"
                        onClick={() => {
                          play('tick')
                          if (vc.locked) {
                            flash(`${vc.label} unlocks later in KALKI Pro`)
                            return
                          }
                          void save({ TTS_VOICE: vc.id }, `Voice set to ${vc.label}`)
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                          activeVoice
                            ? 'border-fil bg-fil/12 text-text'
                            : vc.locked
                              ? 'border-subtle bg-raised/40 text-mut hover:border-line'
                              : 'border-line bg-raised text-t2 hover:text-text'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-medium">{vc.label}</div>
                          <div className="truncate font-mono text-[10px] text-faint">{vc.accent}</div>
                        </div>
                        {vc.locked && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-fil/15 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-fil">
                            <Lock size={9} /> PRO
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
              <Row title="Emotional voice expression" hint="Automatically inflects tone, pacing, and pitch for excitement, humor, questions, calm, and urgent alerts.">
                <Toggle label="Emotional voice expression" on={values.TTS_EMOTIONS !== false}
                  onChange={(v) => void save({ TTS_EMOTIONS: v }, 'Voice emotion setting saved')} />
              </Row>
              <Row title="Voice output texture" hint="Choose natural warm vocal playback or subtle volume-normalized electronic character resonance.">
                <Segmented
                  label="Voice output texture"
                  value={prefs.voiceTexture || 'natural'}
                  options={[['natural', 'Natural Studio Warm'], ['electronic', 'Electronic DSP']]}
                  onChange={(v) => void setPref({ voiceTexture: v }, `Voice texture: ${v}`)}
                />
              </Row>
              {(String(values.TTS_PROVIDER || 'edge') === 'sapi' || String(values.TTS_PROVIDER || '') === 'hybrid') && (
                <Row title="Offline Windows voice" hint="Instant local fallback when offline.">
                  <Segmented label="Offline Windows voice" value={String(values.TTS_SAPI_VOICE || 'david').toLowerCase().includes('zira') ? 'zira' : 'david'}
                    options={[['david', 'David (Male)'], ['zira', 'Zira (Female)']]}
                    onChange={(v) => void save({ TTS_SAPI_VOICE: v }, 'Offline fallback voice saved')} />
                </Row>
              )}
              <Row title="Chat model route" hint="Choose automatic smart routing or force a specific tier.">
                <Segmented label="Chat model route" value={String(values.MODEL_CHAT || 'auto')}
                  options={[['auto', 'Auto'], ['fast', 'Fast'], ['smart', 'Reasoning'], ['local', 'Local Ollama']]}
                  onChange={(v) => void save({ MODEL_CHAT: v }, 'Model route saved')} />
              </Row>
              {String(values.MODEL_CHAT || 'auto') === 'local' && (
                <Row title="Local Ollama URL" hint="Local Ollama server URL (default http://127.0.0.1:11434).">
                  <input
                    value={String(values.OLLAMA_URL || 'http://127.0.0.1:11434')}
                    onChange={(e) => setValues((v) => ({ ...(v ?? {}), OLLAMA_URL: e.target.value }))}
                    onBlur={(e) => void save({ OLLAMA_URL: e.target.value.trim() }, 'Ollama URL saved')}
                    className="w-60 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
                  />
                </Row>
              )}
              <Row title="Image generation provider" hint="Used in Creative -> Designs. Canvas Studio works even when unconfigured.">
                <Segmented
                  label="Image generation provider"
                  value={String(values.IMAGE_PROVIDER || 'auto') === 'local' ? 'comfyui' : String(values.IMAGE_PROVIDER || 'auto')}
                  options={[['auto', 'Auto'], ['openai', 'OpenAI'], ['gemini', 'Gemini'], ['comfyui', 'Local ComfyUI']]}
                  onChange={(v) => void save({ IMAGE_PROVIDER: v }, 'Image provider saved')}
                />
              </Row>
              {(String(values.IMAGE_PROVIDER || 'auto') === 'comfyui' || String(values.IMAGE_PROVIDER || 'auto') === 'local') && (
                <Row title="Local ComfyUI URL" hint="ComfyUI / local image endpoint (default http://127.0.0.1:8188).">
                  <input
                    value={String(values.LOCAL_IMAGE_URL || 'http://127.0.0.1:8188')}
                    onChange={(e) => setValues((v) => ({ ...(v ?? {}), LOCAL_IMAGE_URL: e.target.value }))}
                    onBlur={(e) => void save({ LOCAL_IMAGE_URL: e.target.value.trim() }, 'Local image URL saved')}
                    className="w-60 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst"
                  />
                </Row>
              )}
            </Group>

            <Group title="Advanced Provider Keys">
              <Row
                title="Bring your own provider API keys"
                hint={`${SECRET_ROWS.filter(([k]) => Boolean(secretStatus[k])).length} local key(s) configured. Optional for power users — KALKI Cloud AI works without manual keys.`}
              >
                <button
                  type="button"
                  aria-expanded={showKeyVault}
                  onClick={() => { play('tick'); setShowKeyVault((v) => !v) }}
                  className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] font-medium text-t2 hover:bg-overlay"
                >
                  {showKeyVault ? 'Hide provider keys' : 'Configure API keys'}
                </button>
              </Row>
              {showKeyVault && SECRET_ROWS.map(([key, label, hint]) => {
                const isSet = Boolean(secretStatus[key])
                const draft = keyDrafts[key] ?? ''
                return (
                  <Row key={key} title={label} hint={hint}>
                    <div className="flex items-center gap-2">
                      {isSet && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10.5px] text-ok">
                          <CheckCircle2 size={11} /> Set
                        </span>
                      )}
                      <input
                        type="password"
                        value={draft}
                        onChange={(e) => setKeyDrafts((d) => ({ ...d, [key]: e.target.value }))}
                        placeholder={isSet ? 'Enter new key to replace…' : 'Paste API key…'}
                        aria-label={label}
                        className="w-52 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none placeholder:text-faint focus:border-lst"
                      />
                      <button
                        type="button"
                        disabled={!draft.trim()}
                        onClick={() => {
                          const val = draft.trim()
                          if (!val) return
                          void save({ [key]: val }, `${label} saved`).then(() => {
                            setSecretStatus((s) => ({ ...s, [key]: true }))
                            setKeyDrafts((d) => ({ ...d, [key]: '' }))
                          })
                        }}
                        className="rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-35"
                      >
                        Save
                      </button>
                      {isSet && (
                        <button
                          type="button"
                          title={`Clear ${label}`}
                          aria-label={`Clear ${label}`}
                          onClick={() => void clearSecretKey(key, label)}
                          className="rounded-lg bg-raised p-1.5 text-mut hover:bg-dng/15 hover:text-dng"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </Row>
                )
              })}
            </Group>

            <Group title="Maintenance">
              <Row title="Verify service connections" hint={connResult || 'Test Groq AI connectivity and inspect Google / Spotify configuration.'}>
                <button
                  type="button"
                  onClick={() => {
                    play('tick')
                    setConnResult('Checking…')
                    void kalki().get<{ ok?: boolean; groq?: string; google?: string; spotify?: string; error?: string }>('/api/settings/test').then((r) => {
                      if (!r.ok) { setConnResult('Connection test failed.'); return }
                      if (r.data?.ok) setConnResult(`Groq: ${r.data.groq} · Google: ${r.data.google} · Spotify: ${r.data.spotify}`)
                      else setConnResult(r.data?.error || 'Groq check failed')
                    })
                  }}
                  className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
                >
                  Test connections
                </button>
              </Row>
              <Row title="Clear temporary cache" hint={cacheSize ? `Current local cache usage: ${cacheSize}` : 'Remove stale TTS audio and search caches without affecting chats or keys.'}>
                <button
                  type="button"
                  onClick={() => {
                    play('tick')
                    void kalki().post<{ ok?: boolean }>('/api/settings/clear_cache', {}).then((r) => {
                      if (r.ok) {
                        setCacheSize('0.00 MB')
                        flash('Cache cleared')
                      }
                    })
                  }}
                  className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
                >
                  Clear cache
                </button>
              </Row>
            </Group>
          </div>
        )}

        {tab === 'companion' && (
          <div className="kl-content-in">
            <Group title="Floating Companion">
              <Companion3DPreview accentColor={prefs.companionAccentColor || '#f97316'} />
              <Row title="Appearance style" hint="Choose animated Obsidian Cat, luminous orb, futuristic Holo-Cat, or custom-accented cat.">
                <Segmented
                  label="Companion style"
                  value={prefs.companionStyle ?? (prefs.companionMode === 'orb' ? 'orb' : 'pet')}
                  options={[['pet', 'Desktop Cat'], ['orb', 'Orb'], ['futuristic', 'Holo-Cat'], ['custom', 'Custom Cat']]}
                  onChange={(v) => void setPref({ companionStyle: v, companionMode: v === 'orb' ? 'orb' : 'pet' }, 'Appearance updated')}
                />
              </Row>
              {(prefs.companionStyle === 'futuristic' || prefs.companionStyle === 'custom') && (
                <Row title="Companion accent colour" hint="Used for the Holo-Cat wireframe, chest visualizer & ambient glow.">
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
                <button type="button" onClick={() => void setPref({ onboarded: false, petVisible: true, petDocked: false, companionVisibility: 'always' }, 'Starting setup…')}
                  className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">Replay</button>
              </Row>
            </Group>

            <Group title="Companion Rage Lock">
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
            </Group>

            <Group title="Dynamic Notch & Privacy">
              <Row title="Notch visibility" hint="The pill at the top of your screen. Expands on hover.">
                <Segmented label="Notch visibility" value={prefs.notchMode} options={[['always', 'Always'], ['hover', 'Reveal at top edge'], ['off', 'Off']]}
                  onChange={(v) => void setPref({ notchMode: v })} />
              </Row>
              <Row title="Display positioning" hint="Centre at the top notch or float cleanly in Desktop corner.">
                <Segmented
                  label="Notch position mode"
                  value={prefs.notchPositionMode || 'notch'}
                  options={[['notch', 'Top Notch'], ['desktop', 'Desktop Mode']]}
                  onChange={(v) => void setPref({ notchPositionMode: v }, 'Notch position updated')}
                />
              </Row>
              <Row title="Hide overlays from screen share" hint="Hides the notch and floating companion from OBS, Discord and screen capture apps.">
                <Toggle label="Hide overlays from screen share" on={prefs.notchContentProtected}
                  onChange={(v) => void setPref({ notchContentProtected: v })} />
              </Row>
              <Row title="Screen awareness permission" hint="Allow KALKI to inspect your active window and screen when asked.">
                <Toggle label="Screen awareness" on={values.ALLOW_SCREEN_AWARENESS !== false}
                  onChange={(v) => void save({ ALLOW_SCREEN_AWARENESS: v })} />
              </Row>
              <Row title="Camera access permission" hint="Optional permission for future camera workflows (disabled by default).">
                <Toggle label="Camera access" on={Boolean(values.CAMERA_ACCESS_ENABLED)}
                  onChange={(v) => void save({ CAMERA_ACCESS_ENABLED: v })} />
              </Row>
              <Row title="Strict integration confirmation" hint="Require explicit confirmation before consequential external actions (go-live, email send, moderation).">
                <Toggle label="Strict integration confirmation" on={values.INTEGRATION_PERMISSIONS_STRICT !== false}
                  onChange={(v) => void save({ INTEGRATION_PERMISSIONS_STRICT: v })} />
              </Row>
              <Row title="Visual screen guide pointer" hint="Fly the companion pointer over highlighted UI buttons during step-by-step walkthroughs.">
                <Toggle label="Visual screen guide pointer" on={prefs.screenGuidePointer !== false}
                  onChange={(v) => void setPref({ screenGuidePointer: v })} />
              </Row>
              <Row title="Cinema Quiet Guard" hint="Pause unsolicited alerts, companion motion, and popups when watching movies or fullscreen video.">
                <Toggle label="Cinema Quiet Guard" on={prefs.cinemaQuietEnabled !== false}
                  onChange={(v) => void setPref({ cinemaQuietEnabled: v }, v ? 'Cinema Quiet Guard enabled' : 'Cinema Quiet Guard disabled')} />
              </Row>
            </Group>

            <Group title="Startup & Performance">
              <Row title="Low-End PC Mode" hint="Disables heavy Acrylic backdrop blur, frosted glow & shadow filters to boost FPS on older laptops.">
                <Toggle label="Low-End PC Mode" on={Boolean(prefs.lowEndMode)} onChange={(v) => void setPref({ lowEndMode: v }, v ? 'Lightweight graphics enabled' : 'Full glass graphics enabled')} />
              </Row>
              <Row title="Disable GPU acceleration (on restart)" hint="Advanced fallback if transparent overlays glitch or driver crashes occur; restart KALKI after toggling.">
                <Toggle label="Disable GPU acceleration" on={Boolean(prefs.disableGpu)} onChange={(v) => void setPref({ disableGpu: v }, 'Saved — applies next launch')} />
              </Row>
              <Row title="Start KALKI with Windows" hint="Runs quietly in the tray with your companion and notch.">
                <Toggle label="Start KALKI with Windows" on={prefs.launchAtLogin} onChange={(v) => void setPref({ launchAtLogin: v })} />
              </Row>
            </Group>
          </div>
        )}

        {tab === 'alerts' && (
          <div className="kl-content-in">
            <Group title="Notification preferences">
              <div className="rule-b grid grid-cols-[1fr_72px_72px] items-center pb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
                <span>Event</span>
                <span className="text-center">Sound</span>
                <span className="text-center">Speak</span>
              </div>
              {ALERT_ROWS.map(([key, label, hint]) => {
                const soundKey = `NOTIFY_${key}_SOUND`
                const speakKey = `NOTIFY_${key}_SPEAK`
                const soundOn = values[soundKey] !== false
                const speakOn = values[speakKey] !== false
                return (
                  <div key={key} className="rule-b grid grid-cols-[1fr_72px_72px] items-center gap-2 py-3.5">
                    <div>
                      <div className="text-[13.5px] text-text">{label}</div>
                      <div className="text-[12px] text-mut">{hint}</div>
                    </div>
                    <div className="flex justify-center">
                      <Toggle label={`${label} sound`} on={soundOn} onChange={(v) => void save({ [soundKey]: v })} />
                    </div>
                    <div className="flex justify-center">
                      <Toggle label={`${label} speak`} on={speakOn} onChange={(v) => void save({ [speakKey]: v })} />
                    </div>
                  </div>
                )
              })}
            </Group>

            <Group title="Sound Governor & Quiet Mode">
              <Row title="Suppress sounds in games & fullscreen" hint="Automatically silences proactive chimes and voice alerts during fullscreen apps or presentations.">
                <Toggle label="Suppress sounds in games & fullscreen" on={values.QUIET_ON_FULLSCREEN !== false}
                  onChange={(v) => void save({ QUIET_ON_FULLSCREEN: v })} />
              </Row>
              <Row title="Quiet hours" hint="Mute scheduled background chimes and spoken notifications overnight.">
                <Toggle label="Quiet hours" on={Boolean(values.QUIET_HOURS_ENABLED)}
                  onChange={(v) => void save({ QUIET_HOURS_ENABLED: v })} />
              </Row>
              {Boolean(values.QUIET_HOURS_ENABLED) && (
                <Row title="Quiet schedule" hint="24-hour window (HH:MM) during which background alerts stay silent.">
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      aria-label="Quiet hours start"
                      value={String(values.QUIET_HOURS_START || '22:30')}
                      onChange={(e) => void save({ QUIET_HOURS_START: e.target.value }, 'Quiet hours updated')}
                      className="rounded-lg border border-line bg-inset px-2.5 py-1 font-mono text-[12px] text-text outline-none"
                    />
                    <span className="text-[12px] text-mut">to</span>
                    <input
                      type="time"
                      aria-label="Quiet hours end"
                      value={String(values.QUIET_HOURS_END || '07:30')}
                      onChange={(e) => void save({ QUIET_HOURS_END: e.target.value }, 'Quiet hours updated')}
                      className="rounded-lg border border-line bg-inset px-2.5 py-1 font-mono text-[12px] text-text outline-none"
                    />
                  </div>
                </Row>
              )}
            </Group>
          </div>
        )}

        {tab === 'account' && (
          <div className="kl-content-in">
            <Group title="Account & Cloud Sync">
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

            <Group title="Updates & Diagnostics">
              <Row
                title={`KALKI Desktop${updates?.currentVersion ? ` v${updates.currentVersion}` : ''}`}
                hint={updates?.detail || 'Checks GitHub Releases automatically when packaged.'}
              >
                <div className="flex items-center gap-2">
                  {updates?.phase === 'downloaded' ? (
                    <button type="button" onClick={() => { play('tick'); void kalki().updates?.install() }}
                      className="rounded-lg bg-fil px-3 py-1.5 text-[12.5px] font-medium text-on-fil hover:opacity-90">
                      Restart &amp; install
                    </button>
                  ) : (
                    <button type="button" disabled={updates?.phase === 'checking' || updates?.phase === 'downloading'}
                      onClick={() => { play('tick'); void kalki().updates?.check().then(setUpdates) }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
                      <RefreshCw size={13} className={updates?.phase === 'checking' || updates?.phase === 'downloading' ? 'animate-spin' : ''} />
                      Check for updates
                    </button>
                  )}
                </div>
              </Row>
              <Row
                title="Share redacted crash reports (opt-in)"
                hint="Usernames, paths, emails, and API tokens are scrubbed before saving locally or uploading when enabled."
              >
                <Toggle
                  label="Share redacted crash reports"
                  on={Boolean(prefs.crashReporting)}
                  onChange={(v) => {
                    void setPref({ crashReporting: v }, v ? 'Opt-in crash reporting enabled' : 'Crash reporting disabled')
                    void kalki().diagnostics?.get().then(setDiagnostics)
                  }}
                />
              </Row>
              <Row
                title="Local crash logs"
                hint={`${diagnostics?.localCount ?? 0} redacted report${(diagnostics?.localCount ?? 0) === 1 ? '' : 's'} stored on this PC.`}
              >
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => { play('tick'); void kalki().diagnostics?.openFolder() }}
                    className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                    Open folder
                  </button>
                  <button type="button" disabled={!diagnostics?.localCount}
                    onClick={() => { play('tick'); void kalki().diagnostics?.clear().then(setDiagnostics) }}
                    className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
                    Clear
                  </button>
                </div>
              </Row>
            </Group>

            <Group title="Backups & Reset">
              <input ref={backupRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void importBackup(e)} />
              <Row title="Settings backup" hint="Export a clean JSON backup (secrets excluded) or restore an earlier backup.">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void exportBackup()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                    <Download size={13} /> Export
                  </button>
                  <button type="button" onClick={() => backupRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                    <Upload size={13} /> Restore
                  </button>
                </div>
              </Row>
              <Row title="Reset settings" hint="Clears saved preferences and OAuth tokens on this PC (keeps local chats and memories).">
                <button
                  type="button"
                  onClick={() => {
                    play('tick')
                    if (!confirmReset) {
                      setConfirmReset(true)
                      setTimeout(() => setConfirmReset(false), 3500)
                      return
                    }
                    setConfirmReset(false)
                    void kalki().post<{ ok?: boolean }>('/api/settings/reset', {}).then((r) => {
                      if (r.ok && r.data?.ok) {
                        flash('Settings reset to defaults')
                        void reloadSettings()
                      }
                    })
                  }}
                  className={`rounded-lg px-3 py-1.5 text-[12.5px] transition ${
                    confirmReset ? 'bg-dng text-white font-medium' : 'bg-raised text-t2 hover:bg-dng/15 hover:text-dng'
                  }`}
                >
                  {confirmReset ? 'Click again to confirm reset' : 'Reset defaults'}
                </button>
              </Row>
            </Group>
          </div>
        )}
      </div>
      {rageConsentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rage-consent-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-[440px] space-y-4 rounded-2xl border border-warn/40 bg-panel p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-warn">
              <ShieldAlert size={18} />
              <h3 id="rage-consent-title" className="m-0 text-[16px] font-semibold text-text">
                Enable Companion PC Lock?
              </h3>
            </div>
            <p className="m-0 text-[13px] leading-5 text-t2">
              When armed, poking KALKI rapidly {prefs.rageLockThreshold ?? 6} times within 12 seconds shows a 3-second glitch countdown and then <strong className="text-text">locks your Windows session</strong> (requiring your Windows PIN or password to sign back in).
            </p>
            <p className="m-0 text-[12px] leading-5 text-mut">
              Safety rules always active: drags, double-clicks to talk, voice sessions, Escape key, and the on-screen Cancel Lock button abort before locking. No screenshots or files are captured.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                autoFocus
                onClick={() => setRageConsentOpen(false)}
                className="min-h-[40px] rounded-xl border border-line bg-raised px-4 py-2 text-[13px] text-t2 hover:bg-overlay"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setRageConsentOpen(false)
                  void setPref(
                    { rageLockEnabled: true, rageLockConsentAt: Date.now(), rageLockConsentVersion: 1 },
                    'Companion rage lock armed',
                  )
                }}
                className="min-h-[40px] rounded-xl bg-warn px-4 py-2 text-[13px] font-semibold text-[#09090b] hover:opacity-90"
              >
                I understand — Enable
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
