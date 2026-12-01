/**
 * Integrations & Skills: restores the crisp 6-card hub (AI Engine, Voice Listener,
 * Google/iCal Calendar with zero-key .ics + working OAuth, Email, Spotify Music, GitHub),
 * step-by-step developer link helpers, and live Assistant Skills toggles.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays, CheckCircle2, Cpu, ExternalLink, GitBranch, Mail, Mic, Music2, Sparkles, Trash2, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface SkillItem {
  id?: string
  name: string
  description?: string
  enabled?: boolean
}

type ConfigTarget = 'calendar' | 'email' | 'spotify' | 'github' | null

export function IntegrationsPage() {
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState<ConfigTarget>(null)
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
    flash(`${label} removed`)
  }

  const syncIcal = async () => {
    play('tick')
    setErr('')
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/calendar/ical', { url: icalFeed.trim() })
    if (r.ok && r.data?.ok) {
      flash(r.data.message || 'Calendar synced.')
      void loadSkills()
    } else {
      setErr(r.data?.error || 'Invalid iCal (.ics) feed link.')
    }
  }

  const connectGoogleOAuth = async () => {
    play('tick')
    setErr('')
    const r = await kalki().post<{ ok?: boolean; authUrl?: string; message?: string; error?: string }>('/api/calendar/connect', {})
    if (r.ok && r.data?.ok) {
      flash(r.data.message || 'Opened Google sign-in in your browser.')
    } else {
      setErr(r.data?.error || 'Enter your Google OAuth Client ID & Secret below, OR use the instant 1-click .ics Calendar Link above.')
    }
  }

  const aiReady = Boolean(status?.aiConfigured || status?.groqConfigured || status?.cloudConfigured || status?.ollamaOnline)
  const calReady = Boolean(status?.gcalConfigured || icalFeed.trim())

  const cards = [
    {
      name: 'AI Engine',
      icon: Sparkles,
      connected: aiReady,
      detail: aiReady ? `Active model: ${status?.model || 'auto'}` : 'Configure keys or local Ollama in Settings → AI & Keys.',
      action: undefined as (() => void) | undefined,
      actionLabel: '',
    },
    {
      name: 'Voice Listener',
      icon: Mic,
      connected: Boolean(status?.listenerOnline),
      detail: `Listening mode: ${status?.listenMode === 'always' ? 'Wake word (Always)' : 'Push-to-talk'} · Instant local voice active.`,
      action: undefined,
      actionLabel: '',
    },
    {
      name: 'Google Calendar',
      icon: CalendarDays,
      connected: calReady,
      detail: calReady
        ? (icalFeed.trim() ? 'Synced via .ics calendar link for today & Notch.' : 'Connected via Google OAuth.')
        : 'Paste a free .ics feed (zero keys) or connect Google OAuth.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'calendar' ? null : 'calendar')) },
      actionLabel: calReady ? 'Manage' : 'Connect Calendar',
    },
    {
      name: 'Email (IMAP)',
      icon: Mail,
      connected: Boolean(status?.mailConfigured || secretStatus.EMAIL_APP_PASSWORD),
      detail: status?.mailConfigured
        ? `${status.unreadImportant ?? 0} important unread messages ready.`
        : 'Configure email & Gmail App Password to read inbox updates.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'email' ? null : 'email')) },
      actionLabel: (status?.mailConfigured || secretStatus.EMAIL_APP_PASSWORD) ? 'Configure' : 'Setup Email',
    },
    {
      name: 'Spotify & Audio',
      icon: Music2,
      connected: Boolean(status?.spotifyConfigured || secretStatus.SPOTIFY_CLIENT_SECRET),
      detail: status?.spotifyConfigured
        ? 'Spotify Web API playback linked.'
        : 'Built-in music & Apple Music already work; link Spotify API optionally.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'spotify' ? null : 'spotify')) },
      actionLabel: status?.spotifyConfigured ? 'Configure' : 'Link Spotify',
    },
    {
      name: 'GitHub',
      icon: GitBranch,
      connected: Boolean(status?.githubConfigured || secretStatus.GITHUB_TOKEN),
      detail: status?.githubConfigured ? 'Token stored; ask about repos, PRs & issues.' : 'Optional Personal Access Token for repo lookups.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'github' ? null : 'github')) },
      actionLabel: (status?.githubConfigured || secretStatus.GITHUB_TOKEN) ? 'Manage Token' : 'Add Token',
    },
  ]

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[920px]">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Integrations & Skills</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Connect external services cleanly, sync calendars without developer keys, and toggle skills.</p>
          </div>
          {msg && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{msg}</span>}
        </header>

        {err && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-dng">
            <span>{err}</span>
            <button type="button" onClick={() => setErr('')} className="text-[11px] underline">Dismiss</button>
          </div>
        )}

        {editing && (
          <div className="glass-card kl-popover-in mb-6 p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-fil">
                {editing === 'calendar' ? 'Calendar Setup (Zero-Key .ics or Google OAuth)'
                  : editing === 'email' ? 'Email (IMAP) Setup'
                    : editing === 'spotify' ? 'Spotify API Credentials'
                      : 'GitHub Personal Access Token'}
              </span>
              <button type="button" onClick={() => setEditing(null)} className="grid size-7 place-items-center rounded-lg text-mut hover:bg-float hover:text-text">
                <X size={14} />
              </button>
            </div>

            {editing === 'calendar' && (
              <div className="space-y-5">
                {/* Method 1: Instant Zero-Key iCal */}
                <div className="rounded-xl border border-subtle bg-inset/60 p-4">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-medium text-text">Option A — Instant Sync via Calendar Link (Recommended · Zero API Keys)</span>
                    <button type="button" onClick={() => void kalki().openExternal?.('https://calendar.google.com/calendar/u/0/r/settings')}
                      className="inline-flex items-center gap-1 text-[11.5px] text-fil hover:underline">
                      Open Google Calendar Settings <ExternalLink size={11} />
                    </button>
                  </div>
                  <p className="m-0 mb-3 text-[12px] text-mut">
                    In Google/Outlook/Apple Calendar Settings → select your calendar → copy &ldquo;Secret address in iCal format&rdquo; (.ics) and paste below.
                  </p>
                  <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void syncIcal() }}>
                    <input value={icalFeed} onChange={(e) => setIcalFeed(e.target.value)}
                      placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                      className="min-w-0 flex-1 rounded-xl border border-line bg-raised px-3 py-2 font-mono text-[12px] text-text outline-none focus:border-lst" />
                    <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[12.5px] font-medium text-on-fil">
                      {icalFeed.trim() ? 'Sync .ics Feed' : 'Clear Feed'}
                    </button>
                  </form>
                </div>

                {/* Method 2: Google OAuth */}
                <div className="rounded-xl border border-subtle bg-inset/60 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[13.5px] font-medium text-text">Option B — Full Google OAuth (Read + Create Events)</div>
                      <p className="m-0 text-[12px] text-mut">
                        Create Desktop App credentials in Google Cloud Console first, save them below, then click Connect.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => void kalki().openExternal?.('https://console.cloud.google.com/apis/credentials')}
                        className="surface-pill inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11.5px] text-t2 hover:text-text">
                        Google Console <ExternalLink size={11} />
                      </button>
                      <button type="button" onClick={() => void connectGoogleOAuth()}
                        className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil">
                        Connect in Browser
                      </button>
                    </div>
                  </div>
                  <form className="grid gap-2.5 md:grid-cols-3" onSubmit={(e) => {
                    e.preventDefault()
                    const patch: Record<string, string> = { GOOGLE_CLIENT_ID: form.GOOGLE_CLIENT_ID.trim(), GOOGLE_PROJECT_ID: form.GOOGLE_PROJECT_ID.trim() }
                    if (form.GOOGLE_CLIENT_SECRET.trim()) patch.GOOGLE_CLIENT_SECRET = form.GOOGLE_CLIENT_SECRET.trim()
                    void saveIntegration(patch, 'Google OAuth', '/api/settings/test_google')
                  }}>
                    <input value={form.GOOGLE_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_ID: e.target.value }))}
                      placeholder="Google Client ID" className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst" />
                    <input type="password" value={form.GOOGLE_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_SECRET: e.target.value }))}
                      placeholder={secretStatus.GOOGLE_CLIENT_SECRET ? 'Secret set (replace…)' : 'Google Client Secret'}
                      className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst" />
                    <input value={form.GOOGLE_PROJECT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_PROJECT_ID: e.target.value }))}
                      placeholder="Google Project ID" className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst" />
                    <div className="flex justify-end md:col-span-3">
                      <button type="submit" className="surface-pill rounded-xl px-3.5 py-1.5 text-[12px] text-t2">Save Credentials & Verify</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {editing === 'email' && (
              <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => {
                e.preventDefault()
                const patch: Record<string, string> = { EMAIL_ADDRESS: form.EMAIL_ADDRESS.trim() }
                if (form.EMAIL_APP_PASSWORD.trim()) patch.EMAIL_APP_PASSWORD = form.EMAIL_APP_PASSWORD.trim()
                void saveIntegration(patch, 'Email settings')
              }}>
                <input type="email" value={form.EMAIL_ADDRESS} onChange={(e) => setForm((f) => ({ ...f, EMAIL_ADDRESS: e.target.value }))}
                  placeholder="Email address (e.g. you@gmail.com)" className="rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-text outline-none focus:border-lst" />
                <div className="flex gap-2">
                  <input type="password" value={form.EMAIL_APP_PASSWORD} onChange={(e) => setForm((f) => ({ ...f, EMAIL_APP_PASSWORD: e.target.value }))}
                    placeholder={secretStatus.EMAIL_APP_PASSWORD ? 'App password set — replace…' : '16-char Gmail App Password'}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                  {secretStatus.EMAIL_APP_PASSWORD && (
                    <button type="button" title="Clear app password" onClick={() => void clearSecret('EMAIL_APP_PASSWORD', 'Email password')}
                      className="rounded-xl bg-overlay px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
                  <button type="button" onClick={() => void kalki().openExternal?.('https://myaccount.google.com/apppasswords')}
                    className="inline-flex items-center gap-1 text-[12px] text-fil hover:underline">
                    Create Gmail App Password <ExternalLink size={11} />
                  </button>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => {
                      play('tick')
                      void kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/email/test', {}).then((r) => {
                        if (r.ok && r.data?.ok) flash(r.data.message || 'IMAP connection succeeded')
                        else setErr(r.data?.error || 'Could not sign into IMAP server.')
                      })
                    }} className="surface-pill rounded-xl px-3.5 py-1.5 text-[12px] text-t2">Test Inbox</button>
                    <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save Email</button>
                  </div>
                </div>
              </form>
            )}

            {editing === 'spotify' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-mut">
                  <span>In Spotify Dashboard create an app with Redirect URI: <code className="rounded bg-inset px-1.5 py-0.5 font-mono text-[11px] text-t2">http://127.0.0.1:8889/callback</code></span>
                  <button type="button" onClick={() => void kalki().openExternal?.('https://developer.spotify.com/dashboard')}
                    className="inline-flex items-center gap-1 text-fil hover:underline">
                    Open Spotify Dashboard <ExternalLink size={11} />
                  </button>
                </div>
                <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => {
                  e.preventDefault()
                  const patch: Record<string, string> = { SPOTIFY_CLIENT_ID: form.SPOTIFY_CLIENT_ID.trim() }
                  if (form.SPOTIFY_CLIENT_SECRET.trim()) patch.SPOTIFY_CLIENT_SECRET = form.SPOTIFY_CLIENT_SECRET.trim()
                  void saveIntegration(patch, 'Spotify credentials', '/api/settings/test_spotify')
                }}>
                  <input value={form.SPOTIFY_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, SPOTIFY_CLIENT_ID: e.target.value }))}
                    placeholder="Spotify Client ID" className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                  <div className="flex gap-2">
                    <input type="password" value={form.SPOTIFY_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, SPOTIFY_CLIENT_SECRET: e.target.value }))}
                      placeholder={secretStatus.SPOTIFY_CLIENT_SECRET ? 'Secret set — replace…' : 'Spotify Client Secret'}
                      className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                    {secretStatus.SPOTIFY_CLIENT_SECRET && (
                      <button type="button" title="Clear Spotify secret" onClick={() => void clearSecret('SPOTIFY_CLIENT_SECRET', 'Spotify secret')}
                        className="rounded-xl bg-overlay px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                    )}
                  </div>
                  <div className="flex justify-end md:col-span-2">
                    <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save Spotify</button>
                  </div>
                </form>
              </div>
            )}

            {editing === 'github' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-mut">
                  <span>Generate a fine-grained or classic token (repo scope) to inspect issues, commits & PRs.</span>
                  <button type="button" onClick={() => void kalki().openExternal?.('https://github.com/settings/tokens')}
                    className="inline-flex items-center gap-1 text-fil hover:underline">
                    Generate GitHub Token <ExternalLink size={11} />
                  </button>
                </div>
                <form className="flex flex-wrap items-center gap-2.5" onSubmit={(e) => {
                  e.preventDefault()
                  if (!form.GITHUB_TOKEN.trim()) return
                  void saveIntegration({ GITHUB_TOKEN: form.GITHUB_TOKEN.trim() }, 'GitHub token')
                }}>
                  {secretStatus.GITHUB_TOKEN && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2.5 py-1 font-mono text-[10.5px] text-ok">
                      <CheckCircle2 size={11} /> Token set
                    </span>
                  )}
                  <input type="password" value={form.GITHUB_TOKEN} onChange={(e) => setForm((f) => ({ ...f, GITHUB_TOKEN: e.target.value }))}
                    placeholder={secretStatus.GITHUB_TOKEN ? 'Enter new token to replace…' : 'Paste GitHub PAT (ghp_...)'}
                    className="min-w-[260px] flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                  {secretStatus.GITHUB_TOKEN && (
                    <button type="button" title="Remove GitHub token" onClick={() => void clearSecret('GITHUB_TOKEN', 'GitHub token')}
                      className="rounded-xl bg-overlay p-2 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                  <button type="submit" disabled={!form.GITHUB_TOKEN.trim()}
                    className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[12.5px] font-medium text-on-fil disabled:opacity-35">Save Token</button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Classic Clean 6-Card Grid */}
        <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const Icon = c.icon
            return (
              <div key={c.name} className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[14px] font-medium text-text">
                      <Icon size={15} className="shrink-0 text-fil" />
                      {c.name}
                    </span>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      c.connected ? 'bg-ok/15 text-ok' : 'surface-pill text-mut'
                    }`}>
                      <span className={`size-1.5 rounded-full ${c.connected ? 'bg-ok' : 'bg-lst'}`} />
                      {c.connected ? 'Connected' : 'Off'}
                    </span>
                  </div>
                  <p className="m-0 text-[12.5px] leading-5 text-mut">{c.detail}</p>
                </div>
                {c.action && (
                  <button type="button" onClick={c.action}
                    className="kl-btn-press surface-pill mt-4 w-full rounded-lg py-1.5 text-[12px] text-t2 hover:text-text">
                    {c.actionLabel}
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {skills.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">
              <Cpu size={13} /> Assistant Skills
            </h2>
            <div className="surface-soft divide-subtle rounded-2xl">
              {skills.map((s) => (
                <div key={s.id ?? s.name} className="flex items-center gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] text-text">{s.name}</div>
                    {s.description && <div className="text-[12px] text-mut">{s.description}</div>}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(s.enabled)}
                    onClick={() => void toggleSkill(s)}
                    className={`relative h-6 w-10 rounded-full transition-colors ${s.enabled ? 'bg-fil' : 'bg-float'}`}
                  >
                    <span className={`absolute top-1 size-4 rounded-full transition-all ${s.enabled ? 'left-5 bg-on-fil' : 'left-1 bg-mut'}`} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
