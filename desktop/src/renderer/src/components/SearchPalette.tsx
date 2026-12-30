/**
 * Unified Ctrl+K / Cmd+K search and quick-command palette.
 * Searches FTS5 chats + notes + RAM-only memories via /api/search/all alongside quick navigation
 * and daily-life quick actions (Focus/Pomodoro, Briefing, Meeting Recorder, Security, Inbox, Clipboard).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, BarChart3, Bell, Brain, CalendarDays, ClipboardCheck, Command, CreditCard,
  FileText, Flame, HelpCircle, Home, Mail, MessageSquare, Mic, Music2, Palette, Pause,
  Play, Plug, Search, Settings, Shield, Sparkles, SquarePen, Timer, Volume2, Workflow, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { LAB_PAGES, type Page } from './Shell'

const LAB_COMMANDS = new Set([
  ...LAB_PAGES.map(page => `cmd-${page}`),
  'act-security-scan', 'act-email-inbox',
])

interface ChatHit { id: string; title: string; snippet: string; updatedAt: string }
interface NoteHit { id: number | string; text: string; tags: string[]; date: string }
interface MemoryHit { id: string; text: string; topic: string; tags: string[] }

interface SearchResponse {
  ok?: boolean
  chats?: ChatHit[]
  notes?: NoteHit[]
  memories?: MemoryHit[]
}

interface PaletteItem {
  key: string
  kind: 'command' | 'action' | 'chat' | 'note' | 'memory'
  title: string
  subtitle?: string
  keywords?: string
  icon: typeof Home
  keepOpen?: boolean
  action: () => void
}

interface ActionResult {
  title: string
  status: 'loading' | 'ok' | 'warn' | 'error'
  detail: string
  navLabel?: string
  navTarget?: { page: Page; subTab?: string }
}

const MEETING_STORAGE_KEY = 'kalki_meeting_started_at'
const MEETING_EVENT = 'kalki:meeting-changed'

function isMeetingRecording(): boolean {
  try {
    const val = Number(sessionStorage.getItem(MEETING_STORAGE_KEY) || 0)
    return Number.isFinite(val) && val > 0
  } catch {
    return false
  }
}

function setMeetingRecordingState(active: boolean): void {
  try {
    if (active) sessionStorage.setItem(MEETING_STORAGE_KEY, String(Date.now()))
    else sessionStorage.removeItem(MEETING_STORAGE_KEY)
    window.dispatchEvent(new CustomEvent(MEETING_EVENT))
  } catch {
    /* ignore storage unavailable */
  }
}

export function SearchPalette({
  open,
  onClose,
  onNavigate,
  onNewConversation,
  onLoadThread,
  labsEnabled,
}: {
  open: boolean
  onClose: () => void
  onNavigate: (page: Page, subTab?: string) => void
  onNewConversation: () => void
  onLoadThread?: (threadId: string) => void
  labsEnabled: boolean
}) {
  const focus = useStore((s) => s.status?.focus)
  const startFocus = useStore((s) => s.startFocus)
  const pauseFocus = useStore((s) => s.pauseFocus)
  const resumeFocus = useStore((s) => s.resumeFocus)

  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [hits, setHits] = useState<SearchResponse>({})
  const [cursor, setCursor] = useState(0)
  const [meetingActive, setMeetingActive] = useState(() => isMeetingRecording())
  const [actionResult, setActionResult] = useState<ActionResult | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setQuery('')
      setHits({})
      setCursor(0)
      setActionResult(null)
      return
    }
    setMeetingActive(isMeetingRecording())
    const syncMeeting = () => setMeetingActive(isMeetingRecording())
    window.addEventListener(MEETING_EVENT, syncMeeting)
    const id = setTimeout(() => inputRef.current?.focus(), 20)
    return () => {
      window.removeEventListener(MEETING_EVENT, syncMeeting)
      clearTimeout(id)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (!q) {
      setHits({})
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const timer = setTimeout(async () => {
      const r = await kalki().get<SearchResponse>(`/api/search/all?q=${encodeURIComponent(q)}&limit=6`)
      if (!cancelled) {
        setHits(r.ok && r.data ? r.data : {})
        setLoading(false)
        setCursor(0)
      }
    }, 140)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query])

  const handleSpeakBriefing = useCallback(async () => {
    const prefs = await kalki().prefs.get().catch(() => null)
    if (prefs?.speechMuted) {
      setActionResult({
        title: "Speak Today's Briefing",
        status: 'warn',
        detail: 'Speech is muted in Settings. Unmute speech or view the digest in Planner.',
        navLabel: 'Open Planner',
        navTarget: { page: 'planner', subTab: 'today' },
      })
      return
    }
    setActionResult({ title: "Speak Today's Briefing", status: 'loading', detail: 'Fetching today’s digest…' })
    const r = await kalki().get<{ ok?: boolean; briefing?: { text?: string }; error?: string }>('/api/briefing/get')
    const text = r.data?.briefing?.text?.trim()
    if (!r.ok || !text) {
      setActionResult({
        title: "Speak Today's Briefing",
        status: 'error',
        detail: r.data?.error || 'Could not load briefing text.',
        navLabel: 'Open Planner',
        navTarget: { page: 'planner', subTab: 'today' },
      })
      return
    }
    void say(text)
    onClose()
    onNavigate('planner', 'today')
  }, [onClose, onNavigate])

  const handleToggleMeeting = useCallback(async () => {
    if (meetingActive) {
      const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/meeting/stop', {})
      setMeetingRecordingState(false)
      setMeetingActive(false)
      if (!r.ok && r.data?.error) {
        setActionResult({
          title: 'Meeting Recorder',
          status: 'warn',
          detail: r.data.error,
          navLabel: 'Open Planner',
          navTarget: { page: 'planner', subTab: 'today' },
        })
        return
      }
      onClose()
      onNavigate('planner', 'tasks')
      return
    }
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/meeting/start', {})
    if (r.ok && r.data?.ok) {
      setMeetingRecordingState(true)
      setMeetingActive(true)
      onClose()
      onNavigate('planner', 'today')
    } else if (r.data?.error?.toLowerCase().includes('already recording')) {
      setMeetingRecordingState(true)
      setMeetingActive(true)
      onClose()
      onNavigate('planner', 'today')
    } else {
      setActionResult({
        title: 'Meeting Recorder',
        status: 'error',
        detail: r.data?.error || 'Could not start meeting recorder.',
        navLabel: 'Open Planner',
        navTarget: { page: 'planner', subTab: 'today' },
      })
    }
  }, [meetingActive, onClose, onNavigate])

  const handleQuickSecurityScan = useCallback(async () => {
    setActionResult({
      title: 'Quick Security Scan',
      status: 'loading',
      detail: 'Scanning Downloads, Temp & Startup items…',
    })
    const r = await kalki().post<{ ok?: boolean; summary?: string; threatsFound?: number; scannedFiles?: number; error?: string }>(
      '/api/antivirus/scan/quick',
      {},
    )
    if (!r.ok || r.data?.ok === false) {
      setActionResult({
        title: 'Quick Security Scan',
        status: 'error',
        detail: r.data?.error || 'Quick security scan failed or Defender is unavailable.',
        navLabel: 'Open System & Security',
        navTarget: { page: 'system' },
      })
      return
    }
    const threats = typeof r.data?.threatsFound === 'number' ? r.data.threatsFound : 0
    setActionResult({
      title: 'Quick Security Scan',
      status: threats > 0 ? 'warn' : 'ok',
      detail: r.data?.summary || `Scan complete (${r.data?.scannedFiles ?? 0} files checked, ${threats} threats).`,
      navLabel: 'Open System & Security',
      navTarget: { page: 'system' },
    })
  }, [])

  const handleCheckEmailInbox = useCallback(async () => {
    setActionResult({
      title: 'Email Inbox',
      status: 'loading',
      detail: 'Checking unread email messages…',
    })
    const r = await kalki().get<{
      ok?: boolean
      connected?: boolean
      summary?: string
      messages?: Array<{ from?: string; subject?: string }>
      error?: string
    }>('/api/email/inbox')
    if (!r.ok || r.data?.ok === false) {
      setActionResult({
        title: 'Email Inbox',
        status: 'warn',
        detail: r.data?.error || 'Email is not configured yet. Connect Gmail / IMAP in Integrations.',
        navLabel: 'Open Integrations',
        navTarget: { page: 'integrations' },
      })
      return
    }
    const msgs = Array.isArray(r.data?.messages) ? r.data.messages : []
    const topSubjects = msgs.slice(0, 2).map((m) => m.subject || '(no subject)').join(' · ')
    setActionResult({
      title: 'Email Inbox',
      status: 'ok',
      detail: r.data?.summary || (msgs.length ? `${msgs.length} messages: ${topSubjects}` : 'Inbox is clear.'),
      navLabel: 'Open Integrations',
      navTarget: { page: 'integrations' },
    })
  }, [])

  const handleInspectClipboard = useCallback(async () => {
    setActionResult({
      title: 'Inspect Clipboard',
      status: 'loading',
      detail: 'Reading and inspecting clipboard contents…',
    })
    let text = ''
    try {
      text = (await kalki().clipboard?.read()) ?? ''
    } catch {
      text = ''
    }
    if (!text) {
      try {
        text = (await navigator.clipboard?.readText()) ?? ''
      } catch {
        text = ''
      }
    }
    if (!text.trim()) {
      setActionResult({
        title: 'Inspect Clipboard',
        status: 'ok',
        detail: 'Clipboard is empty.',
      })
      return
    }
    const r = await kalki().post<{
      ok?: boolean
      result?: { clean?: boolean; findings?: string[]; crypto_detected?: Record<string, string[]> }
      error?: string
    }>('/api/antivirus/clipboard', { text })
    if (!r.ok || !r.data?.result) {
      setActionResult({
        title: 'Inspect Clipboard',
        status: 'error',
        detail: r.data?.error || 'Could not inspect clipboard.',
        navLabel: 'Open System & Security',
        navTarget: { page: 'system' },
      })
      return
    }
    const res = r.data.result
    const findings = res.findings ?? []
    const cryptoKeys = Object.keys(res.crypto_detected ?? {})
    if (res.clean && cryptoKeys.length === 0) {
      setActionResult({
        title: 'Inspect Clipboard',
        status: 'ok',
        detail: `Clean (${text.length} chars) — no dangerous shell pipes or crypto hijackers detected.`,
      })
    } else {
      const notes = [
        ...findings,
        ...(cryptoKeys.length ? [`Crypto address detected (${cryptoKeys.join(', ')}) — verify before sending.`] : []),
      ]
      setActionResult({
        title: 'Inspect Clipboard',
        status: findings.length ? 'warn' : 'ok',
        detail: notes.join(' ') || `Inspected ${text.length} chars.`,
        navLabel: 'Open System & Security',
        navTarget: { page: 'system' },
      })
    }
  }, [])

  const commands: PaletteItem[] = useMemo(() => {
    const all: PaletteItem[] = [
      // Quick Daily-Life Actions
      {
        key: 'act-focus-25',
        kind: 'action',
        title: 'Start 25m Focus',
        subtitle: 'Launch a 25-minute deep focus session',
        keywords: 'focus timer start 25m planner',
        icon: Timer,
        action: () => {
          void startFocus(25, { mode: 'standard' })
          onNavigate('planner', 'today')
        },
      },
      {
        key: 'act-pomodoro',
        kind: 'action',
        title: 'Start Pomodoro (25/5)',
        subtitle: '25m work / 5m break Pomodoro cycle',
        keywords: 'pomodoro 25 5 focus cycle timer planner',
        icon: Flame,
        action: () => {
          void startFocus(25, { mode: 'pomodoro', workMinutes: 25, breakMinutes: 5, cycle: 1, phase: 'work' })
          onNavigate('planner', 'today')
        },
      },
      {
        key: 'act-focus-toggle',
        kind: 'action',
        title: focus?.active ? (focus.paused ? 'Resume Focus' : 'Pause Focus') : 'Pause/Resume Focus',
        subtitle: focus?.active
          ? (focus.paused ? 'Resume your paused focus timer' : 'Pause your active focus timer')
          : 'No focus session active — open Planner focus controls',
        keywords: 'pause resume focus timer planner',
        icon: focus?.paused ? Play : Pause,
        action: () => {
          if (focus?.active) {
            void (focus.paused ? resumeFocus() : pauseFocus())
          } else {
            onNavigate('planner', 'today')
          }
        },
      },
      {
        key: 'act-speak-briefing',
        kind: 'action',
        title: "Speak Today's Briefing",
        subtitle: 'Fetch today’s smart digest and read it aloud',
        keywords: 'speak briefing digest weather calendar tasks planner',
        icon: Volume2,
        keepOpen: true,
        action: () => { void handleSpeakBriefing() },
      },
      {
        key: 'act-meeting',
        kind: 'action',
        title: meetingActive ? 'Stop Meeting Recorder' : 'Start/Stop Meeting Recorder',
        subtitle: meetingActive
          ? 'Stop recording and extract AI action items to Tasks'
          : 'Start recording meeting audio for AI action items',
        keywords: 'start stop meeting recorder audio action items tasks planner',
        icon: Mic,
        keepOpen: true,
        action: () => { void handleToggleMeeting() },
      },
      {
        key: 'act-security-scan',
        kind: 'action',
        title: 'Run Quick Security Scan',
        subtitle: 'Scan Downloads, Temp & Startup via Defender',
        keywords: 'security scan antivirus defender system',
        icon: Shield,
        keepOpen: true,
        action: () => { void handleQuickSecurityScan() },
      },
      {
        key: 'act-email-inbox',
        kind: 'action',
        title: 'Check Email Inbox',
        subtitle: 'Fetch unread email summary & important messages',
        keywords: 'check email gmail inbox unread integrations',
        icon: Mail,
        keepOpen: true,
        action: () => { void handleCheckEmailInbox() },
      },
      {
        key: 'act-clipboard',
        kind: 'action',
        title: 'Inspect Clipboard',
        subtitle: 'Check clipboard for shell injection or crypto hijackers',
        keywords: 'inspect clipboard security safety system',
        icon: ClipboardCheck,
        keepOpen: true,
        action: () => { void handleInspectClipboard() },
      },

      // Navigation Commands
      { key: 'cmd-home', kind: 'command', title: 'Go to Home', subtitle: 'Voice & AI command hub', icon: Home, action: () => onNavigate('home') },
      { key: 'cmd-chat', kind: 'command', title: 'Open Chat', subtitle: 'Conversations & multi-step tasks', icon: MessageSquare, action: () => onNavigate('chat') },
      { key: 'cmd-new', kind: 'command', title: 'New conversation', subtitle: 'Start a fresh thread', icon: SquarePen, action: () => { onNewConversation(); onNavigate('chat') } },
      { key: 'cmd-designs', kind: 'command', title: 'Open Designs', subtitle: 'AI image workspace & templates', icon: Palette, action: () => onNavigate('designs') },
      { key: 'cmd-activities', kind: 'command', title: 'Open Activities', subtitle: 'Executed tasks, logs & undo', icon: Activity, action: () => onNavigate('activities') },
      { key: 'cmd-analytics', kind: 'command', title: 'Open Analytics', subtitle: 'Usage stats & tool telemetry', icon: BarChart3, action: () => onNavigate('analytics') },
      { key: 'cmd-planner', kind: 'command', title: 'Open Planner', subtitle: 'Today, Notes, Tasks & Reminders', icon: CalendarDays, action: () => onNavigate('planner') },
      { key: 'cmd-notes', kind: 'command', title: 'Planner · Notes', subtitle: 'Markdown notes & search', icon: FileText, action: () => onNavigate('planner', 'notes') },
      { key: 'cmd-tasks', kind: 'command', title: 'Planner · Tasks', subtitle: 'Checklist & due items', icon: FileText, action: () => onNavigate('planner', 'tasks') },
      { key: 'cmd-reminders', kind: 'command', title: 'Planner · Reminders', subtitle: 'Quick presets & scheduled alerts', icon: FileText, action: () => onNavigate('planner', 'reminders') },
      { key: 'cmd-memory', kind: 'command', title: 'Open Memory', subtitle: 'Search & manage saved facts', icon: Brain, action: () => onNavigate('memory') },
      { key: 'cmd-music', kind: 'command', title: 'Open Music', subtitle: 'Built-in player & playlists', icon: Music2, action: () => onNavigate('music') },
      { key: 'cmd-routines', kind: 'command', title: 'Open Routines', subtitle: 'Visual workflows, triggers & schedules', icon: Workflow, action: () => onNavigate('routines') },
      { key: 'cmd-integrations', kind: 'command', title: 'Open Integrations', subtitle: labsEnabled ? 'Calendar, Spotify, Discord, Telegram, Gmail & GitHub' : 'Google Calendar and Spotify', icon: Plug, action: () => onNavigate('integrations') },
      { key: 'cmd-alerts', kind: 'command', title: 'Open Alerts', subtitle: 'Security & oversight feed', icon: Bell, action: () => onNavigate('alerts') },
      { key: 'cmd-system', kind: 'command', title: 'Open System & Security', subtitle: 'Telemetry, processes & scanner', icon: Shield, action: () => onNavigate('system') },
      { key: 'cmd-plan', kind: 'command', title: 'Plan & Billing', subtitle: 'Usage tier & upgrade', icon: CreditCard, action: () => onNavigate('plan') },
      { key: 'cmd-help', kind: 'command', title: 'Help Centre', subtitle: 'Shortcuts, guides & diagnostics export', icon: HelpCircle, action: () => onNavigate('help') },
      { key: 'cmd-settings', kind: 'command', title: 'Open Settings', subtitle: 'Audio, personality, companion & notch', icon: Settings, action: () => onNavigate('settings') },
    ]
    const visible = labsEnabled ? all : all.filter(item => !LAB_COMMANDS.has(item.key))
    const q = query.trim().toLowerCase()
    if (!q) return visible
    return visible.filter((c) =>
      c.title.toLowerCase().includes(q) ||
      (c.subtitle ?? '').toLowerCase().includes(q) ||
      (c.keywords ?? '').toLowerCase().includes(q),
    )
  }, [
    query,
    labsEnabled,
    focus?.active,
    focus?.paused,
    meetingActive,
    startFocus,
    pauseFocus,
    resumeFocus,
    handleSpeakBriefing,
    handleToggleMeeting,
    handleQuickSecurityScan,
    handleCheckEmailInbox,
    handleInspectClipboard,
    onNavigate,
    onNewConversation,
  ])

  const items: PaletteItem[] = useMemo(() => {
    const out: PaletteItem[] = [...commands]
    for (const c of hits.chats ?? []) {
      out.push({
        key: `chat-${c.id}`,
        kind: 'chat',
        title: c.title || 'Untitled conversation',
        subtitle: c.snippet.replace(/[[\]]/g, ''),
        icon: MessageSquare,
        action: () => {
          onLoadThread?.(c.id)
          onNavigate('home')
        },
      })
    }
    for (const n of hits.notes ?? []) {
      out.push({
        key: `note-${n.id}`,
        kind: 'note',
        title: n.text.split('\n')[0].slice(0, 72) || 'Note',
        subtitle: n.tags.length ? n.tags.map((t) => `#${t}`).join(' ') : n.date,
        icon: FileText,
        action: () => onNavigate('planner', 'notes'),
      })
    }
    for (const m of hits.memories ?? []) {
      out.push({
        key: `mem-${m.id}`,
        kind: 'memory',
        title: m.text.slice(0, 76),
        subtitle: m.topic || 'Memory',
        icon: Sparkles,
        action: () => onNavigate('memory'),
      })
    }
    return out
  }, [commands, hits, onNavigate, onLoadThread])

  useEffect(() => {
    if (cursor >= items.length) setCursor(Math.max(0, items.length - 1))
  }, [items.length, cursor])

  if (!open) return null

  const run = (item: PaletteItem) => {
    play('tick')
    if (!item.keepOpen) onClose()
    item.action()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search and commands"
    >
      <div
        className="kl-modal-rise surface-popover w-full max-w-[580px] overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); onClose() }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => (items.length ? (c + 1) % items.length : 0)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => (items.length ? (c - 1 + items.length) % items.length : 0)) }
          else if (e.key === 'Enter' && items[cursor]) { e.preventDefault(); run(items[cursor]) }
        }}
      >
        <div className="rule-b flex items-center gap-3 px-4 py-3">
          <Search size={16} className="shrink-0 text-mut" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats, notes, memories, or run a command…"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-text outline-none placeholder:text-faint"
          />
          {loading && <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">Searching</span>}
          <button type="button" onClick={onClose} aria-label="Close search" className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text">
            <X size={14} />
          </button>
        </div>

        {actionResult && (
          <div className={`rule-b flex items-start justify-between gap-3 px-4 py-2.5 text-[12.5px] ${
            actionResult.status === 'error'
              ? 'bg-dng/10 text-t2'
              : actionResult.status === 'warn'
                ? 'bg-warn/10 text-t2'
                : 'bg-raised/70 text-t2'
          }`}>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium text-text">
                <span className={`size-1.5 rounded-full ${
                  actionResult.status === 'loading'
                    ? 'animate-pulse bg-fil'
                    : actionResult.status === 'error'
                      ? 'bg-dng'
                      : actionResult.status === 'warn'
                        ? 'bg-warn'
                        : 'bg-ok'
                }`} />
                {actionResult.title}
              </div>
              <div className="mt-0.5 text-[12px] text-mut">{actionResult.detail}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {actionResult.navTarget && actionResult.navLabel && (
                <button
                  type="button"
                  onClick={() => {
                    play('tick')
                    const tgt = actionResult.navTarget!
                    onClose()
                    onNavigate(tgt.page, tgt.subTab)
                  }}
                  className="rounded-lg bg-fil px-2.5 py-1 text-[11.5px] font-medium text-on-fil"
                >
                  {actionResult.navLabel}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss result"
                onClick={() => setActionResult(null)}
                className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        <div className="scroll-quiet max-h-[380px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-mut">No matching commands, chats, notes, or memories.</div>
          ) : (
            items.map((it, idx) => {
              const Icon = it.icon
              const selected = idx === cursor
              return (
                <button
                  key={it.key}
                  type="button"
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => run(it)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    selected ? 'surface-pill-active text-text' : 'text-t2 hover:bg-overlay'
                  }`}
                >
                  <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${
                    selected ? 'bg-fil text-on-fil' : 'surface-pill text-mut'
                  }`}>
                    <Icon size={14} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px]">{it.title}</span>
                    {it.subtitle && <span className="block truncate text-[11.5px] text-mut">{it.subtitle}</span>}
                  </span>
                  <span className="surface-pill shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
                    {it.kind}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="rule-t flex items-center justify-between px-4 py-2 font-mono text-[10.5px] text-faint">
          <span className="inline-flex items-center gap-1.5"><Command size={11} /> Navigate ↑↓ · Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  )
}
