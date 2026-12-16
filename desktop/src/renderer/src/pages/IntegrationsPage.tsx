import { attempt, requestSequence } from '../../../shared/deskRequests'
/**
 * Integrations & Skills Hub:
 * - Preserves all classic cards (AI Engine, Voice Listener, Google/iCal Calendar, Email/Gmail, Spotify, GitHub)
 * - Adds Discord, Telegram, and Gmail interactive tools with real connection tests,
 *   toggle enable/disable, disconnect, Discord guild/channel message dispatch, Telegram test send,
 *   and Gmail Inbox reader + confirmed send
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays, CheckCircle2, Cpu, ExternalLink, GitBranch, Mail,
  MessageCircle, Mic, Music2, Plug, Send, Sparkles, Trash2, X,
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

interface HubItem {
  id: string
  name: string
  configured?: boolean
  connected?: boolean
  enabled?: boolean
  status?: string
  accountLabel?: string
  lastError?: string
}

interface GmailMessage {
  from: string
  subject: string
  date: string
  important?: boolean
  isBulk?: boolean
}

type ConfigTarget =
  | 'calendar'
  | 'email'
  | 'spotify'
  | 'github'
  | 'discord'
  | 'telegram'
  | null

export function IntegrationsPage({ labsEnabled }: { labsEnabled: boolean }) {
  const status = useStore((s) => s.status)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [skills, setSkills] = useState<SkillItem[]>([])
  const [hubStatus, setHubStatus] = useState<Record<string, HubItem>>({})
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState<ConfigTarget>(null)
  const [secretStatus, setSecretStatus] = useState<Record<string, boolean>>({})
  const [icalFeed, setIcalFeed] = useState('')

  // Discord, Telegram, Gmail interactive test states
  const [discordGuilds, setDiscordGuilds] = useState<Array<{ id: string; name: string }>>([])
  const [discordGuildId, setDiscordGuildId] = useState('')
  const [discordChannels, setDiscordChannels] = useState<Array<{ id: string; name: string }>>([])
  const [discordChannelId, setDiscordChannelId] = useState('')
  const [discordMsg, setDiscordMsg] = useState('')
  const [tgMsg, setTgMsg] = useState('')
  const [gmailInbox, setGmailInbox] = useState<GmailMessage[]>([])
  const [inboxLoaded, setInboxLoaded] = useState(false)
  const [inboxLoading, setInboxLoading] = useState(false)
  const [inboxMode, setInboxMode] = useState('')
  const [inboxSummary, setInboxSummary] = useState('')
  const [testingEmail, setTestingEmail] = useState(false)
  const [mailTo, setMailTo] = useState('')
  const [mailSubj, setMailSubj] = useState('')
  const [mailBody, setMailBody] = useState('')

  const [form, setForm] = useState({
    EMAIL_ADDRESS: '',
    EMAIL_APP_PASSWORD: '',
    IMAP_SERVER: 'imap.gmail.com',
    IMAP_PORT: '993',
    SMTP_SERVER: '',
    SMTP_PORT: '587',
    EMAIL_VIP_SENDERS: '',
    SPOTIFY_CLIENT_ID: '',
    SPOTIFY_CLIENT_SECRET: '',
    GITHUB_TOKEN: '',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GOOGLE_PROJECT_ID: '',
    DISCORD_BOT_TOKEN: '',
    DISCORD_WEBHOOK_URL: '',
    DISCORD_DEFAULT_CHANNEL_ID: '',
    TELEGRAM_BOT_TOKEN: '',
    TELEGRAM_DEFAULT_CHAT_ID: '',
  })

  const flash = (m: string) => {
    setErr('')
    setMsg(m)
    setTimeout(() => setMsg((cur) => (cur === m ? '' : cur)), 3200)
  }

  const loads = useRef(requestSequence())
  const [missingStatus, setMissingStatus] = useState(false)
  const loadedForm = useRef(false)
  const loadSkills = useCallback(async () => {
    const current = loads.current.begin()
    if (!ready) return
    const [skRes, stRes, calRes, hubRes] = await Promise.all([
      attempt(kalki().get<{ skills?: SkillItem[] }>('/api/skills/list')),
      attempt(kalki().get<{ settings?: Record<string, unknown>; secretStatus?: Record<string, boolean> }>('/api/settings/get')),
      attempt(kalki().get<{ icalUrl?: string }>('/api/calendar/status')),
      attempt(kalki().get<{ integrations?: HubItem[] }>('/api/integrations/status')),
    ])
    if (!current()) return
    setMissingStatus(!skRes.ok || !stRes.ok || !hubRes.ok || !calRes.ok)
    if (!hubRes.ok) setHubStatus({})
    if (!stRes.ok) setSecretStatus({})
    if (skRes.ok && Array.isArray(skRes.data?.skills)) setSkills(skRes.data.skills)
    if (!loadedForm.current && calRes.ok && calRes.data?.icalUrl) setIcalFeed(calRes.data.icalUrl)
    if (hubRes.ok && Array.isArray(hubRes.data?.integrations)) {
      const mapped: Record<string, HubItem> = {}
      for (const item of hubRes.data.integrations) mapped[item.id] = item
      setHubStatus(mapped)
    }
    if (stRes.ok && stRes.data) {
      setSecretStatus(stRes.data.secretStatus ?? {})
      if (loadedForm.current) return
      loadedForm.current = true
      const v = stRes.data.settings ?? {}
      const vipRaw = v.EMAIL_VIP_SENDERS
      const vipStr = Array.isArray(vipRaw) ? vipRaw.map(String).join(', ') : String(vipRaw ?? '')
      setForm((f) => ({
        ...f,
        EMAIL_ADDRESS: String(v.EMAIL_ADDRESS ?? ''),
        IMAP_SERVER: String(v.IMAP_SERVER ?? 'imap.gmail.com'),
        IMAP_PORT: String(v.IMAP_PORT ?? 993),
        SMTP_SERVER: String(v.SMTP_SERVER ?? ''),
        SMTP_PORT: String(v.SMTP_PORT ?? 587),
        EMAIL_VIP_SENDERS: vipStr,
        SPOTIFY_CLIENT_ID: String(v.SPOTIFY_CLIENT_ID ?? ''),
        GOOGLE_CLIENT_ID: String(v.GOOGLE_CLIENT_ID ?? ''),
        GOOGLE_PROJECT_ID: String(v.GOOGLE_PROJECT_ID ?? ''),
        DISCORD_DEFAULT_CHANNEL_ID: String(v.DISCORD_DEFAULT_CHANNEL_ID ?? ''),
        TELEGRAM_DEFAULT_CHAT_ID: String(v.TELEGRAM_DEFAULT_CHAT_ID ?? ''),
      }))
      if (v.ICAL_FEED_URL) setIcalFeed(String(v.ICAL_FEED_URL))
    }
  }, [ready])

  useEffect(() => {
    void loadSkills()
    window.addEventListener('focus',loadSkills)
    return () => { loads.current.cancel(); window.removeEventListener('focus',loadSkills) }
  }, [loadSkills])

  const toggleSkill = async (skill: SkillItem) => {
    play('tick')
    const result = await attempt(kalki().post('/api/skills/toggle', { name: skill.id ?? skill.name, enabled: !skill.enabled }))
    if (!result.ok || result.data?.ok === false) { setErr('Could not update ' + skill.name); return }
    setErr('')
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
    // Saving one provider should never wipe unsaved credentials in another form.
    setForm(f => {
      const next = {...f}
      for (const k of ['EMAIL_APP_PASSWORD','SPOTIFY_CLIENT_SECRET','GITHUB_TOKEN','GOOGLE_CLIENT_SECRET',
        'DISCORD_BOT_TOKEN','DISCORD_WEBHOOK_URL','TELEGRAM_BOT_TOKEN'] as const) {
        if (Object.hasOwn(patch,k) && f[k] === form[k]) next[k] = ''
      }
      return next
    })
    if (testRoute) {
      const t = await kalki().get<{ ok?: boolean; message?: string }>(testRoute)
      if (!t.ok || t.data?.ok === false) setErr(label + ' saved. ' + (t.data?.message || 'Connection test failed.'))
      else flash(t.data?.message || `${label} saved`)
    } else {
      flash(`${label} saved`)
    }
    void loadSkills()
  }

  const testHubIntegration = async (id: string) => {
    play('tick')
    setErr('')
    const r = await kalki().post<{ ok?: boolean; connected?: boolean; detail?: string; summary?: string; count?: number; error?: string }>('/api/integrations/test', { id })
    if (r.ok && r.data?.ok && r.data.connected !== false) {
      flash(r.data.detail || r.data.summary || (typeof r.data.count === 'number' ? `${id} connected (${r.data.count} messages)` : `${id} connected cleanly`))
    } else {
      setErr(r.data?.error || r.data?.detail || `${id} connection check failed`)
    }
    void loadSkills()
  }

  const disconnectHub = async (id: string) => {
    play('tick')
    await kalki().post('/api/integrations/disconnect', { id })
    if (id === 'gmail' || id === 'email') {
      setGmailInbox([])
      setInboxLoaded(false)
      setInboxMode('')
      setInboxSummary('')
    }
    flash(`Disconnected ${id}`)
    setEditing(null)
    void loadSkills()
  }

  const toggleHubEnabled = async (id: string, enabled: boolean) => {
    play('tick')
    await kalki().post('/api/integrations/toggle', { id, enabled })
    void loadSkills()
  }

  const clearSecret = async (key: string, label: string) => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; secretStatus?: Record<string, boolean> }>('/api/settings/save', { clearKeys: [key] })
    if (r.ok && r.data?.secretStatus) setSecretStatus(r.data.secretStatus)
    flash(`${label} removed`)
    void loadSkills()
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
      if (r.data.authUrl) void kalki().openExternal?.(r.data.authUrl)
      flash(r.data.message || 'Opened Google sign-in in your browser.')
    } else {
      setErr(r.data?.error || 'Enter your Google OAuth Client ID & Secret below, OR use the instant 1-click .ics Calendar Link above.')
    }
  }

  const loadDiscordGuilds = async () => {
    const r = await kalki().get<{ ok?: boolean; guilds?: Array<{ id: string; name: string }>; error?: string }>('/api/discord/guilds')
    if (r.ok && r.data?.ok && r.data.guilds) {
      setDiscordGuilds(r.data.guilds)
      if (r.data.guilds[0] && !discordGuildId) {
        setDiscordGuildId(r.data.guilds[0].id)
        void loadDiscordChannels(r.data.guilds[0].id)
      }
    } else if (r.data?.error) setErr(r.data.error)
  }

  const loadDiscordChannels = async (gid: string) => {
    if (!gid) return
    const r = await kalki().get<{ ok?: boolean; channels?: Array<{ id: string; name: string }> }>(`/api/discord/channels?guildId=${encodeURIComponent(gid)}`)
    if (r.ok && r.data?.channels) {
      setDiscordChannels(r.data.channels)
      if (r.data.channels[0]) setDiscordChannelId(r.data.channels[0].id)
    }
  }

  const sendDiscord = async () => {
    if (!discordMsg.trim()) return
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/discord/send', {
      channelId: discordChannelId || form.DISCORD_DEFAULT_CHANNEL_ID,
      content: discordMsg.trim(),
    })
    if (r.ok && r.data?.ok) {
      setDiscordMsg('')
      flash('Sent message to Discord')
    } else setErr(r.data?.error || 'Could not send Discord message')
  }

  const sendTelegram = async () => {
    if (!tgMsg.trim()) return
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/telegram/send', {
      chatId: form.TELEGRAM_DEFAULT_CHAT_ID,
      message: tgMsg.trim(),
    })
    if (r.ok && r.data?.ok) {
      setTgMsg('')
      flash('Sent Telegram message')
    } else setErr(r.data?.error || 'Could not send Telegram message')
  }

  const fetchGmailInbox = async () => {
    setErr('')
    setInboxLoading(true)
    const r = await kalki().get<{
      ok?: boolean
      connected?: boolean
      mode?: string
      summary?: string
      messages?: GmailMessage[]
      error?: string
    }>('/api/gmail/inbox')
    setInboxLoading(false)
    if (r.ok && r.data?.ok) {
      setGmailInbox(Array.isArray(r.data.messages) ? r.data.messages : [])
      setInboxMode(String(r.data.mode || ''))
      setInboxSummary(String(r.data.summary || ''))
      setInboxLoaded(true)
    } else {
      setErr(r.data?.error || 'Could not load inbox preview.')
    }
  }

  const testEmailConnection = async () => {
    play('tick')
    setErr('')
    setTestingEmail(true)
    const r = await kalki().post<{
      ok?: boolean
      imap?: boolean
      smtp?: boolean | null
      unread?: number
      message?: string
      error?: string
    }>('/api/email/test', { includeSmtp: true })
    setTestingEmail(false)
    if (r.ok && r.data?.ok) {
      const parts = [
        r.data.imap ? 'IMAP OK' : null,
        r.data.smtp === true ? 'SMTP OK' : null,
        typeof r.data.unread === 'number' ? `${r.data.unread} unread` : null,
      ].filter(Boolean)
      flash(r.data.message || (parts.length ? `Connected — ${parts.join(' · ')}` : 'IMAP & SMTP connection succeeded'))
      void loadSkills()
    } else {
      setErr(r.data?.error || 'Could not sign into IMAP/SMTP server.')
    }
  }

  const sendGmail = async () => {
    if (!mailTo.trim() || !mailSubj.trim() || !mailBody.trim()) return
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/gmail/send', {
      to: mailTo.trim(),
      subject: mailSubj.trim(),
      body: mailBody.trim(),
      confirmed: true,
    })
    if (r.ok && r.data?.ok) {
      setMailTo(''); setMailSubj(''); setMailBody('')
      flash('Email sent')
    } else setErr(r.data?.error || 'Could not send email')
  }

  const aiReady = Boolean(status?.aiConfigured || status?.groqConfigured || (status?.cloudConfigured && status?.cloudHealth?.ready !== false) || status?.ollamaOnline)
  const calReady = Boolean(status?.gcalConfigured || icalFeed.trim())
  const emailHub = hubStatus.gmail ?? hubStatus.email
  const imapReady = Boolean(status?.mailConfigured || (form.EMAIL_ADDRESS.trim() && secretStatus.EMAIL_APP_PASSWORD))
  const emailConnected = Boolean(emailHub ? (emailHub.connected || emailHub.configured || imapReady) : imapReady)
  const emailEnabled = emailHub ? emailHub.enabled !== false : true
  const emailDetail = emailHub?.lastError
    ? emailHub.lastError
    : emailConnected
      ? imapReady
        ? `${status?.unreadImportant ?? 0} important unread · ${form.EMAIL_ADDRESS || emailHub?.accountLabel || 'IMAP & SMTP ready'}`
        : `Connected via Google OAuth${emailHub?.accountLabel ? ` (${emailHub.accountLabel})` : ''} · Inbox preview ready.`
      : 'Configure IMAP/SMTP credentials or connect Google OAuth to read & send emails.'

  const cards = [
    {
      id: 'ai',
      hubId: undefined as string | undefined,
      name: 'AI Engine',
      icon: Sparkles,
      connected: aiReady,
      enabled: true,
      detail: aiReady ? `Active model: ${status?.model || 'auto'}` : 'Configure keys or local Ollama in Settings → AI & Keys.',
      action: undefined as (() => void) | undefined,
      actionLabel: '',
    },
    {
      id: 'voice',
      hubId: undefined as string | undefined,
      name: 'Voice Listener',
      icon: Mic,
      connected: Boolean(status?.listenerOnline),
      enabled: true,
      detail: `Listening mode: ${status?.listenMode === 'always' ? 'Wake word (Always)' : 'Push-to-talk'} · Instant local voice active.`,
      action: undefined,
      actionLabel: '',
    },
    {
      id: 'discord',
      hubId: 'discord',
      name: 'Discord',
      icon: MessageCircle,
      connected: Boolean(hubStatus.discord?.configured || secretStatus.DISCORD_BOT_TOKEN || secretStatus.DISCORD_WEBHOOK_URL),
      enabled: hubStatus.discord?.enabled !== false,
      detail: hubStatus.discord?.accountLabel || hubStatus.discord?.lastError || 'Connect Bot Token or Webhook URL for servers & channel messages.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'discord' ? null : 'discord')) },
      actionLabel: hubStatus.discord?.configured ? 'Manage' : 'Connect Discord',
    },
    {
      id: 'telegram',
      hubId: 'telegram',
      name: 'Telegram',
      icon: Send,
      connected: Boolean(hubStatus.telegram?.configured || secretStatus.TELEGRAM_BOT_TOKEN),
      enabled: hubStatus.telegram?.enabled !== false,
      detail: hubStatus.telegram?.accountLabel || hubStatus.telegram?.lastError || 'Link Telegram Bot Token & Chat ID for remote alerts & messages.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'telegram' ? null : 'telegram')) },
      actionLabel: hubStatus.telegram?.configured ? 'Manage' : 'Connect Telegram',
    },
    {
      id: 'calendar',
      hubId: 'calendar',
      name: 'Google Calendar',
      icon: CalendarDays,
      connected: calReady,
      enabled: true,
      detail: calReady
        ? (icalFeed.trim() ? 'Synced via .ics calendar link for today & Notch.' : 'Connected via Google OAuth.')
        : 'Paste a free .ics feed (zero keys) or connect Google OAuth.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'calendar' ? null : 'calendar')) },
      actionLabel: calReady ? 'Manage' : 'Connect Calendar',
    },
    {
      id: 'email',
      hubId: 'gmail',
      name: 'Gmail & Email (IMAP)',
      icon: Mail,
      connected: emailConnected,
      enabled: emailEnabled,
      detail: emailDetail,
      action: () => { play('tick'); setEditing((cur) => (cur === 'email' ? null : 'email')) },
      actionLabel: emailConnected ? 'Inbox & Setup' : 'Setup Email',
    },
    {
      id: 'spotify',
      hubId: 'spotify',
      name: 'Spotify & Audio',
      icon: Music2,
      connected: Boolean(status?.spotifyConfigured || secretStatus.SPOTIFY_CLIENT_SECRET),
      enabled: true,
      detail: status?.spotifyConfigured
        ? 'Spotify Web API playback linked.'
        : 'Built-in music & Apple Music already work; link Spotify API optionally.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'spotify' ? null : 'spotify')) },
      actionLabel: status?.spotifyConfigured ? 'Configure' : 'Link Spotify',
    },
    {
      id: 'github',
      hubId: 'github',
      name: 'GitHub',
      icon: GitBranch,
      connected: Boolean(status?.githubConfigured || secretStatus.GITHUB_TOKEN),
      enabled: true,
      detail: status?.githubConfigured ? 'Token stored; ask about repos, PRs & issues.' : 'Optional Personal Access Token for repo lookups.',
      action: () => { play('tick'); setEditing((cur) => (cur === 'github' ? null : 'github')) },
      actionLabel: (status?.githubConfigured || secretStatus.GITHUB_TOKEN) ? 'Manage Token' : 'Add Token',
    },
  ]

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[980px]">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Integrations & Skills</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">
              {labsEnabled ? 'Manage Google Calendar, Spotify, Gmail, Discord, Telegram and GitHub.' : 'Connect Google Calendar and Spotify.'}
            </p>
          </div>
          {missingStatus && <button type="button" className="text-xs text-warn" onClick={() => void loadSkills()}>Some connections are unverified · Retry</button>}
          {msg && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{msg}</span>}
        </header>

        {err && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-dng">
            <span>{err}</span>
            <button type="button" onClick={() => setErr('')} className="text-[11px] underline">Dismiss</button>
          </div>
        )}

        {editing && (
          <div className="glass-card kl-popover-in mb-6 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-fil">
                <Plug size={12} /> Configure {editing === 'email' ? 'Gmail & Email (IMAP / OAuth)' : editing}
              </span>
              <div className="flex items-center gap-2">
                {(['discord', 'telegram', 'email'].includes(editing)) && (
                  <>
                    <button type="button" onClick={() => void testHubIntegration(editing === 'email' ? 'gmail' : editing)}
                      className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-text hover:bg-overlay">Test Connection</button>
                    <button type="button" onClick={() => void disconnectHub(editing === 'email' ? 'gmail' : editing)}
                      className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-dng hover:bg-dng/15">Disconnect</button>
                  </>
                )}
                <button type="button" onClick={() => setEditing(null)} className="grid size-7 place-items-center rounded-lg text-mut hover:bg-float hover:text-text">
                  <X size={14} />
                </button>
              </div>
            </div>

            {editing === 'discord' && (
              <div className="space-y-4">
                <form className="grid gap-3 md:grid-cols-3" onSubmit={(e) => {
                  e.preventDefault()
                  const patch: Record<string, string> = { DISCORD_DEFAULT_CHANNEL_ID: form.DISCORD_DEFAULT_CHANNEL_ID.trim() }
                  if (form.DISCORD_BOT_TOKEN.trim()) patch.DISCORD_BOT_TOKEN = form.DISCORD_BOT_TOKEN.trim()
                  if (form.DISCORD_WEBHOOK_URL.trim()) patch.DISCORD_WEBHOOK_URL = form.DISCORD_WEBHOOK_URL.trim()
                  void saveIntegration(patch, 'Discord integration')
                }}>
                  <input type="password" value={form.DISCORD_BOT_TOKEN} onChange={(e) => setForm((f) => ({ ...f, DISCORD_BOT_TOKEN: e.target.value }))}
                    placeholder={secretStatus.DISCORD_BOT_TOKEN ? 'Bot token set — replace…' : 'Discord Bot Token'}
                    className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none" />
                  <input type="password" value={form.DISCORD_WEBHOOK_URL} onChange={(e) => setForm((f) => ({ ...f, DISCORD_WEBHOOK_URL: e.target.value }))}
                    placeholder={secretStatus.DISCORD_WEBHOOK_URL ? 'Webhook saved — replace…' : 'Discord Webhook URL (optional)'}
                    className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none" />
                  <input value={form.DISCORD_DEFAULT_CHANNEL_ID} onChange={(e) => setForm((f) => ({ ...f, DISCORD_DEFAULT_CHANNEL_ID: e.target.value }))}
                    placeholder="Default Channel ID" className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none" />
                  <div className="flex items-center gap-2 md:col-span-3">
                    <button type="submit" className="rounded-xl bg-fil px-4 py-1.5 text-[12px] font-semibold text-on-fil">Save Discord</button>
                    <button type="button" onClick={() => void loadDiscordGuilds()} className="surface-pill rounded-xl px-3 py-1.5 text-[12px] text-t2 hover:text-text">
                      Load Servers & Channels
                    </button>
                  </div>
                </form>
                <div className="flex flex-wrap items-center gap-2 border-t border-subtle pt-3">
                  {discordGuilds.length > 0 && (
                    <select value={discordGuildId} onChange={(e) => { setDiscordGuildId(e.target.value); void loadDiscordChannels(e.target.value) }}
                      className="rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[12px] text-text">
                      {discordGuilds.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                  )}
                  {discordChannels.length > 0 && (
                    <select value={discordChannelId} onChange={(e) => setDiscordChannelId(e.target.value)}
                      className="rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[12px] text-text">
                      {discordChannels.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
                    </select>
                  )}
                  <input value={discordMsg} onChange={(e) => setDiscordMsg(e.target.value)} placeholder="Send test Discord message…"
                    className="min-w-[200px] flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none" />
                  <button type="button" onClick={() => void sendDiscord()} className="rounded-xl bg-fil px-3 py-1.5 text-[12px] font-semibold text-on-fil">Send</button>
                </div>
              </div>
            )}

            {editing === 'telegram' && (
              <div className="space-y-3">
                <form className="grid gap-3 md:grid-cols-3" onSubmit={(e) => {
                  e.preventDefault()
                  const patch: Record<string, string> = { TELEGRAM_DEFAULT_CHAT_ID: form.TELEGRAM_DEFAULT_CHAT_ID.trim() }
                  if (form.TELEGRAM_BOT_TOKEN.trim()) patch.TELEGRAM_BOT_TOKEN = form.TELEGRAM_BOT_TOKEN.trim()
                  void saveIntegration(patch, 'Telegram bot')
                }}>
                  <input type="password" value={form.TELEGRAM_BOT_TOKEN} onChange={(e) => setForm((f) => ({ ...f, TELEGRAM_BOT_TOKEN: e.target.value }))}
                    placeholder={secretStatus.TELEGRAM_BOT_TOKEN ? 'Bot token saved — replace…' : 'Telegram Bot Token'}
                    className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none" />
                  <input value={form.TELEGRAM_DEFAULT_CHAT_ID} onChange={(e) => setForm((f) => ({ ...f, TELEGRAM_DEFAULT_CHAT_ID: e.target.value }))}
                    placeholder="Default Chat ID" className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none" />
                  <button type="submit" className="rounded-xl bg-fil px-4 py-2 text-[12.5px] font-semibold text-on-fil">Save Telegram</button>
                </form>
                <div className="flex gap-2">
                  <input value={tgMsg} onChange={(e) => setTgMsg(e.target.value)} placeholder="Send test message to Telegram chat…"
                    className="flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none" />
                  <button type="button" onClick={() => void sendTelegram()} className="rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-semibold text-on-fil">Send Test</button>
                </div>
              </div>
            )}

            {editing === 'calendar' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-subtle bg-inset/60 p-4">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-medium text-text">Option A — Instant Sync via Calendar Link (Recommended · Zero API Keys)</span>
                    <button type="button" onClick={() => void kalki().openExternal?.('https://calendar.google.com/calendar/u/0/r/settings')}
                      className="inline-flex items-center gap-1 text-[11.5px] text-fil hover:underline">
                      Open Google Calendar Settings <ExternalLink size={11} />
                    </button>
                  </div>
                  <p className="m-0 mb-3 text-[12px] text-mut">
                    Copy &ldquo;Secret address in iCal format&rdquo; (.ics) from Google/Outlook/Apple Calendar and paste below.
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

                <div className="rounded-xl border border-subtle bg-inset/60 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[13.5px] font-medium text-text">Option B — Full Google OAuth (Read + Create Events)</div>
                      <p className="m-0 text-[12px] text-mut">Save Desktop App credentials below, then click Connect.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => void kalki().openExternal?.('https://console.cloud.google.com/apis/credentials')}
                        className="surface-pill inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11.5px] text-t2 hover:text-text">
                        Google Console <ExternalLink size={11} />
                      </button>
                      <button type="button" onClick={() => void connectGoogleOAuth()}
                        className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil">Connect in Browser</button>
                    </div>
                  </div>
                  <form className="grid gap-2.5 md:grid-cols-3" onSubmit={(e) => {
                    e.preventDefault()
                    const patch: Record<string, string> = { GOOGLE_CLIENT_ID: form.GOOGLE_CLIENT_ID.trim(), GOOGLE_PROJECT_ID: form.GOOGLE_PROJECT_ID.trim() }
                    if (form.GOOGLE_CLIENT_SECRET.trim()) patch.GOOGLE_CLIENT_SECRET = form.GOOGLE_CLIENT_SECRET.trim()
                    void saveIntegration(patch, 'Google OAuth', '/api/settings/test_google')
                  }}>
                    <input value={form.GOOGLE_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_ID: e.target.value }))}
                      placeholder="Google Client ID" className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                    <input type="password" value={form.GOOGLE_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_CLIENT_SECRET: e.target.value }))}
                      placeholder={secretStatus.GOOGLE_CLIENT_SECRET ? 'Secret set (replace…)' : 'Google Client Secret'}
                      className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                    <input value={form.GOOGLE_PROJECT_ID} onChange={(e) => setForm((f) => ({ ...f, GOOGLE_PROJECT_ID: e.target.value }))}
                      placeholder="Google Project ID" className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                    <div className="flex justify-end md:col-span-3">
                      <button type="submit" className="surface-pill rounded-xl px-3.5 py-1.5 text-[12px] text-t2">Save Credentials & Verify</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {editing === 'email' && (
              <div className="space-y-4">
                {emailConnected && !imapReady && (
                  <div className="rounded-xl border border-subtle bg-inset/60 px-3.5 py-2 text-[12px] text-t2">
                    Connected via Google OAuth (read-only inbox preview). Add IMAP/SMTP credentials below if you also want KALKI to send emails.
                  </div>
                )}

                <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => {
                  e.preventDefault()
                  const imapPort = Number(form.IMAP_PORT || 993)
                  const smtpPort = Number(form.SMTP_PORT || 587)
                  if (!Number.isInteger(imapPort) || imapPort < 1 || imapPort > 65535) {
                    setErr('IMAP port must be a valid port between 1 and 65535.')
                    return
                  }
                  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
                    setErr('SMTP port must be a valid port between 1 and 65535.')
                    return
                  }
                  const vipList = form.EMAIL_VIP_SENDERS
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                  const patch: Record<string, unknown> = {
                    EMAIL_ADDRESS: form.EMAIL_ADDRESS.trim(),
                    IMAP_SERVER: form.IMAP_SERVER.trim() || 'imap.gmail.com',
                    IMAP_PORT: imapPort,
                    SMTP_SERVER: form.SMTP_SERVER.trim(),
                    SMTP_PORT: smtpPort,
                    EMAIL_VIP_SENDERS: vipList,
                  }
                  if (form.EMAIL_APP_PASSWORD.trim()) patch.EMAIL_APP_PASSWORD = form.EMAIL_APP_PASSWORD.trim()
                  void saveIntegration(patch, 'Email settings')
                }}>
                  <label className="space-y-1 text-[11px] text-mut">
                    <span className="font-mono uppercase tracking-wider">Email Address</span>
                    <input type="email" value={form.EMAIL_ADDRESS} onChange={(e) => setForm((f) => ({ ...f, EMAIL_ADDRESS: e.target.value }))}
                      placeholder="you@gmail.com" className="w-full rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-text outline-none" />
                  </label>
                  <label className="space-y-1 text-[11px] text-mut">
                    <span className="font-mono uppercase tracking-wider">App Password</span>
                    <div className="flex gap-2">
                      <input type="password" value={form.EMAIL_APP_PASSWORD} onChange={(e) => setForm((f) => ({ ...f, EMAIL_APP_PASSWORD: e.target.value }))}
                        placeholder={secretStatus.EMAIL_APP_PASSWORD ? 'App password set — replace…' : '16-char Gmail / IMAP App Password'}
                        className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none" />
                      {secretStatus.EMAIL_APP_PASSWORD && (
                        <button type="button" title="Clear app password" onClick={() => void clearSecret('EMAIL_APP_PASSWORD', 'Email password')}
                          className="rounded-xl bg-overlay px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                      )}
                    </div>
                  </label>

                  <label className="space-y-1 text-[11px] text-mut">
                    <span className="font-mono uppercase tracking-wider">IMAP Server &amp; Port</span>
                    <div className="flex gap-2">
                      <input value={form.IMAP_SERVER} onChange={(e) => setForm((f) => ({ ...f, IMAP_SERVER: e.target.value }))}
                        placeholder="imap.gmail.com" className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                      <input type="number" min={1} max={65535} value={form.IMAP_PORT} onChange={(e) => setForm((f) => ({ ...f, IMAP_PORT: e.target.value }))}
                        placeholder="993" className="w-24 rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                    </div>
                  </label>

                  <label className="space-y-1 text-[11px] text-mut">
                    <span className="font-mono uppercase tracking-wider">SMTP Server &amp; Port</span>
                    <div className="flex gap-2">
                      <input value={form.SMTP_SERVER} onChange={(e) => setForm((f) => ({ ...f, SMTP_SERVER: e.target.value }))}
                        placeholder="smtp.gmail.com (optional auto)" className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                      <input type="number" min={1} max={65535} value={form.SMTP_PORT} onChange={(e) => setForm((f) => ({ ...f, SMTP_PORT: e.target.value }))}
                        placeholder="587" className="w-24 rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                    </div>
                  </label>

                  <label className="space-y-1 text-[11px] text-mut md:col-span-2">
                    <span className="font-mono uppercase tracking-wider">VIP Senders (comma-separated emails or @domains)</span>
                    <input value={form.EMAIL_VIP_SENDERS} onChange={(e) => setForm((f) => ({ ...f, EMAIL_VIP_SENDERS: e.target.value }))}
                      placeholder="boss@company.com, @importantclient.com"
                      className="w-full rounded-xl border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none" />
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
                    <button type="button" disabled={inboxLoading} onClick={() => void fetchGmailInbox()}
                      className="surface-pill rounded-xl px-3 py-1.5 text-[12px] text-t2 hover:text-text disabled:opacity-50">
                      {inboxLoading ? 'Loading Inbox…' : 'Load Inbox Preview'}
                    </button>
                    <div className="flex gap-2">
                      <button type="button" disabled={testingEmail} onClick={() => void testEmailConnection()}
                        className="surface-pill rounded-xl px-3.5 py-1.5 text-[12px] text-t2 hover:text-text disabled:opacity-50">
                        {testingEmail ? 'Testing…' : 'Test IMAP & SMTP'}
                      </button>
                      <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save Email</button>
                    </div>
                  </div>
                </form>

                {(inboxLoaded || gmailInbox.length > 0) && (
                  <div className="space-y-2 border-t border-subtle pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">
                        Recent Inbox ({gmailInbox.length})
                      </span>
                      {inboxMode && (
                        <span className="rounded-full bg-white/8 px-2 py-0.5 font-mono text-[10px] uppercase text-t2">
                          {inboxMode === 'oauth_readonly' ? 'Google OAuth (Read-only)' : 'IMAP & SMTP'}
                        </span>
                      )}
                    </div>
                    {inboxSummary && <p className="m-0 text-[12px] text-mut">{inboxSummary}</p>}
                    {gmailInbox.length === 0 ? (
                      <div className="rounded-lg bg-inset px-3 py-3 text-[12px] text-mut">No messages found in Inbox.</div>
                    ) : (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto scroll-quiet">
                        {gmailInbox.map((m, idx) => (
                          <div key={idx} className="rounded-lg bg-inset px-3 py-2 text-[12px]">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-text">{m.subject || '(No subject)'}</span>
                              {m.important && (
                                <span className="rounded-full bg-warn/15 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-warn">Important</span>
                              )}
                            </div>
                            <div className="text-mut">{m.from} · {m.date}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid gap-2 border-t border-subtle pt-3 md:grid-cols-3">
                  <input value={mailTo} onChange={(e) => setMailTo(e.target.value)} placeholder="Send to email…"
                    className="rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none" />
                  <input value={mailSubj} onChange={(e) => setMailSubj(e.target.value)} placeholder="Subject…"
                    className="rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none" />
                  <div className="flex gap-1.5">
                    <input value={mailBody} onChange={(e) => setMailBody(e.target.value)} placeholder="Message…"
                      className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none" />
                    <button type="button" onClick={() => void sendGmail()} className="rounded-xl bg-fil px-3 py-1.5 text-[12px] font-semibold text-on-fil">Send</button>
                  </div>
                </div>
              </div>
            )}

            {editing === 'spotify' && (
              <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => {
                e.preventDefault()
                const patch: Record<string, string> = { SPOTIFY_CLIENT_ID: form.SPOTIFY_CLIENT_ID.trim() }
                if (form.SPOTIFY_CLIENT_SECRET.trim()) patch.SPOTIFY_CLIENT_SECRET = form.SPOTIFY_CLIENT_SECRET.trim()
                void saveIntegration(patch, 'Spotify credentials', '/api/settings/test_spotify')
              }}>
                <input value={form.SPOTIFY_CLIENT_ID} onChange={(e) => setForm((f) => ({ ...f, SPOTIFY_CLIENT_ID: e.target.value }))}
                  placeholder="Spotify Client ID" className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none" />
                <div className="flex gap-2">
                  <input type="password" value={form.SPOTIFY_CLIENT_SECRET} onChange={(e) => setForm((f) => ({ ...f, SPOTIFY_CLIENT_SECRET: e.target.value }))}
                    placeholder={secretStatus.SPOTIFY_CLIENT_SECRET ? 'Secret set — replace…' : 'Spotify Client Secret'}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none" />
                  {secretStatus.SPOTIFY_CLIENT_SECRET && (
                    <button type="button" title="Clear Spotify secret" onClick={() => void clearSecret('SPOTIFY_CLIENT_SECRET', 'Spotify secret')}
                      className="rounded-xl bg-overlay px-2.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                  )}
                </div>
                <div className="flex justify-end md:col-span-2">
                  <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">Save Spotify</button>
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
                  <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2.5 py-1 font-mono text-[10.5px] text-ok">
                    <CheckCircle2 size={11} /> Token set
                  </span>
                )}
                <input type="password" value={form.GITHUB_TOKEN} onChange={(e) => setForm((f) => ({ ...f, GITHUB_TOKEN: e.target.value }))}
                  placeholder={secretStatus.GITHUB_TOKEN ? 'Enter new token to replace…' : 'Paste GitHub PAT (ghp_...)'}
                  className="min-w-[260px] flex-1 rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12.5px] text-text outline-none" />
                {secretStatus.GITHUB_TOKEN && (
                  <button type="button" title="Remove GitHub token" onClick={() => void clearSecret('GITHUB_TOKEN', 'GitHub token')}
                    className="rounded-xl bg-overlay p-2 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={14} /></button>
                )}
                <button type="submit" disabled={!form.GITHUB_TOKEN.trim()}
                  className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[12.5px] font-medium text-on-fil disabled:opacity-35">Save Token</button>
              </form>
            )}
          </div>
        )}

        {/* Integrations Grid */}
        <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.filter((card) => labsEnabled || card.id === 'calendar' || card.id === 'spotify').map((c) => {
            const Icon = c.icon
            const isHubItem = ['discord', 'telegram', 'email'].includes(c.id)
            const targetHubId = c.hubId ?? c.id
            return (
              <div key={c.name} className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[14px] font-medium text-text">
                      <Icon size={15} className="shrink-0 text-fil" />
                      {c.name}
                    </span>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      c.connected ? (c.enabled ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn') : 'surface-pill text-mut'
                    }`}>
                      <span className={`size-1.5 rounded-full ${c.connected ? (c.enabled ? 'bg-ok' : 'bg-warn') : 'bg-lst'}`} />
                      {c.connected ? (c.enabled ? 'Connected' : 'Paused') : 'Off'}
                    </span>
                  </div>
                  <p className="m-0 text-[12.5px] leading-5 text-mut">{c.detail}</p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  {c.action && (
                    <button type="button" onClick={c.action}
                      className="kl-btn-press surface-pill flex-1 rounded-lg py-1.5 text-[12px] text-t2 hover:text-text">
                      {c.actionLabel}
                    </button>
                  )}
                  {isHubItem && c.connected && (
                    <button type="button" onClick={() => void toggleHubEnabled(targetHubId, !c.enabled)}
                      className="surface-pill rounded-lg px-2.5 py-1.5 text-[11px] text-mut hover:text-text">
                      {c.enabled ? 'Pause' : 'Resume'}
                    </button>
                  )}
                </div>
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
