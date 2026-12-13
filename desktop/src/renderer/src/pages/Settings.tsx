/**
 * 7-Tab Categorized Settings:
 *   1. general   — General & Startup (Profile, Location, Language, Theme & Motion, Screensaver, Morning Flow, Performance)
 *   2. voice     — Voice & Audio (Mic & Activation, Speech & Sound Effects, Voice Catalog, Music)
 *   3. ai        — AI & Providers (Personality & Conversation, Models & Routing, Collapsible API Keys & Mail Vault)
 *   4. companion — Companion & Notch (Dynamic Notch & Overlay, Focus Automation, 3D Companion, Collapsed Rage Lock)
 *   5. alerts    — Notifications & Alerts (Master & Quiet Hours, 8-Channel Matrix, System Health Thresholds)
 *   6. privacy   — Privacy & Security (Permissions & Safety, Data Retention & Screen Time, Real-Time Shields link)
 *   7. account   — Account, Backups & Diagnostics (Account & Cloud Sync, Full Profile Backup/Restore, JSON Export/Import, Cache, Reset, Diagnostics)
 */
import { hasPlan, normalizePlan, PLAN_LABEL } from '../../../shared/entitlement'
import { ACCENTS, PALETTES, SCENES, paletteAllowed, sceneAllowed, type PaletteId, type SceneId } from '@/lib/theme'
import { SceneArt } from '@/components/SceneBackdrop'
import { usePlan } from '@/lib/plan'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import {
  Archive, Bell, Bot, Check, CheckCircle2, ChevronDown, ChevronRight, Download,
  FolderOpen, KeyRound, Lock, LogIn, LogOut, Mic, RefreshCw, Search, Shield, X,
  ShieldAlert, Sliders, Trash2, Upload, UserCircle2, Volume2, VolumeX,
} from 'lucide-react'
import {
  kalki,
  type AccountState,
  type DiagnosticsState,
  type Prefs,
  type RageState,
  type SyncState,
  type UpdateState,
} from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { speak } from '@/audio/speech'
import { probeMicrophone, setVoiceLanguageHint } from '@/audio/voiceEngine'
import { Companion3DPreview } from '@/components/Companion3DPreview'
import { PetRoster } from '@/components/PetRoster'
import { petsForPlan, rosterOf } from '../../../shared/pets'
import { useStore } from '@/state/store'
import type { Page } from '@/components/Shell'

type Values = Record<string, unknown>
type SettingsTab = 'general' | 'voice' | 'ai' | 'companion' | 'alerts' | 'privacy' | 'account' | 'labs'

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

const TABS: Array<[SettingsTab, string, typeof Sliders, string]> = [
  ['general', 'General', Sliders, 'Profile, appearance, briefing'],
  ['voice', 'Voice', Mic, 'Talk key, wake word, voices'],
  ['ai', 'AI & Providers', KeyRound, 'Models and your own keys'],
  ['companion', 'Companion', Bot, 'Pets, notch, focus'],
  ['alerts', 'Alerts', Bell, 'Mail, sites, reminders'],
  ['privacy', 'Privacy', Shield, 'Data, sync, Shield'],
  ['account', 'Account', UserCircle2, 'Plan, sign-in, updates'],
  ['labs', 'Labs', ShieldAlert, 'Optional tools and integrations'],
]

/**
 * Settings search. While there's a query every category is rendered, and each Row shows only
 * if its title or hint has every word of the query (or its group's title does). Groups with
 * nothing left hide themselves with CSS (:has), so custom blocks need no wiring.
 */
const SearchCtx = createContext<string[]>([])
const matches = (words: string[], ...text: (string | undefined)[]) => {
  const hay = text.filter(Boolean).join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}

const BRIEFING_SECTIONS: Array<[string, string]> = [
  ['calendar', 'Calendar'],
  ['reminders', 'Reminders'],
  ['tasks', 'Tasks'],
  ['mail', 'Mail'],
  ['sites', 'Watched Sites'],
  ['screen_time', 'Screen Time'],
  ['weather', 'Weather'],
]


const ALERT_ROWS: Array<[string, string, string]> = [
  ['REMINDER', 'Reminders', 'Chime or speak when a scheduled reminder triggers'],
  ['CALENDAR', 'Calendar events', '15-minute heads-up before upcoming meetings'],
  ['EMAIL', 'Email & VIP mail', 'Alerts for VIP senders and urgent inbox messages'],
  ['APPROVAL', 'Action approvals', 'Notice when KALKI asks you to approve an action'],
  ['SECURITY', 'Security alerts', 'Process, link, or threat warnings from local protection'],
  ['SYSTEM', 'System health', 'High CPU, RAM, battery, or low disk warnings'],
  ['FOCUS', 'Focus & Pomodoro', 'Session start, break transitions, and distraction nudges'],
  ['WATCHDOG', 'Watched sites', 'Alerts when a monitored website changes or goes down'],
]

/** Integration tokens people add themselves. AI runs on KALKI Cloud: there are no AI keys to add. */
const AI_SECRET_ROWS: Array<[string, string, string]> = [
  ['GITHUB_TOKEN', 'GitHub token', 'Personal access token for repo & notification tools'],
]

type LanguageVoice = { id: string; label: string; gender: 'm' | 'f'; note: string; native: boolean }

/** One English (pick the accent with the voice below) and no separate Hinglish: English understands Hinglish. */
const LANGUAGES = [
  ['en-IN', 'English'],
  ['hi-Latn', 'Hinglish'],
  ['hi-IN', 'Hindi (हिन्दी)'],
  ['es-ES', 'Spanish (Español)'],
  ['fr-FR', 'French (Français)'],
  ['de-DE', 'German (Deutsch)'],
  ['ja-JP', 'Japanese (日本語)'],
  ['nl-NL', 'Dutch (Nederlands)'],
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
  'nl-NL': {
    savage: 'Geluid staat strak en helder — klaar met testen, geef me nu iets echt lastigs.',
    buddy: 'KALKI stemtest geslaagd — kraakhelder en klaar wanneer jij dat bent!',
    calm: 'Spraaktest compleet. Rustig, helder en klaar om te beginnen.',
  },
  default: {
    savage: 'Audio check locked and loaded — quit stalling and hand me something worth my CPU.',
    buddy: 'KALKI audio check — loud, warm, and ready whenever you are.',
    calm: 'KALKI voice check complete. Clear and steady.',
  },
}

const STYLE_PRESETS = ['professional', 'casual', 'friendly', 'playful', 'technical', 'minimal'] as const
const MODEL_ROUTE_OPTIONS = ['auto', 'fast', 'smart', 'local'] as const

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const words = useContext(SearchCtx)
  if (words.length && !matches(words, title, hint)) return null
  return (
    <div className="kl-set-row rule-b flex flex-wrap items-center justify-between gap-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] text-text">{title}</div>
        {hint && <div className="mt-0.5 text-[12px] leading-5 text-mut">{hint}</div>}
      </div>
      <div className="max-w-full shrink-0">{children}</div>
    </div>
  )
}

/** A custom block (not a Row) that search can still find, by its keywords. */
function Searchable({ keywords, children }: { keywords: string; children: ReactNode }) {
  const words = useContext(SearchCtx)
  if (words.length && !matches(words, keywords)) return null
  return <div className="kl-set-row">{children}</div>
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const words = useContext(SearchCtx)
  const whole = words.length > 0 && matches(words, title)
  return (
    <section className="kl-set-group mb-9">
      <h2 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-t2">{title}</h2>
      <SearchCtx.Provider value={whole ? [] : words}>{children}</SearchCtx.Provider>
    </section>
  )
}

function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap rounded-lg bg-raised p-0.5">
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

function TextInputRow({
  title,
  hint,
  label,
  value,
  placeholder,
  maxLength = 200,
  mono = false,
  widthClass = 'w-56',
  onCommit,
}: {
  title: string
  hint?: string
  label: string
  value: string
  placeholder?: string
  maxLength?: number
  mono?: boolean
  widthClass?: string
  onCommit: (next: string) => void
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft(value) }, [value])

  const commit = () => {
    const trimmed = draft.trim()
    if (trimmed !== value) onCommit(trimmed)
  }

  return (
    <Row title={title} hint={hint}>
      <form onSubmit={(e) => { e.preventDefault(); commit() }}>
        <input
          aria-label={label}
          value={draft}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className={`${widthClass} rounded-lg border border-line bg-inset px-3 py-1.5 ${mono ? 'font-mono text-[12px]' : 'text-[13px]'} text-text outline-none focus:border-lst`}
        />
      </form>
    </Row>
  )
}

function NumberInputRow({
  title,
  hint,
  label,
  value,
  min,
  max,
  step = 1,
  allowEmpty = false,
  suffix,
  placeholder,
  onCommit,
}: {
  title: string
  hint?: string
  label: string
  value: number | null | undefined
  min: number
  max: number
  step?: number
  allowEmpty?: boolean
  suffix?: string
  placeholder?: string
  onCommit: (next: number | null) => void
}) {
  const strValue = value === null || value === undefined || Number.isNaN(Number(value)) ? '' : String(value)
  const [draft, setDraft] = useState(strValue)
  useEffect(() => { setDraft(strValue) }, [strValue])

  const commit = () => {
    const raw = draft.trim()
    if (raw === '') {
      if (allowEmpty) {
        if (strValue !== '') onCommit(null)
      } else {
        setDraft(strValue)
      }
      return
    }
    const parsed = step < 1 ? Number.parseFloat(raw) : Number.parseInt(raw, 10)
    if (!Number.isFinite(parsed)) {
      setDraft(strValue)
      return
    }
    const clamped = Math.max(min, Math.min(max, parsed))
    setDraft(String(clamped))
    if (clamped !== Number(value)) onCommit(clamped)
  }

  return (
    <Row title={title} hint={hint}>
      <form onSubmit={(e) => { e.preventDefault(); commit() }} className="flex items-center gap-2">
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className="w-28 rounded-lg border border-line bg-inset px-3 py-1.5 text-right font-mono text-[12.5px] text-text outline-none focus:border-lst"
        />
        {suffix && <span className="font-mono text-[11.5px] text-mut">{suffix}</span>}
      </form>
    </Row>
  )
}

function CommaListRow({
  title,
  hint,
  label,
  items,
  placeholder,
  minItems = 0,
  onCommit,
}: {
  title: string
  hint?: string
  label: string
  items: string[]
  placeholder?: string
  minItems?: number
  onCommit: (next: string[]) => void
}) {
  const joined = items.join(', ')
  const [draft, setDraft] = useState(joined)
  useEffect(() => { setDraft(joined) }, [joined])

  const commit = () => {
    const next = draft.split(',').map((s) => s.trim()).filter(Boolean)
    if (next.length < minItems) {
      setDraft(joined)
      return
    }
    if (next.join(', ') !== items.join(', ')) onCommit(next)
  }

  return (
    <Row title={title} hint={hint}>
      <form onSubmit={(e) => { e.preventDefault(); commit() }} className="flex items-center gap-2">
        <input
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className="w-64 rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst"
        />
        <button
          type="button"
          onClick={commit}
          className="rounded-lg bg-raised px-2.5 py-1.5 text-[12px] text-t2 hover:bg-overlay"
        >
          Apply
        </button>
      </form>
    </Row>
  )
}

function SecretRow({
  secretKey,
  label,
  hint,
  isSet,
  draft,
  placeholder,
  onDraftChange,
  onSave,
  onClear,
}: {
  secretKey: string
  label: string
  hint?: string
  isSet: boolean
  draft: string
  placeholder?: string
  onDraftChange: (key: string, val: string) => void
  onSave: (key: string, label: string, val: string) => void
  onClear: (key: string, label: string) => void
}) {
  return (
    <Row title={label} hint={hint}>
      <div className="flex items-center gap-2">
        {isSet && (
          <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10.5px] text-ok">
            <CheckCircle2 size={11} /> Set
          </span>
        )}
        <input
          type="password"
          value={draft}
          onChange={(e) => onDraftChange(secretKey, e.target.value)}
          placeholder={isSet ? 'Enter new value to replace…' : (placeholder || 'Paste secret…')}
          aria-label={label}
          className="w-52 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none placeholder:text-faint focus:border-lst"
        />
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={() => {
            const val = draft.trim()
            if (val) onSave(secretKey, label, val)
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
            onClick={() => onClear(secretKey, label)}
            className="rounded-lg bg-raised p-1.5 text-mut hover:bg-dng/15 hover:text-dng"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </Row>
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

function stringList(raw: unknown, fallback: string[] = []): string[] {
  return Array.isArray(raw) ? raw.map((item) => String(item).trim()).filter(Boolean) : fallback
}

export function SettingsPage({ onOpenIntegrations, openLabPage, fromLabPage }: {
  onOpenIntegrations: () => void
  openLabPage: (page: Page) => void
  fromLabPage?: boolean
}) {
  const sidecar = useStore((s) => s.sidecar)
  const [tab, setTab] = useState<SettingsTab>(fromLabPage ? 'labs' : 'general')
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const show = (id: SettingsTab) => (words.length ? true : tab === id)
  const resultsRef = useRef<HTMLDivElement>(null)
  const [hits, setHits] = useState(-1)
  useEffect(() => {
    if (!words.length) { setHits(-1); return }
    setHits(resultsRef.current?.querySelectorAll('.kl-set-row').length ?? 0)
  })
  const [values, setValues] = useState<Values | null>(null)
  const [restarting, setRestarting] = useState(false)
  const [secretStatus, setSecretStatus] = useState<Record<string, boolean>>({})
  const [cacheSize, setCacheSize] = useState('')
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({})
  const [testingVoice, setTestingVoice] = useState(false)
  const [voiceCatalog, setVoiceCatalog] = useState<VoiceCatalogItem[]>(DEFAULT_VOICE_CATALOG)
  const [voicePlan, setVoicePlan] = useState<string>('free')
  const [langVoices, setLangVoices] = useState<{ language: string; picked: string; auto: string; options: LanguageVoice[] }>({ language: '', picked: '', auto: '', options: [] })
  const [connResult, setConnResult] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const backupRef = useRef<HTMLInputElement>(null)
  const fullRestoreRef = useRef<HTMLInputElement>(null)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const [capturing, setCapturing] = useState(false)
  const [notes, setNotes] = useState('')
  const [previewSample, setPreviewSample] = useState('')
  const [previewBusy, setPreviewBusy] = useState(false)
  const [shortcutDraft, setShortcutDraft] = useState('Alt+Shift+K')
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const { plan } = usePlan()
  const [sync, setSync] = useState<SyncState>({ phase: 'idle', lastSyncedAt: null })
  const [updates, setUpdates] = useState<UpdateState | null>(null)
  const [diagnostics, setDiagnostics] = useState<DiagnosticsState | null>(null)
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([])
  const [rageState, setRageState] = useState<RageState | null>(null)
  const [rageConsentOpen, setRageConsentOpen] = useState(false)
  const [showKeyVault, setShowKeyVault] = useState(false)
  const [showRageDrawer, setShowRageDrawer] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [restorePath, setRestorePath] = useState('')
  const [confirmFullRestore, setConfirmFullRestore] = useState(false)
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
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
    setNotes(String(v.BEHAVIOR_NOTES ?? ''))
    void kalki().get<{ ok?: boolean; plan?: string; voices?: VoiceCatalogItem[] }>('/api/tts/voices').then((vr) => {
      if (vr.ok && vr.data?.voices && Array.isArray(vr.data.voices) && vr.data.voices.length > 0) {
        setVoiceCatalog(vr.data.voices)
        if (vr.data.plan) setVoicePlan(vr.data.plan)
      }
    }).catch(() => undefined)
  }, [sidecar.phase])

  // Native voices for the selected language; refreshed when the language or main voice changes.
  useEffect(() => {
    if (sidecar.phase !== 'ready') return
    void kalki().get<{ language?: string; languageVoice?: string; languageVoiceAuto?: string; languageVoices?: LanguageVoice[] }>('/api/tts/voices').then((vr) => {
      if (vr.ok && vr.data) {
        setLangVoices({ language: vr.data.language ?? '', picked: vr.data.languageVoice ?? '', auto: vr.data.languageVoiceAuto ?? '', options: vr.data.languageVoices ?? [] })
      }
    }).catch(() => undefined)
  }, [sidecar.phase, values?.STT_LANGUAGE, values?.TTS_VOICE])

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
    if (!r.ok || r.data?.ok === false) { setProblem(r.data?.error || "That couldn't be saved."); return false }
    setValues((v) => ({ ...(v ?? {}), ...patch }))
    if (r.data?.secretStatus) setSecretStatus(r.data.secretStatus)
    flash(message)
    void kalki().account.sync()
    return true
  }

  const saveSecretKey = async (key: string, label: string, val: string) => {
    const ok = await save({ [key]: val }, `${label} saved`)
    if (ok) {
      setSecretStatus((s) => ({ ...s, [key]: true }))
      setKeyDrafts((d) => ({ ...d, [key]: '' }))
    }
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
    flash('Settings JSON exported (secrets excluded)')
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
      await save(parsed as Values, 'Settings JSON restored')
      await reloadSettings()
    } catch {
      setProblem('Could not read that backup file.')
    }
  }

  const createFullBackup = async () => {
    play('tick')
    setBackupBusy(true)
    setBackupFeedback(null)
    const r = await kalki().post<{ ok?: boolean; file?: string; error?: string }>('/api/backup/create', {})
    setBackupBusy(false)
    if (r.ok && r.data?.ok) {
      const createdPath = String(r.data.file || '')
      if (createdPath) setRestorePath((cur) => cur || createdPath)
      setBackupFeedback({
        kind: 'ok',
        text: createdPath ? `Full profile backup saved to ${createdPath}` : 'Full profile backup created.',
      })
      flash('Full backup created')
    } else {
      setBackupFeedback({ kind: 'error', text: r.data?.error || 'Could not create full backup.' })
    }
  }

  const restoreFullBackup = async () => {
    const target = restorePath.trim()
    if (!target) {
      setBackupFeedback({ kind: 'error', text: 'Enter or select the path to a KALKI .zip backup first.' })
      return
    }
    play('tick')
    setBackupBusy(true)
    setBackupFeedback(null)
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/backup/restore', { path: target })
    setBackupBusy(false)
    setConfirmFullRestore(false)
    if (r.ok && r.data?.ok) {
      setBackupFeedback({ kind: 'ok', text: r.data.message || 'Full profile backup restored.' })
      flash('Profile restored')
      await reloadSettings()
    } else {
      setBackupFeedback({ kind: 'error', text: r.data?.error || 'Restore failed.' })
    }
  }

  const exportDiagnostics = async () => {
    play('tick')
    const r = await kalki().get<{ bundle?: Record<string, unknown> }>('/api/diagnostics/export')
    if (r.ok && r.data) {
      const payload = r.data.bundle ?? r.data
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kalki-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      flash('Diagnostics exported')
    } else {
      setProblem('Could not export diagnostics bundle.')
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

  const persona = ['buddy', 'savage', 'calm'].includes(String(values.PERSONA)) ? String(values.PERSONA) : 'buddy'
  const humor = [0, 1, 2].includes(Number(values.HUMOR_LEVEL)) ? Number(values.HUMOR_LEVEL) : 1
  const length = ['short', 'normal', 'detailed'].includes(String(values.REPLY_LENGTH)) ? String(values.REPLY_LENGTH) : 'normal'
  const briefingSelected = stringList(values.BRIEFING_SECTIONS, ['calendar', 'reminders', 'tasks', 'weather'])
  const wakeWords = stringList(values.WAKE_WORDS, ['hey kalki', 'kalki'])
  const vipSenders = stringList(values.EMAIL_VIP_SENDERS, [])
  const distractionApps = stringList(values.FOCUS_DISTRACTION_APPS, [])
  const screenTimeExcluded = stringList(values.SCREEN_TIME_EXCLUDED, [])
  const cleanOwnerName = String(values.OWNER_NAME ?? '').replace(/^YourName$/, '')
  const cleanCity = String(values.OWNER_CITY ?? '').replace(/^YourCity$/, '')
  const cleanState = String(values.OWNER_STATE ?? '').replace(/^YourState$/, '')
  const cleanCountry = String(values.OWNER_COUNTRY ?? '').replace(/^YourCountry$/, '')
  const vaultConfiguredCount =
    AI_SECRET_ROWS.filter(([k]) => Boolean(secretStatus[k])).length +
    ['SPOTIFY_CLIENT_SECRET', 'GOOGLE_CLIENT_SECRET', 'EMAIL_APP_PASSWORD'].filter((k) => Boolean(secretStatus[k])).length

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1100px] gap-8 px-8 py-8 kl-content-in">
        <nav aria-label="Settings" className="sticky top-0 hidden w-[230px] shrink-0 self-start md:block">
          <h1 className="m-0 mb-4 font-display text-[24px] font-semibold text-text">Settings</h1>
          <label className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-inset px-3 py-2 focus-within:border-lst">
            <Search size={14} className="text-mut" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search settings"
              placeholder="Search settings"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="text-mut hover:text-text"><X size={13} /></button>
            )}
          </label>
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Settings categories"
            className="flex flex-col gap-0.5"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
              e.preventDefault()
              const ids = TABS.map(([id]) => id)
              const cur = ids.indexOf(tab)
              const next = ids[(cur + (e.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length]
              play('tick')
              setQuery('')
              setTab(next)
            }}
          >
            {TABS.map(([id, label, Icon, blurb]) => {
              const on = !words.length && tab === id
              return (
                <button key={id} type="button" role="tab" aria-selected={on} tabIndex={tab === id ? 0 : -1}
                  onClick={() => { play('tick'); setQuery(''); setTab(id) }}
                  className={`kl-btn-press flex items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors ${on ? 'bg-fil/12 text-text' : 'text-t2 hover:bg-white/[0.04] hover:text-text'}`}>
                  <Icon size={15} aria-hidden="true" className={`mt-0.5 shrink-0 ${on ? 'text-accent' : 'text-mut'}`} />
                  <span className="min-w-0">
                    <span className={`block text-[13px] ${on ? 'font-medium' : ''}`}>{label}</span>
                    <span className="block truncate text-[11px] text-mut">{blurb}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </nav>

        <div className="min-w-0 flex-1" ref={resultsRef}>
        <div className="mb-5 flex items-end justify-between">
          <h2 className="m-0 font-display text-[20px] font-semibold text-text">
            {words.length ? `Results for “${query.trim()}”` : TABS.find(([id]) => id === tab)?.[1]}
          </h2>
          <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{saved}</span>
        </div>
        {/* Narrow windows: the rail is hidden, so keep a compact picker. */}
        <div className="mb-5 flex flex-wrap gap-2 md:hidden">
          <input type="search" aria-label="Search settings" placeholder="Search settings" value={query} onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-3 py-1.5 text-[13px] text-text outline-none" />
          <select aria-label="Settings category" value={tab} onChange={(e) => { setQuery(''); setTab(e.target.value as SettingsTab) }}
            className="rounded-lg border border-line bg-inset px-2 py-1.5 text-[13px] text-text">
            {TABS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        {hits === 0 && <p className="mb-6 rounded-xl border border-line px-4 py-6 text-center text-[13px] text-mut">No settings match “{query.trim()}”. Try a shorter word, like “voice” or “theme”.</p>}
        <SearchCtx.Provider value={words}>
        <div className={words.length ? 'kl-set-searching' : ''}>

        {problem && <p role="alert" className="mb-6 rounded-lg border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">{problem}</p>}

        {show('general') && (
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
        )}

        {show('voice') && (
          <div className="kl-content-in">
            <Group title="Microphone & Activation">
              <Row title="Microphone" hint="Used when you hold your talk button or use wake word.">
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
              <Row title="Talk button" hint={prefs.hotkeyAvailable === false ? "This PC doesn't allow a global talk button. Click the companion to talk instead." : 'Hold it from any app, say what you need, let go.'}>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-line px-2.5 py-1 font-mono text-[12px] text-t2">
                    {capturing ? 'Press a key…' : prefs.talkKey?.label ?? 'Not set'}
                  </span>
                  <button type="button" disabled={capturing || prefs.hotkeyAvailable === false} onClick={() => void captureKey()}
                    className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">Change</button>
                </div>
              </Row>
              <Row title="Listen mode" hint="Push-to-talk keeps the mic idle until pressed; Wake word listens continuously.">
                <Segmented
                  label="Listen mode"
                  value={String(values.LISTEN_MODE || (prefs.wakeWordEnabled ? 'always' : 'push')) === 'always' ? 'always' : 'push'}
                  options={[['push', 'Push-to-talk'], ['always', 'Wake word']]}
                  onChange={(mode) => void toggleWakeWord(mode === 'always')}
                />
              </Row>
              <CommaListRow
                title="Wake words"
                hint="Comma-separated phrases that activate KALKI in wake-word mode."
                label="Wake words"
                items={wakeWords}
                minItems={1}
                placeholder="hey kalki, kalki"
                onCommit={(next) => void save({ WAKE_WORDS: next }, 'Wake words saved')}
              />
              <Row title="Speech-to-text engine" hint="Auto picks Groq Whisper online and falls back locally; Vosk works offline.">
                <Segmented
                  label="STT engine"
                  value={String(values.STT_ENGINE || 'auto')}
                  options={[['auto', 'Auto'], ['google', 'Google'], ['vosk', 'Offline Vosk']]}
                  onChange={(v) => void save({ STT_ENGINE: v }, 'STT engine saved')}
                />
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
            </Group>

            <Group title="Speech & Sound Effects">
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
              <Row title="Voice synthesis engine" hint="Piper and Windows voices run on this PC. Groq speaks English on Pro and Ultra. ElevenLabs and OpenAI use your provider key.">
                <Segmented label="TTS engine" value={['sapi', 'groq', 'elevenlabs', 'openai'].includes(String(values.TTS_PROVIDER)) ? String(values.TTS_PROVIDER) : 'piper'}
                  options={[['piper', 'Piper · offline'], ['sapi', 'Windows · offline'], ['groq', 'Groq · English'], ['elevenlabs', 'ElevenLabs'], ['openai', 'OpenAI']]}
                  onChange={(v) => void save({ TTS_PROVIDER: v }, 'TTS engine saved')} />
              </Row>
              {!['sapi', 'groq', 'elevenlabs', 'openai'].includes(String(values.TTS_PROVIDER)) && <TextInputRow
                title="Offline Piper voices" label="Piper model directory"
                hint="Piper uses a matching .onnx and .onnx.json pair from your KALKI voices folder or the path below. Windows uses a matching installed voice if Piper is unavailable."
                value={String(values.TTS_PIPER_MODEL_DIR || '')} placeholder="Default model directory"
                maxLength={1024} onCommit={(v) => void save({ TTS_PIPER_MODEL_DIR: v }, 'Offline voice folder saved')}
              />}
              {values.TTS_PROVIDER === 'groq' && <div className="rule-b py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] text-text">Groq voice</div>
                    <div className="mt-0.5 text-[12px] leading-5 text-mut">Use a Groq voice for English speech.</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-fil">
                    {hasPlan(voicePlan, 'pro') ? PLAN_LABEL[normalizePlan(voicePlan)] : 'Free · local voice'}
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
              </div>}
              {values.TTS_PROVIDER === 'groq' && hasPlan(voicePlan, 'pro') && langVoices.language.startsWith('en-') && langVoices.options.length > 0 && (
                <Row
                  title={`Voice for ${LANGUAGES.find(([c]) => c === langVoices.language)?.[1] ?? langVoices.language}`}
                  hint="Choose an English regional voice preference for hosted speech."
                >
                  <select
                    aria-label="Voice for this language"
                    value={langVoices.picked}
                    onChange={(e) => {
                      const voice = e.target.value
                      void kalki().post<{ ok?: boolean; error?: string }>('/api/tts/language_voice', { language: langVoices.language, voice }).then((r) => {
                        if (r.ok && r.data?.ok) {
                          setLangVoices((cur) => ({ ...cur, picked: voice }))
                          flash(voice ? `Voice set to ${langVoices.options.find((o) => o.id === voice)?.label ?? voice}` : 'Voice set to automatic')
                        } else flash(r.data?.error || "Couldn't change the voice")
                      })
                    }}
                    className="max-w-[260px] rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
                  >
                    <option value="">Automatic</option>
                    {langVoices.options.map((o) => (
                      <option key={o.id} value={o.id}>{o.label} · {o.gender === 'f' ? 'female' : 'male'} · {o.note}</option>
                    ))}
                  </select>
                </Row>
              )}
              <Row title="Voice output texture" hint="Choose natural warm vocal playback or subtle volume-normalized electronic character resonance.">
                <Segmented
                  label="Voice output texture"
                  value={prefs.voiceTexture || 'natural'}
                  options={[['natural', 'Natural Studio Warm'], ['electronic', 'Electronic DSP']]}
                  onChange={(v) => void setPref({ voiceTexture: v }, `Voice texture: ${v}`)}
                />
              </Row>
              <Row title="Offline Windows voice" hint="Choose a preferred English voice. Other languages use a matching installed voice.">
                <Segmented label="Offline Windows voice" value={String(values.TTS_SAPI_VOICE || 'david').toLowerCase().includes('zira') ? 'zira' : 'david'}
                  options={[['david', 'David (Male)'], ['zira', 'Zira (Female)']]}
                  onChange={(v) => void save({ TTS_SAPI_VOICE: v }, 'Offline fallback voice saved')} />
              </Row>
              <Row title="Preferred music player" hint="Used when you ask KALKI to play music.">
                <Segmented
                  label="Music app"
                  value={String(values.MUSIC_APP || 'auto')}
                  options={[['auto', 'Auto'], ['spotify', 'Spotify'], ['apple_music', 'Apple Music'], ['youtube', 'YouTube']]}
                  onChange={(v) => void save({ MUSIC_APP: v }, 'Music player saved')}
                />
              </Row>
              <Row title="Remember music history" hint="Track played tracks locally for quick replays and taste context.">
                <Toggle
                  label="Music history"
                  on={values.MUSIC_HISTORY_ENABLED !== false}
                  onChange={(v) => void save({ MUSIC_HISTORY_ENABLED: v })}
                />
              </Row>
              <Row title="Interface sounds" hint="Soft cues when KALKI starts and stops listening, and when an answer is ready.">
                <Toggle label="Interface sounds" on={prefs.sounds} onChange={(v) => void setPref({ sounds: v })} />
              </Row>
            </Group>
          </div>
        )}

        {show('ai') && (
          <div className="kl-content-in">
            <Group title="Personality & Conversation">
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
              <Row title="Welcome back line" hint="Say something when you reopen the window. In Savage mode it's a roast. Off by default.">
                <Toggle label="Welcome back line" on={values.WELCOME_BACK_GREETING === true}
                  onChange={(v) => void save({ WELCOME_BACK_GREETING: v }, v ? 'Welcome back line on' : 'Welcome back line off')} />
              </Row>
              <NumberInputRow
                title="Conversation memory window"
                hint="How many recent turns (2–500) KALKI keeps in active chat context."
                label="Max conversation history"
                value={Number(values.MAX_HISTORY ?? 20)}
                min={2}
                max={500}
                suffix="turns"
                onCommit={(v) => { if (v !== null) void save({ MAX_HISTORY: v }, 'History window saved') }}
              />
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

            <Group title="Models & Routing">
              <Row title="Chat model route" hint="Auto picks per message. Fast favours quick replies, Reasoning favours the strongest model, Local uses Ollama on this PC.">
                <Segmented label="Chat model route" value={String(values.MODEL_CHAT || 'auto')}
                  options={[['auto', 'Auto'], ['fast', 'Fast'], ['smart', 'Reasoning'], ['local', 'Local Ollama']]}
                  onChange={(v) => void save({ MODEL_CHAT: v }, 'Chat model route saved')} />
              </Row>
              <TextInputRow
                title="Local Ollama URL"
                hint="Local Ollama endpoint used when routing to Local Ollama."
                label="Local Ollama URL"
                value={String(values.OLLAMA_URL || 'http://127.0.0.1:11434')}
                placeholder="http://127.0.0.1:11434"
                mono
                widthClass="w-60"
                onCommit={(v) => void save({ OLLAMA_URL: v }, 'Ollama URL saved')}
              />
              <Row title="Image generation provider" hint="Used in Creative -> Designs. Canvas Studio works even when unconfigured.">
                <Segmented
                  label="Image generation provider"
                  value={String(values.IMAGE_PROVIDER || 'auto') === 'local' ? 'comfyui' : String(values.IMAGE_PROVIDER || 'auto')}
                  options={[['auto', 'Auto'], ['openai', 'OpenAI'], ['gemini', 'Gemini'], ['replicate', 'Replicate'], ['comfyui', 'Local ComfyUI']]}
                  onChange={(v) => void save({ IMAGE_PROVIDER: v }, 'Image provider saved')}
                />
              </Row>
              {(String(values.IMAGE_PROVIDER || 'auto') === 'comfyui' || String(values.IMAGE_PROVIDER || 'auto') === 'local') && (
                <TextInputRow
                  title="Local ComfyUI URL"
                  hint="ComfyUI / local image endpoint (default http://127.0.0.1:8188)."
                  label="Local ComfyUI URL"
                  value={String(values.LOCAL_IMAGE_URL || 'http://127.0.0.1:8188')}
                  placeholder="http://127.0.0.1:8188"
                  mono
                  widthClass="w-60"
                  onCommit={(v) => void save({ LOCAL_IMAGE_URL: v }, 'Local image URL saved')}
                />
              )}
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
            </Group>

            {prefs.labsEnabled && <Group title="Integrations & mail">
              <Row
                title="Integration credentials & mail server"
                hint={`${vaultConfiguredCount} saved, encrypted on this PC. Only needed for Spotify, Google Calendar, GitHub or your own mail server.`}
              >
                <button
                  type="button"
                  aria-expanded={showKeyVault}
                  onClick={() => { play('tick'); setShowKeyVault((v) => !v) }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] font-medium text-t2 hover:bg-overlay"
                >
                  {showKeyVault ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  {showKeyVault ? 'Hide' : 'Set up integrations & mail'}
                </button>
              </Row>
              {showKeyVault && (
                <div>
                  {AI_SECRET_ROWS.map(([key, label, hint]) => (
                    <SecretRow
                      key={key}
                      secretKey={key}
                      label={label}
                      hint={hint}
                      isSet={Boolean(secretStatus[key])}
                      draft={keyDrafts[key] ?? ''}
                      placeholder="Paste API key…"
                      onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
                      onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
                      onClear={(k, lbl) => void clearSecretKey(k, lbl)}
                    />
                  ))}
                  <TextInputRow
                    title="Spotify Client ID"
                    hint="From Spotify Developer Dashboard."
                    label="Spotify Client ID"
                    value={String(values.SPOTIFY_CLIENT_ID ?? '')}
                    placeholder="Spotify client ID"
                    mono
                    onCommit={(v) => void save({ SPOTIFY_CLIENT_ID: v }, 'Spotify Client ID saved')}
                  />
                  <SecretRow
                    secretKey="SPOTIFY_CLIENT_SECRET"
                    label="Spotify Client Secret"
                    hint="Stored in the encrypted vault."
                    isSet={Boolean(secretStatus.SPOTIFY_CLIENT_SECRET)}
                    draft={keyDrafts.SPOTIFY_CLIENT_SECRET ?? ''}
                    onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
                    onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
                    onClear={(k, lbl) => void clearSecretKey(k, lbl)}
                  />
                  <TextInputRow
                    title="Spotify Redirect URI"
                    hint="Must match your Spotify app dashboard redirect URI."
                    label="Spotify Redirect URI"
                    value={String(values.SPOTIFY_REDIRECT_URI || 'http://127.0.0.1:8889/callback')}
                    placeholder="http://127.0.0.1:8889/callback"
                    mono
                    widthClass="w-64"
                    onCommit={(v) => void save({ SPOTIFY_REDIRECT_URI: v }, 'Spotify Redirect URI saved')}
                  />
                  <TextInputRow
                    title="Google Client ID"
                    hint="OAuth desktop client ID for Google Calendar."
                    label="Google Client ID"
                    value={String(values.GOOGLE_CLIENT_ID ?? '')}
                    placeholder="Google client ID"
                    mono
                    onCommit={(v) => void save({ GOOGLE_CLIENT_ID: v }, 'Google Client ID saved')}
                  />
                  <SecretRow
                    secretKey="GOOGLE_CLIENT_SECRET"
                    label="Google Client Secret"
                    hint="Stored in the encrypted vault."
                    isSet={Boolean(secretStatus.GOOGLE_CLIENT_SECRET)}
                    draft={keyDrafts.GOOGLE_CLIENT_SECRET ?? ''}
                    onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
                    onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
                    onClear={(k, lbl) => void clearSecretKey(k, lbl)}
                  />
                  <TextInputRow
                    title="Google Project ID"
                    label="Google Project ID"
                    value={String(values.GOOGLE_PROJECT_ID ?? '')}
                    placeholder="my-kalki-project"
                    mono
                    onCommit={(v) => void save({ GOOGLE_PROJECT_ID: v }, 'Google Project ID saved')}
                  />
                  <TextInputRow
                    title="Email address"
                    hint="Used for inbox digests and sending replies."
                    label="Email address"
                    value={String(values.EMAIL_ADDRESS ?? '')}
                    placeholder="you@example.com"
                    maxLength={320}
                    onCommit={(v) => void save({ EMAIL_ADDRESS: v }, 'Email address saved')}
                  />
                  <SecretRow
                    secretKey="EMAIL_APP_PASSWORD"
                    label="Email app password"
                    hint="App-specific password stored in the encrypted vault."
                    isSet={Boolean(secretStatus.EMAIL_APP_PASSWORD)}
                    draft={keyDrafts.EMAIL_APP_PASSWORD ?? ''}
                    placeholder="App password…"
                    onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
                    onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
                    onClear={(k, lbl) => void clearSecretKey(k, lbl)}
                  />
                  <TextInputRow
                    title="IMAP server"
                    hint="Incoming mail server hostname (default imap.gmail.com)."
                    label="IMAP server"
                    value={String(values.IMAP_SERVER ?? 'imap.gmail.com')}
                    placeholder="imap.gmail.com"
                    maxLength={255}
                    mono
                    onCommit={(v) => void save({ IMAP_SERVER: v }, 'IMAP server saved')}
                  />
                  <NumberInputRow
                    title="IMAP port"
                    hint="SSL IMAP port (default 993)."
                    label="IMAP port"
                    value={Number(values.IMAP_PORT ?? 993)}
                    min={1}
                    max={65535}
                    onCommit={(v) => { if (v !== null) void save({ IMAP_PORT: v }, 'IMAP port saved') }}
                  />
                  <TextInputRow
                    title="SMTP server"
                    hint="Outgoing mail server hostname (e.g., smtp.gmail.com)."
                    label="SMTP server"
                    value={String(values.SMTP_SERVER ?? '')}
                    placeholder="smtp.gmail.com"
                    maxLength={255}
                    mono
                    onCommit={(v) => void save({ SMTP_SERVER: v }, 'SMTP server saved')}
                  />
                  <NumberInputRow
                    title="SMTP port"
                    hint="STARTTLS SMTP port (default 587)."
                    label="SMTP port"
                    value={Number(values.SMTP_PORT ?? 587)}
                    min={1}
                    max={65535}
                    onCommit={(v) => { if (v !== null) void save({ SMTP_PORT: v }, 'SMTP port saved') }}
                  />
                  <CommaListRow
                    title="VIP email senders"
                    hint="Comma-separated addresses or domains highlighted as urgent VIP mail."
                    label="VIP email senders"
                    items={vipSenders}
                    placeholder="boss@company.com, alerts@bank.com"
                    onCommit={(next) => void save({ EMAIL_VIP_SENDERS: next }, 'VIP senders saved')}
                  />
                </div>
              )}
            </Group>}
          </div>
        )}

        {show('companion') && (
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
                const out = petsForPlan(rosterOf(prefs.pets, prefs.petName), prefs.activePet ?? '', plan).active
                return <Companion3DPreview name={out.name} species={out.species} outfit={out.outfit} eyeColor={prefs.companionStyle === 'custom' ? prefs.companionAccentColor || '#62f3ff' : undefined} />
              })()}
              <Searchable keywords="your pets companion bolt name look skin colour add pet send out active">
                <PetRoster
                  plan={plan}
                  pets={prefs.pets}
                  activePet={prefs.activePet}
                  petName={prefs.petName}
                  save={(patch, message) => setPref(patch, message)}
                  flash={flash}
                />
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
        )}

        {show('alerts') && (
          <div className="kl-content-in">
            <Group title="Master & Quiet Hours">
              <Row title="Proactive alerts & notifications" hint="Master switch for background chimes, spoken alerts, and oversight notices.">
                <Toggle
                  label="Alerts enabled"
                  on={values.ALERTS_ENABLED !== false}
                  onChange={(v) => void save({ ALERTS_ENABLED: v }, v ? 'Alerts enabled' : 'Alerts paused')}
                />
              </Row>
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

            <Group title="8-Channel Notification Matrix">
              <div className="rule-b grid grid-cols-[1fr_72px_72px] items-center pb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
                <span>Channel</span>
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

            <Group title="System Health Thresholds">
              <Row title="CPU load alerts" hint="Speak a warning when sustained CPU usage crosses the threshold.">
                <Toggle
                  label="CPU alerts"
                  on={Boolean(values.CPU_ALERTS_ENABLED)}
                  onChange={(v) => void save({ CPU_ALERTS_ENABLED: v })}
                />
              </Row>
              <NumberInputRow
                title="High CPU threshold"
                hint="Percentage (0–100%) that triggers a CPU load alert."
                label="CPU high percent"
                value={Number(values.CPU_HIGH_PCT ?? 95)}
                min={0}
                max={100}
                suffix="%"
                onCommit={(v) => { if (v !== null) void save({ CPU_HIGH_PCT: v }, 'CPU threshold saved') }}
              />
              <NumberInputRow
                title="High RAM threshold"
                hint="Percentage (0–100%) that triggers a memory warning."
                label="RAM high percent"
                value={Number(values.RAM_HIGH_PCT ?? 90)}
                min={0}
                max={100}
                suffix="%"
                onCommit={(v) => { if (v !== null) void save({ RAM_HIGH_PCT: v }, 'RAM threshold saved') }}
              />
              <NumberInputRow
                title="Low disk threshold"
                hint="Minimum free space on C:\\ in GB before alerting."
                label="Disk low GB"
                value={Number(values.DISK_LOW_GB ?? 5)}
                min={1}
                max={1000}
                suffix="GB"
                onCommit={(v) => { if (v !== null) void save({ DISK_LOW_GB: v }, 'Disk threshold saved') }}
              />
              <NumberInputRow
                title="Low battery threshold"
                hint="Battery percentage (0–100%) for standard low-battery alert."
                label="Battery low percent"
                value={Number(values.BATTERY_LOW_PCT ?? 20)}
                min={0}
                max={100}
                suffix="%"
                onCommit={(v) => { if (v !== null) void save({ BATTERY_LOW_PCT: v }, 'Battery threshold saved') }}
              />
              <NumberInputRow
                title="Critical battery threshold"
                hint="Battery percentage (0–100%) for urgent low-battery alert."
                label="Battery critical percent"
                value={Number(values.BATTERY_CRITICAL_PCT ?? 10)}
                min={0}
                max={100}
                suffix="%"
                onCommit={(v) => { if (v !== null) void save({ BATTERY_CRITICAL_PCT: v }, 'Critical threshold saved') }}
              />
            </Group>
          </div>
        )}

        {show('labs') && (
          <div className="kl-content-in">
            <Group title="Labs">
              <Row title="Enable Labs" hint="Show Designs, Activities, Analytics, Routines, Shield, Rage Lock and extra integrations.">
                <Toggle label="Enable Labs" on={prefs.labsEnabled} onChange={(enabled) => void setPref({ labsEnabled: enabled })} />
              </Row>
              {prefs.labsEnabled && (
                <Row title="Shield dashboard" hint="Manage Windows security diagnostics and live protection tools.">
                  <button type="button" className="rounded-lg bg-raised px-3 py-1.5 text-t2" onClick={() => openLabPage('system')}>Open Shield</button>
                </Row>
              )}
            </Group>
          </div>
        )}

        {show('privacy') && (
          <div className="kl-content-in">
            <Group title="Permissions & Safety">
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
              <Row title="Confirm dangerous actions" hint="Require approval before shutdown, restart, file deletion, or destructive workflows.">
                <Toggle label="Confirm dangerous actions" on={values.REQUIRE_DANGEROUS_CONFIRMATION !== false}
                  onChange={(v) => void save({ REQUIRE_DANGEROUS_CONFIRMATION: v })} />
              </Row>
              {prefs.labsEnabled && <Row title="Allow local workflow scripts" hint="Permit explicitly approved coding and workflow features to run scripts on this PC.">
                <Toggle label="Allow host code execution" on={Boolean(values.ALLOW_HOST_CODE_EXECUTION)}
                  onChange={(v) => void save({ ALLOW_HOST_CODE_EXECUTION: v })} />
              </Row>}
              <Row title="Mood lock protection" hint="Warn and lock Windows if repeated abusive prompts cross the safety threshold.">
                <Toggle label="Mood lock protection" on={values.MOOD_LOCK_ENABLED !== false}
                  onChange={(v) => void save({ MOOD_LOCK_ENABLED: v })} />
              </Row>
            </Group>

            <Group title="Data Retention & Screen Time">
              <Row title="Track local screen time" hint="Records only foreground app names and seconds locally. Off unless you enable it.">
                <Toggle label="Screen time tracking" on={Boolean(values.SCREEN_TIME_ENABLED)}
                  onChange={(v) => void save({ SCREEN_TIME_ENABLED: v })} />
              </Row>
              <CommaListRow
                title="Excluded screen time apps"
                hint="Comma-separated app names excluded from local screen time logs."
                label="Screen time excluded apps"
                items={screenTimeExcluded}
                placeholder="keepass.exe, private-app.exe"
                onCommit={(next) => void save({ SCREEN_TIME_EXCLUDED: next }, 'Excluded apps saved')}
              />
              <NumberInputRow
                title="Screen time retention"
                hint="Days to keep local screen time logs before pruning (1–365)."
                label="Screen time retention days"
                value={Number(values.SCREEN_TIME_RETENTION_DAYS ?? 30)}
                min={1}
                max={365}
                suffix="days"
                onCommit={(v) => { if (v !== null) void save({ SCREEN_TIME_RETENTION_DAYS: v }, 'Retention saved') }}
              />
              <Row title="Vision recall memory" hint="Index periodic screen snapshots locally so you can ask what was on screen earlier.">
                <Toggle label="Vision recall" on={Boolean(values.VISION_RECALL_ENABLED)}
                  onChange={(v) => void save({ VISION_RECALL_ENABLED: v })} />
              </Row>
              <NumberInputRow
                title="Vision recall retention"
                hint="Days to keep local vision recall records (1–3650)."
                label="Vision retention days"
                value={Number(values.VISION_RETENTION_DAYS ?? 7)}
                min={1}
                max={3650}
                suffix="days"
                onCommit={(v) => { if (v !== null) void save({ VISION_RETENTION_DAYS: v }, 'Vision retention saved') }}
              />
              <Row title="Anonymous telemetry" hint="Local performance and usage counters only — never conversation content or keys.">
                <Toggle label="Anonymous telemetry" on={Boolean(values.TELEMETRY_ENABLED)}
                  onChange={(v) => void save({ TELEMETRY_ENABLED: v })} />
              </Row>
              <Row title="Share anonymous usage counts" hint="Sends setup, activity, command outcome and crash counts. Conversation text, audio and file paths stay out of these events.">
                <Toggle label="Share anonymous usage counts" on={prefs?.usageTelemetry === true}
                  onChange={(v) => void kalki().prefs.set({ usageTelemetry: v }).then(setPrefs)} />
              </Row>
            </Group>
          </div>
        )}

        {show('account') && (
          <div className="kl-content-in">
            <Group title="Connected apps">
              <Row title="Spotify and Google Calendar" hint="Set up music playback and calendar access.">
                <button type="button" className="rounded-lg bg-raised px-3 py-1.5 text-t2" onClick={onOpenIntegrations}>Open integrations</button>
              </Row>
            </Group>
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
              ) : account.phase === 'waiting' ? (
                <Row title="Completing sign-in…" hint="Finish signing in using your browser window.">
                  <button type="button" onClick={() => void kalki().account.cancel()}
                    className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">Cancel</button>
                </Row>
              ) : (
                <Row
                  title="Not signed in"
                  hint={account.phase === 'signedOut' && account.error ? account.error : 'Sign in to keep your setup when you move to a new PC.'}
                >
                  <button type="button" onClick={() => { play('tick'); void kalki().account.signIn() }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil hover:opacity-90">
                    <LogIn size={13} /> Sign in
                  </button>
                </Row>
              )}
              <Row title="Sync chats and memories" hint="Sign in to keep encrypted copies of chats and memories in your account for your other PCs.">
                <Toggle label="Sync chats and memories" on={prefs.cloudSync === true}
                  onChange={(v) => void kalki().prefs.set({ cloudSync: v }).then(setPrefs)} />
              </Row>
              <SecretRow
                secretKey="CLOUD_SYNC_PASSPHRASE"
                label="Cloud sync passphrase"
                hint="End-to-end encryption passphrase used for cloud sync snapshots."
                isSet={Boolean(secretStatus.CLOUD_SYNC_PASSPHRASE)}
                draft={keyDrafts.CLOUD_SYNC_PASSPHRASE ?? ''}
                placeholder="Enter sync passphrase…"
                onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
                onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
                onClear={(k, lbl) => void clearSecretKey(k, lbl)}
              />
            </Group>

            <Group title="Full Profile Backup & Restore">
              <input
                ref={fullRestoreRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] as (File & { path?: string }) | undefined
                  e.target.value = ''
                  if (!file) return
                  if (file.path) {
                    setRestorePath(file.path)
                    setBackupFeedback(null)
                  } else {
                    setBackupFeedback({
                      kind: 'error',
                      text: `Selected "${file.name}". Paste the full file path below to restore.`,
                    })
                  }
                }}
              />
              <Row
                title="Create full profile backup (.zip)"
                hint="Archives SQLite database, settings, encrypted vault, usage & productivity into a timestamped zip."
              >
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void createFullBackup()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40"
                >
                  <Archive size={13} /> {backupBusy ? 'Working…' : 'Create full backup'}
                </button>
              </Row>
              <div className="rule-b py-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] text-text">Restore full profile archive (.zip)</div>
                    <div className="mt-0.5 text-[12px] text-mut">Validates the database first and keeps pre-restore copies of replaced files.</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      aria-label="Full backup archive path"
                      value={restorePath}
                      onChange={(e) => { setRestorePath(e.target.value); setConfirmFullRestore(false) }}
                      placeholder="C:\Users\...\backups\kalki_backup_....zip"
                      className="w-64 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none placeholder:text-faint focus:border-lst"
                    />
                    <button
                      type="button"
                      onClick={() => fullRestoreRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
                    >
                      <FolderOpen size={13} /> Browse .zip
                    </button>
                    <button
                      type="button"
                      disabled={backupBusy || !restorePath.trim()}
                      onClick={() => { play('tick'); setConfirmFullRestore(true) }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40"
                    >
                      <Upload size={13} /> Restore archive
                    </button>
                  </div>
                </div>
                {confirmFullRestore && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/35 bg-warn/10 px-3.5 py-2.5 text-[12.5px] text-t2">
                    <span>Replace local database, settings, and vault with this archive?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmFullRestore(false)}
                        className="rounded-lg bg-raised px-3 py-1 text-[12px] text-t2 hover:bg-overlay"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={backupBusy}
                        onClick={() => void restoreFullBackup()}
                        className="rounded-lg bg-warn px-3 py-1 text-[12px] font-semibold text-on-fil hover:opacity-90 disabled:opacity-40"
                      >
                        {backupBusy ? 'Restoring…' : 'Confirm Restore'}
                      </button>
                    </div>
                  </div>
                )}
                {backupFeedback && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2 text-[12.5px] break-all ${
                      backupFeedback.kind === 'ok'
                        ? 'border-ok/35 bg-ok/10 text-ok'
                        : 'border-dng/35 bg-dng/10 text-dng'
                    }`}
                  >
                    {backupFeedback.text}
                  </div>
                )}
              </div>
            </Group>

            <Group title="Settings JSON & Maintenance">
              <input ref={backupRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void importBackup(e)} />
              <Row title="Settings JSON export / import" hint="Export a clean JSON settings snapshot (secrets excluded) or import an earlier JSON file.">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void exportBackup()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                    <Download size={13} /> Export JSON
                  </button>
                  <button type="button" onClick={() => backupRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
                    <Upload size={13} /> Import JSON
                  </button>
                </div>
              </Row>
              <Row title="Clear temporary cache" hint={cacheSize ? `Current local cache usage: ${cacheSize}` : 'Remove stale TTS audio and search caches without affecting chats, databases, or keys.'}>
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
              <Row title="Factory reset settings" hint="Clears saved preferences and OAuth tokens on this PC (keeps local chats and memories).">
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

            <Group title="Updates & Diagnostics">
              <Row
                title={`KALKI Desktop${updates?.currentVersion ? ` v${updates.currentVersion}` : ''}`}
                hint={updates?.detail || 'KALKI checks for updates on its own, downloads them in the background and installs on restart.'}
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
              {(updates?.phase === 'downloading' || updates?.phase === 'available') && (
                <div className="px-1 pb-2" role="progressbar" aria-label="Update download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={updates.progress ?? 0}>
                  <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(3, updates.progress ?? 0)}%` }} />
                  </div>
                </div>
              )}
              {!!updates?.notes && updates.availableVersion && updates.phase !== 'up-to-date' && (
                <details className="px-1 pb-3 text-[12.5px] text-t2">
                  <summary className="cursor-pointer text-mut hover:text-text">What's new in KALKI {updates.availableVersion}</summary>
                  <p className="m-0 mt-2 whitespace-pre-line leading-relaxed">{updates.notes}</p>
                </details>
              )}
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
              <Row
                title="Diagnostics export"
                hint="Download a redacted system, sidecar, and configuration diagnostics bundle (secrets stripped)."
              >
                <button
                  type="button"
                  onClick={() => void exportDiagnostics()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
                >
                  <Download size={13} /> Export diagnostics
                </button>
              </Row>
            </Group>
          </div>
        )}
        </div>
        </SearchCtx.Provider>
        </div>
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
                className="min-h-[40px] rounded-xl bg-warn px-4 py-2 text-[13px] font-semibold text-on-fil hover:opacity-90"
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
