/**
 * Integrations & Skills: shows real service connection state (/api/status), lets you connect
 * Google Calendar or open Email/Music, and toggle KALKI skills (/api/skills/list, toggle).
 */
import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Cpu, GitBranch, Mail, Mic, Music2, Sparkles } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface SkillItem {
  id?: string
  name: string
  description?: string
  enabled?: boolean
}

export function IntegrationsPage() {
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [msg, setMsg] = useState('')

  const loadSkills = useCallback(async () => {
    if (!ready) return
    const r = await kalki().get<{ skills?: SkillItem[] }>('/api/skills/list')
    if (r.ok && Array.isArray(r.data?.skills)) setSkills(r.data.skills)
  }, [ready])

  useEffect(() => { void loadSkills() }, [loadSkills])

  const toggleSkill = async (skill: SkillItem) => {
    play('tick')
    await kalki().post('/api/skills/toggle', { name: skill.id ?? skill.name, enabled: !skill.enabled })
    await loadSkills()
  }

  const aiReady = Boolean(status?.aiConfigured || status?.groqConfigured || status?.cloudConfigured || status?.ollamaOnline)

  const cards = [
    {
      name: 'AI Engine',
      icon: Sparkles,
      connected: aiReady,
      detail: aiReady ? `Active model: ${status?.model || 'auto'}` : 'Set up an AI provider key or KALKI Cloud.',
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
      detail: status?.gcalConfigured ? 'Synced for today briefings and notch timeline.' : 'Connect your Google account for live meetings and reminders.',
      action: () => {
        play('tick')
        void kalki().post('/api/calendar/connect', {})
        setMsg('Started Google sign-in in your browser.')
      },
      actionLabel: status?.gcalConfigured ? 'Reconnect' : 'Connect',
    },
    {
      name: 'Email',
      icon: Mail,
      connected: Boolean(status?.mailConfigured),
      detail: status?.mailConfigured ? `Unread important: ${status?.unreadImportant ?? 0}` : 'Configure IMAP credentials in classic mail settings.',
      action: () => { void kalki().openClassic('settings') },
      actionLabel: 'Configure',
    },
    {
      name: 'Spotify',
      icon: Music2,
      connected: Boolean(status?.spotifyConfigured),
      detail: status?.spotifyConfigured ? 'Spotify playback API ready.' : 'Connect Spotify or use KALKI Music directly without an account.',
      action: () => { void kalki().openClassic('settings') },
      actionLabel: 'Configure',
    },
    {
      name: 'GitHub',
      icon: GitBranch,
      connected: Boolean(status?.githubConfigured),
      detail: status?.githubConfigured ? 'Repositories and PR status available.' : 'Add a personal access token to track PRs & repos.',
      action: () => { void kalki().openClassic('settings') },
      actionLabel: 'Configure',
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
                      c.connected ? 'bg-ok/15 text-ok' : 'bg-white/6 text-mut'
                    }`}>
                      <span className={`size-1.5 rounded-full ${c.connected ? 'bg-ok' : 'bg-lst'}`} />
                      {c.connected ? 'Connected' : 'Off'}
                    </span>
                  </div>
                  <p className="text-[12.5px] leading-5 text-mut">{c.detail}</p>
                </div>
                {c.action && (
                  <button type="button" onClick={c.action}
                    className="kl-btn-press mt-4 w-full rounded-lg bg-white/7 py-1.5 text-[12px] text-t2 hover:bg-white/12">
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
            <div className="divide-y divide-white/6 rounded-2xl border border-white/8 bg-white/[0.02]">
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
