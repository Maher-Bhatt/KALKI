/**
 * Integrations & Skills: practical zero-key local integrations first (Installed Windows Apps,
 * Built-in Audio Engine, iCal .ics Feed Calendar Sync, Passive Link Safety, IMAP Email), with
 * optional Developer API/OAuth keys neatly tucked inside a collapsible Advanced section, plus Skills.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  AppWindow, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Code2,
  GitBranch, Globe, KeyRound, Mail, Music2, ShieldCheck, Sliders, Trash2,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

interface SkillItem {
  id?: string
  name: string
  description?: string
  enabled?: boolean
}

type ConfigTarget = 'ical' | 'email' | 'spotify' | 'github' | 'google' | null

export function IntegrationsPage() {
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState<ConfigTarget>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [secretStatus, setSecretStatus] = useState<Record<string, boolean>>({})
  const [icalFeed, setIcalFeed] = useState('')
  const [form, setForm] = useState({
    EMAIL_ADDRESS: '',
    EMAIL_APP_PASSWORD: '',
    SPOTIFY_CLIENT_ID: '',
    SPOTIFY_CLIENT_SECRET: '',
    GITHUB_TOKEN: '',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GOOGLE_PROJECT_ID: '',
  })

  const flash = (m: string) => {
    setErr('')
    setMsg(m)
    setTimeout(() => setMsg((cur) => (cur === m ? '' : cur)), 3000)
  }

  const loadSkills = useCallback(async () => {
    if (!ready) return
    const [skRes, stRes, calRes] = await Promise.all([
      kalki().get<{ skills?: SkillItem[] }>('/api/skills/list'),
      kalki().get<{ settings?: Record<string, unknown>; secretStatus?: Record<string, boolean> }>('/api/settings/get'),
      kalki().get<{ icalUrl?: string }>('/api/calendar/status'),
    ])
    if (skRes.ok && Array.isArray(skRes.data?.skills)) setSkills(skRes.data.skills)
    if (calRes.ok && calRes.data?.icalUrl) setIcalFeed(calRes.data.icalUrl)
    if (stRes.ok) {
      const v = stRes.data.settings ?? {}
      setSecretStatus(stRes.data.secretStatus ?? {})
      setForm((f) => ({
        ...f,
        EMAIL_ADDRESS: String(v.EMAIL_ADDRESS ?? ''),
        SPOTIFY_CLIENT_ID: String(v.SPOTIFY_CLIENT_ID ?? ''),
        GOOGLE_CLIENT_ID: String(v.GOOGLE_CLIENT_ID ?? ''),
        GOOGLE_PROJECT_ID: String(v.GOOGLE_PROJECT_ID ?? ''),
      }))
      if (v.ICAL_FEED_URL) setIcalFeed(String(v.ICAL_FEED_URL))
    }
  }, [ready])

  useEffect(() => {
    void loadSkills()
  }, [loadSkills])

  const toggleSkill = async (skill: SkillItem) => {
    play('tick')
    await kalki().post('/api/skills/toggle', { name: skill.id ?? skill.name, enabled: !skill.enabled })
    await loadSkills()
    flash(`${skill.name} ${!skill.enabled ? 'enabled' : 'disabled'}`)
  }

  const saveIntegration = async (patch: Record<string, unknown>, label: string, testRoute?: string) => {
    play('tick')
    setErr('')
    const r = await kalki().post<{ ok?: boolean; error?: string; secretStatus?: Record<string, boolean> }>('/api/settings/save', patch)
    if (!r.ok || r.data?.ok === false) {
      setErr(r.data?.error || 'Could not save integration settings.')
      return
    }
    if (r.data?.secretStatus) setSecretStatus(r.data.secretStatus)
    setForm((f) => ({ ...f, EMAIL_APP_PASSWORD: '', SPOTIFY_CLIENT_SECRET: '', GITHUB_TOKEN: '', GOOGLE_CLIENT_SECRET: '' }))
    if (testRoute) {
      const t = await kalki().get<{ ok?: boolean; message?: string }>(testRoute)
      flash(t.data?.message || `${label} saved`)
    } else {
      flash(`${label} saved`)
    }
  }

  const clearSecret = async (key: string, label: string) => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; secretStatus?: Record<string, boolean> }>('/api/settings/save', { clearKeys: [key] })
    if (r.ok && r.data?.secretStatus) setSecretStatus(r.data.secretStatus)
    flash(`Removed ${label}`)
  }

  const connectGoogleOAuth = async () => {
    play('tick')
    setErr('')
    const r = await kalki().post<{ ok?: boolean; authUrl?: string; message?: string; error?: string }>('/api/calendar/connect', {})
    if (r.ok && r.data?.ok) {
      if (r.data.authUrl) void kalki().openExternal?.(r.data.authUrl)
      flash(r.data.message || 'Opened Google sign-in in browser.')
    } else {
      setErr(r.data?.error || 'Configure Google OAuth credentials below first, or use the zero-key iCal (.ics) feed above.')
      setShowAdvanced(true)
      setEditing('google')
    }
  }

  const syncIcal = async () => {
    play('tick')
    setErr('')
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/calendar/ical', { url: icalFeed.trim() })
    if (r.ok && r.data?.ok) {
      setEditing(null)
      flash(r.data.message || 'Calendar synced.')
      void loadSkills()
    } else {
      setErr(r.data?.error || 'Invalid iCal feed URL.')
    }
  }

  const practicalCards = [
    {
      name: 'Calendar (iCal / Google)',
      icon: CalendarDays,
      connected: Boolean(status?.gcalConfigured || icalFeed.trim()),
      detail: status?.gcalConfigured
        ? (icalFeed.trim() ? 'Synced via zero-key .ics calendar feed.' : 'Connected via Google OAuth.')
        : 'Paste any Google, Apple, or Outlook .ics link — zero developer keys needed.',
      action: () => setEditing(editing === 'ical' ? null : 'ical'),
      actionLabel: icalFeed.trim() ? 'Update Feed' : 'Paste .ics Link',
    },
    {
      name: 'Windows Apps & Hardware',
      icon: AppWindow,
      connected: true,
      detail: 'Launches installed PC & Store apps, controls Master Volume, Brightness, and Media keys.',
    },
    {
      name: 'Music & Audio Engine',
      icon: Music2,
      connected: true,
      detail: status?.spotifyConfigured ? 'Spotify API connected + built-in stream ready.' : 'Built-in stream + Apple Music auto-fallback ready.',
    },
    {
      name: 'Passive Link & Defender Guard',
      icon: ShieldCheck,
      connected: true,
      detail: 'Checks suspicious links (DNS/TLS/headers) & monitors Windows Defender status.',
    },
    {
      name: 'Email (IMAP Read)',
      icon: Mail,
      connected: Boolean(status?.mailConfigured || secretStatus.EMAIL_APP_PASSWORD),
      detail: (status?.mailConfigured || secretStatus.EMAIL_APP_PASSWORD)
        ? 'Unread primary messages are available cleanly.'
        : 'Add your address and an app password to read inbox updates.',
      action: () => setEditing(editing === 'email' ? null : 'email'),
      actionLabel: (status?.mailConfigured || secretStatus.EMAIL_APP_PASSWORD) ? 'Configure' : 'Setup Email',
    },
  ]

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[920px]">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Integrations & Skills</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Zero-key OS controls and feeds up front; optional developer keys cleanly tucked below.</p>
          </div>
          {msg && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{msg}</span>}
        </header>

        {err && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-dng">
            <span>{err}</span>
            <button type="button" onClick={() => setErr('')} className="text-[11px] underline">Dismiss</button>
          </div>
        )}

        {/* Drawer for Practical Setup (iCal / Email) */}
        {(editing === 'ical' || editing === 'email') && (
          <div className="glass-card kl-popover-in mb-5 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-fil">
                {editing === 'ical' ? 'Sync Calendar via iCal (.ics) Feed' : 'Email (IMAP) Setup'}
              </span>
              <button type="button" onClick={() => setEditing(null)} className="text-[12px] text-mut hover:text-text">Close</button>
            </div>

            {editing === 'ical' && (
              <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void syncIcal() }}>
                <input
                  value={icalFeed}
                  onChange={(e) => setIcalFeed(e.target.value)}
                  placeholder="https://calendar.google.com/calendar/ical/.../basic.ics (or Outlook/Apple webcal link)"
                  className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-2 font-mono text-[12px] text-text outline-none focus:border-lst"
                />
                <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[12.5px] font-medium text-on-fil">
                  {icalFeed.trim() ? 'Sync Calendar' : 'Clear Feed'}
                </button>
              </form>
            )}

            {editing === 'email' && (
              <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => {
                e.preventDefault()
                const patch: Record<string, string> = { EMAIL_ADDRESS: form.EMAIL_ADDRESS.trim() }
                if (form.EMAIL_APP_PASSWORD.trim()) patch.EMAIL_APP_PASSWORD = form.EMAIL_APP_PASSWORD.trim()
                void saveIntegration(patch, 'Email settings')
              }}>
                <input type="email" value={form.EMAIL_ADDRESS} onChange={(e) => setForm((f) => ({ ...f, EMAIL_ADDRESS: e.target.value }))}
                  placeholder="Email address (e.g. you@gmail.com)" className="rounded-xl border border-subtle bg-raised px-3 py-2 text-[13px] text-text outline-none focus:border-lst" />
                <div className="flex gap-2">
                  <input type="password" value={form.EMAIL_APP_PASSWORD} onChange={(e) => setForm((f) => ({ ...f, EMAIL_APP_PASSWORD: e.target.value }))}
                    placeholder={secretStatus.EMAIL_APP_PASSWORD ? 'App password set — replace…' : 'IMAP App Password'}
                    className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                  {secretStatus.EMAIL_APP_PASSWORD && (
                    <button type="button" title="Clear app password" onClick={() => void clearSecret('EMAIL_APP_PASSWORD', 'Email password')}
                      className="rounded-xl bg-overlay px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                </div>
                <div className="flex justify-end gap-2 md:col-span-2">
                  <button type="button" onClick={() => {
                    play('tick')
                    void kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/email/test', {}).then((r) => {
                      if (r.ok && r.data?.ok) flash(r.data.message || 'IMAP connection succeeded')
                      else setErr(r.data?.error || 'Could not sign into IMAP server.')
                    })
                  }} className="surface-pill rounded-xl px-3.5 py-1.5 text-[12px] text-t2">Test Inbox</button>
                  <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save Email</button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Practical Integrations Grid */}
        <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {practicalCards.map((c) => {
            const Icon = c.icon
            return (
              <div key={c.name} className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[13.5px] font-medium text-text">
                      <Icon size={15} className="shrink-0 text-fil" />
                      {c.name}
                    </span>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      c.connected ? 'bg-ok/15 text-ok' : 'surface-pill text-mut'
                    }`}>
                      <span className={`size-1.5 rounded-full ${c.connected ? 'bg-ok' : 'bg-lst'}`} />
                      {c.connected ? 'Active' : 'Setup'}
                    </span>
                  </div>
                  <p className="m-0 text-[12px] leading-5 text-mut">{c.detail}</p>
                </div>
                {c.action && (
                  <button type="button" onClick={c.action}
                    className="kl-btn-press surface-pill mt-3 w-full rounded-lg py-1.5 text-[12px] text-t2 hover:text-text">
                    {c.actionLabel}
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {/* Collapsible Advanced Developer Keys */}
        <section className="glass-card mb-8 overflow-hidden">
          <button
            type="button"
            onClick={() => { play('tick'); setShowAdvanced((v) => !v) }}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-float/30"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound size={15} className="text-mut" />
              <span className="text-[13.5px] font-medium text-text">Advanced Developer Keys (Optional)</span>
              <span className="text-[11.5px] text-mut">Google OAuth Client, Spotify API, GitHub PAT</span>
            </div>
            {showAdvanced ? <ChevronDown size={15} className="text-mut" /> : <ChevronRight size={15} className="text-mut" />}
          </button>

          {showAdvanced && (
            <div className="space-y-4 border-t border-subtle p-5">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="surface-soft rounded-xl p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text"><Globe size={14} className="text-fil" /> Google OAuth</span>
                    <button type="button" onClick={() => setEditing(editing === 'google' ? null : 'google')} className="text-[11.5px] text-fil hover:underline">Edit keys</button>
                  </div>
                  <p className="m-0 mb-2.5 text-[11.5px] text-mut">Required only if you want two-way event creation & Gmail access.</p>
                  <button type="button" onClick={() => void connectGoogleOAuth()} className="surface-pill w-full rounded-lg py-1.5 text-[12px] text-t2 hover:text-text">
                    Connect Google in Browser
                  </button>
                </div>

                <div className="surface-soft rounded-xl p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text"><Music2 size={14} className="text-fil" /> Spotify Developer API</span>
                    <button type="button" onClick={() => setEditing(editing === 'spotify' ? null : 'spotify')} className="text-[11.5px] text-fil hover:underline">Edit keys</button>
                  </div>
                  <p className="m-0 text-[11.5px] text-mut">Optional Spotify App Client ID/Secret for playback control (Redirect: <code className="font-mono text-[10px]">127.0.0.1:8889/callback</code>).</p>
                </div>

                <div className="surface-soft rounded-xl p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text"><GitBranch size={14} className="text-fil" /> GitHub Token</span>
                    <button type="button" onClick={() => setEditing(editing === 'github' ? null : 'github')} className="text-[11.5px] text-fil hover:underline">Edit token</button>
                  </div>
                  <p className="m-0 text-[11.5px] text-mut">Optional Personal Access Token (PAT) for repo & PR status lookups.</p>
                </div>
              </div>

              {editing === 'google' && (
                <form className="grid gap-2.5 rounded-xl bg-inset/60 p-3.5 md:grid-cols-3" onSubmit={(e) => {
                  e.preventDefault()
                  const patch: Record<string, string> = { GOOGLE_CLIENT_ID: form.GOOGLE_CLIENT_ID.trim(), GOOGLE_PROJECT_ID: form.GOOGLE_PROJECT_ID.trim() }
                  if (form.GOOGLE_CLIENT_SECRET.trim()) patch.GOOGLE_CLIENT_SECRET = form.GOOGLE_CLIENT_SECRET.trim()
                  void saveIntegration(patch, 'Google OAuth', '/api/settings/test_google')
                }}>
                  <input value={form.GOOGLE_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_ID: e.target.value }))}
                    placeholder="Google Client ID" className="rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                  <input type="password" value={form.GOOGLE_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_SECRET: e.target.value }))}
                    placeholder={secretStatus.GOOGLE_CLIENT_SECRET ? 'Secret set (replace…)' : 'Google Client Secret'}
                    className="rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                  <input value={form.GOOGLE_PROJECT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_PROJECT_ID: e.target.value }))}
                    placeholder="Google Project ID" className="rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                  <div className="flex justify-end md:col-span-3">
                    <button type="submit" className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil">Save Google Keys</button>
                  </div>
                </form>
              )}

              {editing === 'spotify' && (
                <form className="grid gap-2.5 rounded-xl bg-inset/60 p-3.5 md:grid-cols-2" onSubmit={(e) => {
                  e.preventDefault()
                  const patch: Record<string, string> = { SPOTIFY_CLIENT_ID: form.SPOTIFY_CLIENT_ID.trim() }
                  if (form.SPOTIFY_CLIENT_SECRET.trim()) patch.SPOTIFY_CLIENT_SECRET = form.SPOTIFY_CLIENT_SECRET.trim()
                  void saveIntegration(patch, 'Spotify credentials', '/api/settings/test_spotify')
                }}>
                  <input value={form.SPOTIFY_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, SPOTIFY_CLIENT_ID: e.target.value }))}
                    placeholder="Spotify Client ID" className="rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                  <div className="flex gap-2">
                    <input type="password" value={form.SPOTIFY_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, SPOTIFY_CLIENT_SECRET: e.target.value }))}
                      placeholder={secretStatus.SPOTIFY_CLIENT_SECRET ? 'Secret set (replace…)' : 'Spotify Client Secret'}
                      className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                    {secretStatus.SPOTIFY_CLIENT_SECRET && (
                      <button type="button" onClick={() => void clearSecret('SPOTIFY_CLIENT_SECRET', 'Spotify secret')}
                        className="rounded-xl bg-raised px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                    )}
                  </div>
                  <div className="flex justify-end md:col-span-2">
                    <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12px] font-medium text-on-fil">Save Spotify Keys</button>
                  </div>
                </form>
              )}

              {editing === 'github' && (
                <form className="flex flex-wrap items-center gap-2.5 rounded-xl bg-inset/60 p-3.5" onSubmit={(e) => {
                  e.preventDefault()
                  if (!form.GITHUB_TOKEN.trim()) return
                  void saveIntegration({ GITHUB_TOKEN: form.GITHUB_TOKEN.trim() }, 'GitHub token')
                }}>
                  {secretStatus.GITHUB_TOKEN && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2.5 py-1 font-mono text-[10.5px] text-ok"><CheckCircle2 size={11} /> Set</span>
                  )}
                  <input type="password" value={form.GITHUB_TOKEN} onChange={(e) => setForm((f) => ({ ...f, GITHUB_TOKEN: e.target.value }))}
                    placeholder={secretStatus.GITHUB_TOKEN ? 'Paste new PAT…' : 'GitHub PAT (ghp_...)'}
                    className="min-w-[240px] flex-1 rounded-xl border border-subtle bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                  {secretStatus.GITHUB_TOKEN && (
                    <button type="button" onClick={() => void clearSecret('GITHUB_TOKEN', 'GitHub token')}
                      className="rounded-xl bg-raised p-2 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                  <button type="submit" disabled={!form.GITHUB_TOKEN.trim()} className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-35">Save Token</button>
                </form>
              )}
            </div>
          )}
        </section>

        {/* Active KALKI Skills */}
        <section>
          <div className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
            <Sliders size={12} /> Active KALKI Skills ({skills.length})
          </div>
          {skills.length === 0 ? (
            <div className="glass-card flex items-center gap-3 p-5 text-[13px] text-mut">
              <Code2 size={16} /> No optional skill plugins installed in <code className="font-mono text-[11.5px]">skills/</code> yet.
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {skills.map((sk) => (
                <div key={sk.id ?? sk.name} className="glass-card flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-medium text-text">{sk.name}</div>
                    {sk.description && <div className="truncate text-[12px] text-mut">{sk.description}</div>}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!sk.enabled}
                    onClick={() => void toggleSkill(sk)}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${sk.enabled ? 'bg-fil' : 'bg-line'}`}
                  >
                    <span className={`block size-4 translate-y-0.5 rounded-full bg-void transition-transform ${sk.enabled ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
