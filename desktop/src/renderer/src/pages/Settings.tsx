import { uiText } from '@/lib/uiText'
/**
 * 8-Tab Categorized Settings shell delegating each domain panel to components/settings/*Tab.tsx.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Search, ShieldAlert, X } from 'lucide-react'
import { usePlan } from '@/lib/plan'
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
import { useStore } from '@/state/store'
import type { Page } from '@/components/Shell'
import {
  AI_SECRET_ROWS,
  DEFAULT_VOICE_CATALOG,
  TABS,
  type LanguageVoice,
  type SettingsTab,
  type Values,
  type VoiceCatalogItem,
} from '@/components/settings/settingsData'
import { SearchCtx } from '@/components/settings/SettingsControls'
import { GeneralTab } from '@/components/settings/GeneralTab'
import { ThemesTab } from '@/components/settings/ThemesTab'
import { VoiceTab } from '@/components/settings/VoiceTab'
import { AiTab } from '@/components/settings/AiTab'
import { CompanionTab } from '@/components/settings/CompanionTab'
import { AlertsTab } from '@/components/settings/AlertsTab'
import { LabsTab, PrivacyTab } from '@/components/settings/PrivacyLabsTabs'
import { AccountTab } from '@/components/settings/AccountTab'

export function SettingsPage({ onOpenIntegrations, openLabPage, fromLabPage, initialTab }: {
  onOpenIntegrations: () => void
  openLabPage: (page: Page) => void
  fromLabPage?: boolean
  initialTab?: SettingsTab
}) {
  const sidecar = useStore((s) => s.sidecar)
  const [tab, setTab] = useState<SettingsTab>(initialTab ?? (fromLabPage ? 'labs' : 'general'))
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
  const [voiceCatalog, setVoiceCatalog] = useState<VoiceCatalogItem[]>(DEFAULT_VOICE_CATALOG)
  const [voicePlan, setVoicePlan] = useState<string>('free')
  const [langVoices, setLangVoices] = useState<{ language: string; picked: string; auto: string; options: LanguageVoice[] }>({
    language: '',
    picked: '',
    auto: '',
    options: [],
  })
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const [notes, setNotes] = useState('')
  const [shortcutDraft, setShortcutDraft] = useState('Alt+Shift+K')
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const { plan } = usePlan()
  const [sync, setSync] = useState<SyncState>({ phase: 'idle', lastSyncedAt: null })
  const [updates, setUpdates] = useState<UpdateState | null>(null)
  const [diagnostics, setDiagnostics] = useState<DiagnosticsState | null>(null)
  const [rageState, setRageState] = useState<RageState | null>(null)
  const [rageConsentOpen, setRageConsentOpen] = useState(false)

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
    return () => { offAccount(); offSync(); offUpdates(); offRage() }
  }, [])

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
        setLangVoices({
          language: vr.data.language ?? '',
          picked: vr.data.languageVoice ?? '',
          auto: vr.data.languageVoiceAuto ?? '',
          options: vr.data.languageVoices ?? [],
        })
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

  const setPref = async (patch: Partial<Prefs>, message = 'Saved') => {
    setPrefs(await kalki().prefs.set(patch))
    flash(message)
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
                    <span className={`block text-[13px] ${on ? 'font-medium' : ''}`}>{uiText(label)}</span>
                    <span className="block truncate text-[11px] text-mut">{uiText(blurb)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </nav>

        <div className="min-w-0 flex-1" ref={resultsRef}>
          <div className="mb-5 flex items-end justify-between">
            <h2 className="m-0 font-display text-[20px] font-semibold text-text">
              {words.length ? `Results for “${query.trim()}”` : uiText(TABS.find(([id]) => id === tab)?.[1] ?? '')}
            </h2>
            <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{uiText(saved)}</span>
          </div>
          {/* Narrow windows: the rail is hidden, so keep a compact picker. */}
          <div className="mb-5 flex flex-wrap gap-2 md:hidden">
            <input type="search" aria-label="Search settings" placeholder="Search settings" value={query} onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-3 py-1.5 text-[13px] text-text outline-none" />
            <select aria-label="Settings category" value={tab} onChange={(e) => { setQuery(''); setTab(e.target.value as SettingsTab) }}
              className="rounded-lg border border-line bg-inset px-2 py-1.5 text-[13px] text-text">
              {TABS.map(([id, label]) => <option key={id} value={id}>{uiText(label)}</option>)}
            </select>
          </div>
          {hits === 0 && <p className="mb-6 rounded-xl border border-line px-4 py-6 text-center text-[13px] text-mut">No settings match “{query.trim()}”. Try a shorter word, like “voice” or “theme”.</p>}
          <SearchCtx.Provider value={words}>
            <div className={words.length ? 'kl-set-searching' : ''}>
              {problem && <p role="alert" className="mb-6 rounded-lg border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">{problem}</p>}

              {show('general') && (
                <GeneralTab values={values} prefs={prefs} save={save} setPref={setPref} onOpenThemes={() => { setQuery(''); setTab('themes') }} />
              )}

              {show('themes') && (
                <ThemesTab prefs={prefs} plan={plan} setPref={setPref} setPrefs={setPrefs} flash={flash} />
              )}

              {show('voice') && (
                <VoiceTab
                  values={values}
                  prefs={prefs}
                  persona={persona}
                  voiceCatalog={voiceCatalog}
                  voicePlan={voicePlan}
                  langVoices={langVoices}
                  setLangVoices={setLangVoices}
                  save={save}
                  setPref={setPref}
                  flash={flash}
                />
              )}

              {show('ai') && (
                <AiTab
                  values={values}
                  prefs={prefs}
                  persona={persona}
                  humor={humor}
                  length={length}
                  notes={notes}
                  setNotes={setNotes}
                  secretStatus={secretStatus}
                  keyDrafts={keyDrafts}
                  setKeyDrafts={setKeyDrafts}
                  vaultConfiguredCount={vaultConfiguredCount}
                  save={save}
                  saveSecretKey={saveSecretKey}
                  clearSecretKey={clearSecretKey}
                />
              )}

              {show('companion') && (
                <CompanionTab
                  values={values}
                  prefs={prefs}
                  plan={plan}
                  shortcutDraft={shortcutDraft}
                  setShortcutDraft={setShortcutDraft}
                  rageState={rageState}
                  setRageState={setRageState}
                  setRageConsentOpen={setRageConsentOpen}
                  save={save}
                  setPref={setPref}
                  flash={flash}
                />
              )}

              {show('alerts') && <AlertsTab values={values} save={save} />}

              {show('labs') && <LabsTab prefs={prefs} values={values} setPref={setPref} save={save} openLabPage={openLabPage} />}

              {show('privacy') && <PrivacyTab values={values} prefs={prefs} setPrefs={setPrefs} save={save} />}

              {show('account') && (
                <AccountTab
                  values={values}
                  prefs={prefs}
                  setPrefs={setPrefs}
                  account={account}
                  sync={sync}
                  updates={updates}
                  setUpdates={setUpdates}
                  diagnostics={diagnostics}
                  setDiagnostics={setDiagnostics}
                  cacheSize={cacheSize}
                  setCacheSize={setCacheSize}
                  secretStatus={secretStatus}
                  keyDrafts={keyDrafts}
                  setKeyDrafts={setKeyDrafts}
                  save={save}
                  saveSecretKey={saveSecretKey}
                  clearSecretKey={clearSecretKey}
                  setPref={setPref}
                  setProblem={setProblem}
                  flash={flash}
                  reloadSettings={reloadSettings}
                  onOpenIntegrations={onOpenIntegrations}
                />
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
