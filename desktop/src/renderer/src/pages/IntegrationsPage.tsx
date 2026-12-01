/**
 * Integrations & Skills: shows real service connection state (/api/status), lets you connect
 * Google Calendar or open Email/Music, and toggle KALKI skills (/api/skills/list, toggle).
 */
import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, Cpu, GitBranch, Mail, Mic, Music2, Sparkles, Trash2, X } from 'lucide-react'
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
    setTimeout(() => setMsg((cur) => (cur === m ? '' : cur)), 2800)
  }

  const loadSkills = useCallback(async () => {
    if (!ready) return
    const [skRes, stRes] = await Promise.all([
      kalki().get<{ skills?: SkillItem[] }>('/api/skills/list'),
      kalki().get<{ settings?: Record<string, unknown>; secretStatus?: Record<string, boolean> }>('/api/settings/get'),
    ])
    if (skRes.ok && Array.isArray(skRes.data?.skills)) setSkills(skRes.data.skills)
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
    }
  }, [ready])

  useEffect(() => { void loadSkills() }, [loadSkills])

  const toggleSkill = async (skill: SkillItem) => {
    play('tick')
    await kalki().post('/api/skills/toggle', { name: skill.id ?? skill.name, enabled: !skill.enabled })
    await loadSkills()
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
    if (r.ok && r.data?.ok) {
      if (r.data.secretStatus) setSecretStatus(r.data.secretStatus)
      flash(`${label} removed`)
    }
  }

  const aiReady = Boolean(status?.aiConfigured || status?.groqConfigured || status?.cloudConfigured || status?.ollamaOnline)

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
      detail: status?.listenerOnline ? `Mode: ${status.listenMode}` : 'Local voice input runs via desktop talk button or wake listener.',
      action: undefined,
      actionLabel: '',
    },
    {
      name: 'Google Calendar',
      icon: CalendarDays,
      connected: Boolean(status?.gcalConfigured),
      detail: status?.gcalConfigured ? 'Synced for today briefings and notch timeline.' : 'Connect Google OAuth for live meetings and reminders.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'calendar' ? null : 'calendar')) },
      actionLabel: status?.gcalConfigured ? 'Manage' : 'Configure',
    },
    {
      name: 'Email',
      icon: Mail,
      connected: Boolean(status?.mailConfigured),
      detail: status?.mailConfigured ? `Unread important: ${status?.unreadImportant ?? 0}` : 'Add your IMAP address & app password natively.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'email' ? null : 'email')) },
      actionLabel: status?.mailConfigured ? 'Manage' : 'Configure',
    },
    {
      name: 'Spotify',
      icon: Music2,
      connected: Boolean(status?.spotifyConfigured),
      detail: status?.spotifyConfigured ? 'Spotify playback API ready.' : 'Connect Spotify credentials or use KALKI Music directly.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'spotify' ? null : 'spotify')) },
      actionLabel: status?.spotifyConfigured ? 'Manage' : 'Configure',
    },
    {
      name: 'GitHub',
      icon: GitBranch,
      connected: Boolean(status?.githubConfigured || secretStatus.GITHUB_TOKEN),
      detail: (status?.githubConfigured || secretStatus.GITHUB_TOKEN) ? 'Repositories and PR status available.' : 'Add a personal access token to track PRs & repos.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'github' ? null : 'github')) },
      actionLabel: (status?.githubConfigured || secretStatus.GITHUB_TOKEN) ? 'Manage' : 'Configure',
    },
  ]

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8 kl-content-in">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">Integrations</h1>
            <p className="mt-1 text-[13px] text-mut">Connected services and modular skills available to KALKI.</p>
          </div>
          {msg && <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-fil">{msg}</span>}
        </div>

        {err && <p role="alert" className="mb-4 rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-dng">{err}</p>}

        {editing && (
          <div className="kl-content-in glass-card mb-6 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-fil">
                Configure {editing === 'calendar' ? 'Google Calendar' : editing === 'email' ? 'Email (IMAP)' : editing === 'spotify' ? 'Spotify API' : 'GitHub Token'}
              </span>
              <button type="button" aria-label="Close panel" onClick={() => setEditing(null)} className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text">
                <X size={14} />
              </button>
            </div>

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
                    placeholder={secretStatus.EMAIL_APP_PASSWORD ? 'App password set — enter to replace' : 'App password'}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                  {secretStatus.EMAIL_APP_PASSWORD && (
                    <button type="button" title="Clear app password" onClick={() => void clearSecret('EMAIL_APP_PASSWORD', 'Email password')}
                      className="rounded-xl bg-raised px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                </div>
                <div className="flex justify-end md:col-span-2">
                  <button type="submit" className="rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save Email</button>
                </div>
              </form>
            )}

            {editing === 'spotify' && (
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
                    placeholder={secretStatus.SPOTIFY_CLIENT_SECRET ? 'Client secret set — enter to replace' : 'Spotify Client Secret'}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                  {secretStatus.SPOTIFY_CLIENT_SECRET && (
                    <button type="button" title="Clear Spotify secret" onClick={() => void clearSecret('SPOTIFY_CLIENT_SECRET', 'Spotify secret')}
                      className="rounded-xl bg-raised px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                </div>
                <div className="flex justify-end md:col-span-2">
                  <button type="submit" className="rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save & Check Spotify</button>
                </div>
              </form>
            )}

            {editing === 'github' && (
              <form className="flex flex-wrap items-center gap-2.5" onSubmit={(e) => {
                e.preventDefault()
                if (!form.GITHUB_TOKEN.trim()) return
                void saveIntegration({ GITHUB_TOKEN: form.GITHUB_TOKEN.trim() }, 'GitHub token')
              }}>
                {secretStatus.GITHUB_TOKEN && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2.5 py-1 font-mono text-[10.5px] text-ok"><CheckCircle2 size={11} /> Token set</span>
                )}
                <input type="password" value={form.GITHUB_TOKEN} onChange={(e) => setForm((f) => ({ ...f, GITHUB_TOKEN: e.target.value }))}
                  placeholder={secretStatus.GITHUB_TOKEN ? 'Paste new PAT to replace…' : 'GitHub Personal Access Token (ghp_...)'}
                  className="min-w-[240px] flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none focus:border-lst" />
                {secretStatus.GITHUB_TOKEN && (
                  <button type="button" title="Clear GitHub token" onClick={() => void clearSecret('GITHUB_TOKEN', 'GitHub token')}
                    className="rounded-xl bg-raised p-2 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                )}
                <button type="submit" disabled={!form.GITHUB_TOKEN.trim()} className="rounded-xl bg-fil px-4 py-2 text-[12.5px] font-medium text-on-fil disabled:opacity-35">Save Token</button>
              </form>
            )}

            {editing === 'calendar' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 text-[12.5px] text-mut">Save your Google OAuth credentials (optional if already linked), then start Google browser sign-in.</p>
                  <button type="button" onClick={() => {
                    play('tick')
                    void kalki().post('/api/calendar/connect', {})
                    flash('Started Google sign-in in your browser')
                  }} className="rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil">
                    Connect in browser
                  </button>
                </div>
                <form className="grid gap-2.5 md:grid-cols-3" onSubmit={(e) => {
                  e.preventDefault()
                  const patch: Record<string, string> = {
                    GOOGLE_CLIENT_ID: form.GOOGLE_CLIENT_ID.trim(),
                    GOOGLE_PROJECT_ID: form.GOOGLE_PROJECT_ID.trim(),
                  }
                  if (form.GOOGLE_CLIENT_SECRET.trim()) patch.GOOGLE_CLIENT_SECRET = form.GOOGLE_CLIENT_SECRET.trim()
                  void saveIntegration(patch, 'Google OAuth', '/api/settings/test_google')
                }}>
                  <input value={form.GOOGLE_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_ID: e.target.value }))}
                    placeholder="Google Client ID" className="rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst" />
                  <input type="password" value={form.GOOGLE_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_SECRET: e.target.value }))}
                    placeholder={secretStatus.GOOGLE_CLIENT_SECRET ? 'Secret set (replace…)' : 'Google Client Secret'}
                    className="rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst" />
                  <input value={form.GOOGLE_PROJECT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_PROJECT_ID: e.target.value }))}
                    placeholder="Google Project ID" className="rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none focus:border-lst" />
                  <div className="flex justify-end md:col-span-3">
                    <button type="submit" className="surface-pill rounded-xl px-3.5 py-1.5 text-[12px] text-t2">Save Credentials & Verify</button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const Icon = c.icon
            return (
              <div key={c.name} className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[14px] font-medium text-text">
                      <Icon size={15} className="text-fil" />
                      {c.name}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      c.connected ? 'bg-ok/15 text-ok' : 'surface-pill text-mut'
                    }`}>
                      <span className={`size-1.5 rounded-full ${c.connected ? 'bg-ok' : 'bg-lst'}`} />
                      {c.connected ? 'Connected' : 'Off'}
                    </span>
                  </div>
                  <p className="text-[12.5px] leading-5 text-mut">{c.detail}</p>
                </div>
                {c.action && (
                  <button type="button" onClick={c.action}
                    className="kl-btn-press surface-pill mt-4 w-full rounded-lg py-1.5 text-[12px] text-t2">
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
