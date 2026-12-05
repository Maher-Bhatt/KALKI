/**
 * Unified Planner: Today (Smart Digest, Meeting Recorder, Calendar, Focus & Pomodoro),
 * Notes (markdown + tags + search + export), Tasks (checklist), Reminders,
 * and Quick Send & Saver utilities (WhatsApp + Media Saver).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BellRing, CalendarDays, Check, ChevronDown, ChevronUp, Clock, Download, Edit3,
  FileText, Flame, ListTodo, MessageCircle, Mic, Pause, Play, Plus, RefreshCw,
  Search, Send, Sparkles, Square, Timer, Trash2, Video, Volume2, VolumeX, X,
} from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import { computeFocusRemainingSec, useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { Markdown } from '@/components/Markdown'

export type PlannerTab = 'today' | 'notes' | 'tasks' | 'reminders'

interface NoteItem { id: number; text: string; tags: string[]; ts: number; date: string }
interface TaskItem { id: number; text: string; done: boolean; created?: string; dueAt?: string; priority?: string; category?: string }
interface ReminderItem { id: number; text: string; due: string; due_ts?: number; repeat?: string }
interface CalEvent { id: string; summary: string; when: string; location?: string }

interface BriefingSection {
  id: string
  title: string
  status: 'ok' | 'empty' | 'unavailable' | 'failed' | 'timeout' | string
  text: string
  items?: Array<{ title?: string; when?: string; from?: string; important?: boolean; up?: boolean; cert_days?: number | null }>
}

interface BriefingPayload {
  sections?: BriefingSection[]
  text?: string
  generatedAt?: string
  seconds?: number
}

interface FocusSessionRecord {
  id: number
  label: string
  minutes: number
  startedAt: number
  endedAt: number | null
  completed: boolean
  focusedMinutes: number | null
}

interface FocusHistoryPayload {
  ok?: boolean
  sessions?: FocusSessionRecord[]
  todayMinutes?: number
  periodMinutes?: number
  completed?: number
  stopped?: number
  days?: number
}

const BRIEFING_SECTION_META: Array<{ id: string; title: string; setupHint: string }> = [
  { id: 'weather', title: 'Weather', setupHint: 'Turn on PC location or set coordinates in Settings > Briefing.' },
  { id: 'calendar', title: 'Calendar', setupHint: 'Connect Google Calendar or sync an .ics feed.' },
  { id: 'tasks', title: 'Tasks', setupHint: 'Enable Tasks in Settings > Briefing.' },
  { id: 'reminders', title: 'Reminders', setupHint: 'Enable Reminders in Settings > Briefing.' },
  { id: 'mail', title: 'Mail', setupHint: 'Connect Email in Integrations and enable Mail in Briefing.' },
  { id: 'sites', title: 'Watched sites', setupHint: 'Add watched sites in System & Security > Link Safety.' },
  { id: 'screen_time', title: "Yesterday's screen time", setupHint: 'Enable Screen Time tracking in Analytics.' },
]

const MEETING_STORAGE_KEY = 'kalki_meeting_started_at'
const MEETING_EVENT = 'kalki:meeting-changed'

function readMeetingStartedAt(): number | null {
  try {
    const raw = sessionStorage.getItem(MEETING_STORAGE_KEY)
    const val = raw ? Number(raw) : 0
    return Number.isFinite(val) && val > 0 ? val : null
  } catch {
    return null
  }
}

function writeMeetingStartedAt(ts: number | null): void {
  try {
    if (ts && ts > 0) sessionStorage.setItem(MEETING_STORAGE_KEY, String(ts))
    else sessionStorage.removeItem(MEETING_STORAGE_KEY)
    window.dispatchEvent(new CustomEvent(MEETING_EVENT))
  } catch {
    /* ignore storage unavailable */
  }
}

function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`
}

function formatElapsed(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

function formatSessionWhen(tsSec: number): string {
  const d = new Date(tsSec * 1000)
  const now = new Date()
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return `Today ${timeStr}`
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`
}

function formatMinutesFromNow(mins: number): string {
  const d = new Date(Date.now() + mins * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function PlannerPage({ initialTab = 'today' }: { initialTab?: PlannerTab }) {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const focusServerOffsetSec = useStore((s) => s.focusServerOffsetSec)
  const startFocus = useStore((s) => s.startFocus)
  const pauseFocus = useStore((s) => s.pauseFocus)
  const resumeFocus = useStore((s) => s.resumeFocus)
  const extendFocus = useStore((s) => s.extendFocus)
  const stopFocus = useStore((s) => s.stopFocus)
  const [tab, setTab] = useState<PlannerTab>(initialTab)
  const [prefs, setPrefs] = useState<Prefs | null>(null)

  // Smart Digest Briefing
  const [briefing, setBriefing] = useState<BriefingPayload | null>(null)
  const [briefingAvailable, setBriefingAvailable] = useState<Array<{ id: string; title: string }>>([])
  const [briefingLoading, setBriefingLoading] = useState(false)
  const [briefingError, setBriefingError] = useState('')
  const [speakingBriefing, setSpeakingBriefing] = useState(false)

  // Focus & Pomodoro
  const [focusPreset, setFocusPreset] = useState<25 | 50 | 90>(25)
  const [pomodoroMode, setPomodoroMode] = useState(false)
  const [focusLabel, setFocusLabel] = useState('')
  const [focusBusy, setFocusBusy] = useState(false)
  const [focusHistory, setFocusHistory] = useState<FocusHistoryPayload | null>(null)
  const [liveRemaining, setLiveRemaining] = useState<number>(() =>
    computeFocusRemainingSec(status?.focus, focusServerOffsetSec),
  )
  const prevFocusActiveRef = useRef<boolean>(Boolean(status?.focus?.active))

  // Meeting Recorder
  const [meetingStartedAt, setMeetingStartedAt] = useState<number | null>(() => readMeetingStartedAt())
  const [meetingElapsedMs, setMeetingElapsedMs] = useState<number>(() => {
    const start = readMeetingStartedAt()
    return start ? Math.max(0, Date.now() - start) : 0
  })
  const [meetingBusy, setMeetingBusy] = useState(false)
  const [meetingExtracting, setMeetingExtracting] = useState(false)
  const [meetingMsg, setMeetingMsg] = useState('')
  const [meetingErr, setMeetingErr] = useState('')
  const meetingRefreshTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([])

  // Quick Send & Saver drawer (WhatsApp + YouTube)
  const [utilsOpen, setUtilsOpen] = useState(false)
  const [waTo, setWaTo] = useState('')
  const [waMessage, setWaMessage] = useState('')
  const [waConfirming, setWaConfirming] = useState(false)
  const [waBusy, setWaBusy] = useState(false)
  const [waResult, setWaResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [ytdlUrl, setYtdlUrl] = useState('')
  const [ytdlAudio, setYtdlAudio] = useState(false)
  const [ytdlBusy, setYtdlBusy] = useState(false)
  const [ytdlResult, setYtdlResult] = useState<{ ok: boolean; text: string } | null>(null)

  // Calendar / Today
  const [calConnected, setCalConnected] = useState(false)
  const [calSource, setCalSource] = useState<'google' | 'ical' | null>(null)
  const [icalInput, setIcalInput] = useState('')
  const [calNotice, setCalNotice] = useState('')
  const [calConnecting, setCalConnecting] = useState(false)
  const [showCalSetup, setShowCalSetup] = useState(false)
  const [events, setEvents] = useState<CalEvent[]>([])
  const [addingEvent, setAddingEvent] = useState(false)
  const [evSummary, setEvSummary] = useState('')
  const [evWhen, setEvWhen] = useState(() => {
    const d = new Date(Date.now() + 3600_000)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`
  })
  const [evMins, setEvMins] = useState(60)

  // Notes
  const [notes, setNotes] = useState<NoteItem[]>([])
  const [noteQuery, setNoteQuery] = useState('')
  const [noteTag, setNoteTag] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [newNote, setNewNote] = useState('')
  const [editingNote, setEditingNote] = useState<{ id: number; text: string } | null>(null)
  const [deletedUndo, setDeletedUndo] = useState<NoteItem | null>(null)

  // Tasks
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [newTask, setNewTask] = useState('')
  const [newPriority, setNewPriority] = useState('medium')
  const [newDueAt, setNewDueAt] = useState('')
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null)
  const [nlPrompt, setNlPrompt] = useState('')
  const [aiSuggestion, setAiSuggestion] = useState('')
  const [showDoneTasks, setShowDoneTasks] = useState(false)

  // Reminders
  const [reminders, setReminders] = useState<ReminderItem[]>([])
  const [remText, setRemText] = useState('')
  // Quick capture (Today): one box for a task, a note or a reminder.
  const [capKind, setCapKind] = useState<'task' | 'note' | 'reminder'>('task')
  const [capText, setCapText] = useState('')
  const [capWhen, setCapWhen] = useState('in 30 minutes')
  const [capBusy, setCapBusy] = useState(false)
  const [remDue, setRemDue] = useState('in 30 minutes')
  const [remRepeat, setRemRepeat] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    const k = kalki()
    void k.prefs.get().then(setPrefs).catch(() => undefined)
    return k.prefs.onChange(setPrefs)
  }, [])

  const flash = useCallback((msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 2200)
  }, [])

  const loadBriefing = useCallback(async () => {
    if (!ready) return
    setBriefingLoading(true)
    setBriefingError('')
    const r = await kalki().get<{
      ok?: boolean
      briefing?: BriefingPayload
      available?: Array<{ id: string; title: string }>
      error?: string
    }>('/api/briefing/get')
    setBriefingLoading(false)
    if (r.ok && r.data?.briefing) {
      setBriefing(r.data.briefing)
      if (Array.isArray(r.data.available)) setBriefingAvailable(r.data.available)
    } else {
      setBriefingError(r.data?.error || 'Could not load today’s briefing.')
    }
  }, [ready])

  const loadFocusHistory = useCallback(async () => {
    if (!ready) return
    const r = await kalki().post<FocusHistoryPayload>('/api/focus/history', { days: 7 })
    if (r.ok && r.data) setFocusHistory(r.data)
  }, [ready])

  const loadAll = useCallback(async () => {
    if (!ready) return
    const [tRes, rRes, nRes, tgRes, cRes] = await Promise.all([
      kalki().post<{ tasks?: TaskItem[] }>('/api/tasks/list', { all: showDoneTasks }),
      kalki().post<{ reminders?: ReminderItem[] }>('/api/reminders/list', {}),
      noteQuery.trim() || noteTag
        ? kalki().post<{ notes?: NoteItem[] }>('/api/notes/search', { q: noteQuery.trim(), tag: noteTag })
        : kalki().post<{ notes?: NoteItem[] }>('/api/notes/list', { n: 50 }),
      kalki().post<{ tags?: string[] }>('/api/notes/tags', {}),
      kalki().post<{ connected?: boolean; source?: 'google' | 'ical' | null; icalUrl?: string; events?: CalEvent[] }>('/api/calendar/today', {}),
    ])
    if (tRes.ok && Array.isArray(tRes.data?.tasks)) setTasks(tRes.data.tasks)
    if (rRes.ok && Array.isArray(rRes.data?.reminders)) setReminders(rRes.data.reminders)
    if (nRes.ok && Array.isArray(nRes.data?.notes)) setNotes(nRes.data.notes)
    if (tgRes.ok && Array.isArray(tgRes.data?.tags)) setTags(tgRes.data.tags)
    if (cRes.ok) {
      setCalConnected(Boolean(cRes.data?.connected))
      setCalSource(cRes.data?.source ?? null)
      if (cRes.data?.icalUrl) setIcalInput((cur) => cur || cRes.data!.icalUrl!)
      if (Array.isArray(cRes.data?.events)) setEvents(cRes.data.events)
    }
  }, [ready, showDoneTasks, noteQuery, noteTag])

  useEffect(() => {
    void loadBriefing()
    void loadFocusHistory()
  }, [loadBriefing, loadFocusHistory])

  // Drift-free focus countdown anchored to status.focus.endsAt + focusServerOffsetSec
  const focus = status?.focus
  useEffect(() => {
    const syncRemaining = () => {
      setLiveRemaining(computeFocusRemainingSec(focus, focusServerOffsetSec))
    }
    syncRemaining()
    if (!focus?.active || focus?.paused) return
    const id = setInterval(syncRemaining, 500)
    return () => clearInterval(id)
  }, [
    focus,
    focus?.active,
    focus?.paused,
    focus?.endsAt,
    focus?.pauseRemainingSec,
    focus?.remainingSec,
    focusServerOffsetSec,
  ])

  // Refresh focus history when an active session completes or stops
  useEffect(() => {
    const activeNow = Boolean(focus?.active)
    if (prevFocusActiveRef.current && !activeNow) {
      void loadFocusHistory()
    }
    prevFocusActiveRef.current = activeNow
  }, [focus?.active, loadFocusHistory])

  // Meeting recorder elapsed timer & cross-component sync (e.g. from SearchPalette)
  useEffect(() => {
    const syncFromStorage = () => {
      const ts = readMeetingStartedAt()
      setMeetingStartedAt(ts)
      setMeetingElapsedMs(ts ? Math.max(0, Date.now() - ts) : 0)
    }
    window.addEventListener(MEETING_EVENT, syncFromStorage)
    return () => {
      window.removeEventListener(MEETING_EVENT, syncFromStorage)
      meetingRefreshTimersRef.current.forEach(clearTimeout)
      meetingRefreshTimersRef.current = []
    }
  }, [])

  useEffect(() => {
    if (!meetingStartedAt) {
      setMeetingElapsedMs(0)
      return
    }
    setMeetingElapsedMs(Math.max(0, Date.now() - meetingStartedAt))
    const id = setInterval(() => {
      setMeetingElapsedMs(Math.max(0, Date.now() - meetingStartedAt))
    }, 500)
    return () => clearInterval(id)
  }, [meetingStartedAt])

  const digestSections = useMemo(() => {
    const map = new Map<string, BriefingSection>()
    for (const sec of briefing?.sections ?? []) {
      map.set(sec.id, sec)
    }
    const availMap = new Map<string, string>()
    for (const a of briefingAvailable) {
      availMap.set(a.id, a.title)
    }
    return BRIEFING_SECTION_META.map((meta) => {
      const live = map.get(meta.id)
      if (live) return live
      return {
        id: meta.id,
        title: availMap.get(meta.id) || meta.title,
        status: 'unavailable',
        text: meta.setupHint,
      } satisfies BriefingSection
    })
  }, [briefing, briefingAvailable])

  const handleSpeakBriefing = async () => {
    play('tick')
    if (prefs?.speechMuted) {
      flash('Speech is muted in Settings')
      return
    }
    const text = (briefing?.text || '').trim() ||
      digestSections
        .filter((s) => s.status === 'ok' || s.status === 'empty')
        .map((s) => s.text)
        .filter(Boolean)
        .join(' ')
    if (!text) {
      flash('No briefing text ready yet')
      return
    }
    setSpeakingBriefing(true)
    try {
      await say(text)
    } finally {
      setSpeakingBriefing(false)
    }
  }

  const handleStartFocus = async () => {
    play('tick')
    setFocusBusy(true)
    const label = focusLabel.trim()
    try {
      const ok = pomodoroMode
        ? await startFocus(25, {
            mode: 'pomodoro',
            workMinutes: 25,
            breakMinutes: 5,
            cycle: 1,
            phase: 'work',
            label,
          })
        : await startFocus(focusPreset, { mode: 'standard', label })
      if (ok) {
        flash(pomodoroMode ? 'Pomodoro 25/5 started' : `Started ${focusPreset}m focus`)
      } else {
        flash('Could not start focus session')
      }
    } finally {
      setFocusBusy(false)
    }
  }

  const handleTogglePauseFocus = async () => {
    play('tick')
    setFocusBusy(true)
    try {
      if (focus?.paused) await resumeFocus()
      else await pauseFocus()
    } finally {
      setFocusBusy(false)
    }
  }

  const handleExtendFocus = async () => {
    play('tick')
    setFocusBusy(true)
    try {
      const ok = await extendFocus(5)
      if (ok) flash('Extended +5m')
    } finally {
      setFocusBusy(false)
    }
  }

  const handleStopFocus = async () => {
    play('tick')
    setFocusBusy(true)
    try {
      await stopFocus()
      await loadFocusHistory()
    } finally {
      setFocusBusy(false)
    }
  }

  const handleStartMeeting = async () => {
    play('tick')
    setMeetingBusy(true)
    setMeetingErr('')
    setMeetingMsg('')
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/meeting/start', {})
    setMeetingBusy(false)
    if (r.ok && r.data?.ok) {
      const ts = Date.now()
      writeMeetingStartedAt(ts)
      setMeetingStartedAt(ts)
      setMeetingExtracting(false)
      setMeetingMsg(r.data.message || 'Recording meeting audio…')
    } else if (r.data?.error?.toLowerCase().includes('already recording')) {
      const ts = readMeetingStartedAt() ?? Date.now()
      writeMeetingStartedAt(ts)
      setMeetingStartedAt(ts)
      setMeetingMsg('Recording already in progress.')
    } else {
      setMeetingErr(r.data?.error || 'Could not start meeting recorder.')
    }
  }

  const handleStopMeeting = async () => {
    play('tick')
    setMeetingBusy(true)
    setMeetingErr('')
    const r = await kalki().post<{ ok?: boolean; message?: string; error?: string }>('/api/meeting/stop', {})
    setMeetingBusy(false)
    writeMeetingStartedAt(null)
    setMeetingStartedAt(null)
    if (r.ok && r.data?.ok) {
      setMeetingExtracting(true)
      setMeetingMsg(r.data.message || 'Extracting action items into Tasks…')
      await loadAll()
      meetingRefreshTimersRef.current.forEach(clearTimeout)
      meetingRefreshTimersRef.current = [3500, 7500, 13000].map((delay, idx) =>
        setTimeout(() => {
          void loadAll()
          if (idx === 2) {
            setMeetingExtracting(false)
            setMeetingMsg('Action items synced to Tasks.')
          }
        }, delay),
      )
    } else {
      setMeetingExtracting(false)
      setMeetingErr(r.data?.error || 'No active meeting recording.')
    }
  }

  const handleSendWhatsApp = async () => {
    const to = waTo.trim()
    const message = waMessage.trim()
    if (!to || !message) return
    play('tick')
    setWaBusy(true)
    setWaResult(null)
    const r = await kalki().post<{ ok?: boolean; phone?: string; note?: string; error?: string }>('/api/whatsapp/send', {
      to,
      message,
    })
    setWaBusy(false)
    setWaConfirming(false)
    if (r.ok && r.data?.ok) {
      setWaResult({
        ok: true,
        text: `Sent to ${r.data.phone || to}${r.data.note ? ` (${r.data.note})` : ''}.`,
      })
      setWaMessage('')
    } else {
      setWaResult({ ok: false, text: r.data?.error || 'Could not send WhatsApp message.' })
    }
  }

  const handleDownloadMedia = async () => {
    const url = ytdlUrl.trim()
    if (!url) return
    play('tick')
    setYtdlBusy(true)
    setYtdlResult(null)
    const r = await kalki().post<{ ok?: boolean; path?: string; dir?: string; error?: string }>('/api/ytdl', {
      url,
      audio: ytdlAudio,
    })
    setYtdlBusy(false)
    if (r.ok && r.data?.ok) {
      setYtdlResult({
        ok: true,
        text: `Saved to ${r.data.path || r.data.dir || 'Downloads'}`,
      })
      setYtdlUrl('')
    } else {
      setYtdlResult({ ok: false, text: r.data?.error || 'Download failed.' })
    }
  }

  const connectGoogleCalendar = async () => {
    play('tick')
    setCalConnecting(true)
    setCalNotice('')
    const r = await kalki().post<{ ok?: boolean; authUrl?: string; message?: string; error?: string; needsConfig?: boolean }>('/api/calendar/connect', {})
    setCalConnecting(false)
    if (r.ok && r.data?.ok) {
      if (r.data.authUrl) void kalki().openExternal?.(r.data.authUrl)
      setCalNotice(r.data.message || 'Opened Google sign-in in your browser.')
    } else {
      setCalNotice(r.data?.error || 'Could not start Google sign-in.')
      setShowCalSetup(true)
    }
  }

  const syncIcalFeed = async () => {
    const url = icalInput.trim()
    play('tick')
    setCalConnecting(true)
    setCalNotice('')
    const r = await kalki().post<{ ok?: boolean; connected?: boolean; message?: string; error?: string; events?: CalEvent[] }>('/api/calendar/ical', { url })
    setCalConnecting(false)
    if (r.ok && r.data?.ok) {
      setCalConnected(Boolean(r.data.connected))
      setCalSource(url ? 'ical' : null)
      setShowCalSetup(false)
      setCalNotice(r.data.message || (url ? 'Calendar feed synced.' : 'iCal feed removed.'))
      void loadAll()
    } else {
      setCalNotice(r.data?.error || 'Could not load that .ics link.')
    }
  }

  useEffect(() => { void loadAll() }, [loadAll])

  const addTask = async () => {
    if (!newTask.trim()) return
    play('tick')
    const r = await kalki().post('/api/tasks/add', {
      text: newTask.trim(),
      priority: newPriority,
      dueAt: newDueAt.trim(),
    })
    if (r.ok) {
      setNewTask('')
      setNewDueAt('')
      await loadAll()
    }
  }

  const saveEditTask = async () => {
    if (!editingTask || !editingTask.text.trim()) return
    play('tick')
    const r = await kalki().post('/api/tasks/update', {
      id: editingTask.id,
      text: editingTask.text.trim(),
      priority: editingTask.priority || 'medium',
      dueAt: editingTask.dueAt || '',
    })
    if (r.ok) {
      setEditingTask(null)
      flash('Task updated')
      await loadAll()
    }
  }

  const quickAiAdd = async () => {
    if (!nlPrompt.trim()) return
    play('tick')
    const r = await kalki().post<{ ok?: boolean; kind?: string }>('/api/planner/parse_ai', { text: nlPrompt.trim() })
    if (r.ok && r.data?.ok) {
      setNlPrompt('')
      flash(`Added ${r.data.kind || 'item'} from natural language`)
      await loadAll()
    }
  }

  const fetchSuggestions = async () => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; suggestions?: string[] | string }>('/api/planner/suggest', {})
    if (r.ok && r.data?.suggestions) {
      const s = r.data.suggestions
      setAiSuggestion(Array.isArray(s) ? s.map((x) => `- ${x}`).join('\n') : String(s))
    }
  }

  const toggleTask = async (id: number) => {
    play('tick')
    await kalki().post('/api/tasks/complete', { id })
    await loadAll()
  }

  const deleteTask = async (id: number) => {
    play('tick')
    await kalki().post('/api/tasks/delete', { id })
    await loadAll()
  }

  const addNote = async () => {
    if (!newNote.trim()) return
    play('tick')
    const r = await kalki().post('/api/notes/add', { text: newNote.trim() })
    if (r.ok) {
      setNewNote('')
      flash('Note saved')
      await loadAll()
    }
  }

  const saveEditNote = async () => {
    if (!editingNote || !editingNote.text.trim()) return
    play('tick')
    const r = await kalki().post('/api/notes/update', { id: editingNote.id, text: editingNote.text.trim() })
    if (r.ok) {
      setEditingNote(null)
      flash('Note updated')
      await loadAll()
    }
  }

  const deleteNote = async (n: NoteItem) => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; deleted?: NoteItem }>('/api/notes/delete', { id: n.id })
    if (r.ok) {
      setDeletedUndo(r.data?.deleted ?? n)
      await loadAll()
    }
  }

  const restoreNote = async () => {
    if (!deletedUndo) return
    play('tick')
    const r = await kalki().post('/api/notes/restore', { note: deletedUndo })
    if (r.ok) {
      setDeletedUndo(null)
      flash('Note restored')
      await loadAll()
    }
  }

  const exportNotes = async () => {
    play('tick')
    const r = await kalki().post<{ markdown?: string }>('/api/notes/export', { q: noteQuery.trim(), tag: noteTag })
    if (r.ok && r.data?.markdown) {
      const blob = new Blob([r.data.markdown], { type: 'text/markdown;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kalki-notes-${new Date().toISOString().slice(0, 10)}.md`
      a.click()
      URL.revokeObjectURL(url)
      flash('Exported Markdown')
    }
  }

  const capture = async () => {
    const text = capText.trim()
    if (!text || capBusy || (capKind === 'reminder' && !capWhen.trim())) return
    setCapBusy(true)
    play('tick')
    const r = capKind === 'task'
      ? await kalki().post('/api/tasks/add', { text, priority: 'medium', dueAt: '' })
      : capKind === 'note'
        ? await kalki().post('/api/notes/add', { text })
        : await kalki().post<{ ok?: boolean; error?: string }>('/api/reminders/add', { text, due: capWhen.trim(), repeat: '' })
    setCapBusy(false)
    if (r.ok && (r.data as { ok?: boolean } | undefined)?.ok !== false) {
      setCapText('')
      flash(capKind === 'task' ? 'Task added' : capKind === 'note' ? 'Note saved' : 'Reminder set')
      await loadAll()
    } else {
      flash((r.data as { error?: string } | undefined)?.error || "Couldn't save that. Try again.")
    }
  }

  const addReminder = async () => {
    if (!remText.trim() || !remDue.trim()) return
    play('tick')
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/reminders/add', {
      text: remText.trim(),
      due: remDue.trim(),
      repeat: remRepeat,
    })
    if (r.ok && r.data?.ok !== false) {
      setRemText('')
      setRemRepeat('')
      flash('Reminder set')
      await loadAll()
    } else {
      flash(r.data?.error || 'Could not parse reminder time')
    }
  }

  const TABS: Array<[PlannerTab, string, typeof CalendarDays]> = [
    ['today', 'Today', CalendarDays],
    ['notes', `Notes (${notes.length})`, FileText],
    ['tasks', `Tasks (${tasks.filter((t) => !t.done).length})`, ListTodo],
    ['reminders', `Reminders (${reminders.length})`, BellRing],
  ]

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">Planner</h1>
            <p className="mt-1 text-[13px] text-mut">Your schedule, notes, checklist, and reminders in one workspace.</p>
          </div>
          <div className="flex items-center gap-3">
            {notice && <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{notice}</span>}
            <button type="button" onClick={() => { play('tick'); void loadAll(); void loadBriefing(); void loadFocusHistory() }}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </div>

        <div className="rule-b mb-6 flex gap-1">
          {TABS.map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => { play('tick'); setTab(id) }}
              className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-[13px] transition-colors ${
                tab === id ? 'text-text' : 'text-mut hover:text-t2'
              }`}
            >
              <Icon size={14} aria-hidden="true" />
              {label}
              {tab === id && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-fil" />}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          <div className="kl-content-in grid gap-4 md:grid-cols-2">
            {/* Quick capture: the first thing on Today is a place to put something down. */}
            <form
              onSubmit={(e) => { e.preventDefault(); void capture() }}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-inset/60 p-2 focus-within:border-lst md:col-span-2"
            >
              <div role="radiogroup" aria-label="What to add" className="flex rounded-xl bg-raised/70 p-0.5">
                {([['task', 'Task', ListTodo], ['note', 'Note', FileText], ['reminder', 'Reminder', BellRing]] as const).map(([id, label, Icon]) => (
                  <button key={id} type="button" role="radio" aria-checked={capKind === id}
                    onClick={() => { play('tick'); setCapKind(id) }}
                    className={`kl-btn-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${capKind === id ? 'bg-fil/15 text-text' : 'text-mut hover:text-t2'}`}>
                    <Icon size={13} aria-hidden="true" /> {label}
                  </button>
                ))}
              </div>
              <input
                aria-label={capKind === 'task' ? 'New task' : capKind === 'note' ? 'New note' : 'Remind me to'}
                value={capText}
                onChange={(e) => setCapText(e.target.value)}
                maxLength={500}
                placeholder={capKind === 'task' ? 'Add a task…' : capKind === 'note' ? 'Write a note…' : 'Remind me to…'}
                className="min-w-[180px] flex-1 bg-transparent px-2 py-1.5 text-[13.5px] text-text outline-none placeholder:text-faint"
              />
              {capKind === 'reminder' && (
                <input
                  aria-label="When"
                  value={capWhen}
                  onChange={(e) => setCapWhen(e.target.value)}
                  placeholder="in 30 minutes, at 6pm"
                  className="w-40 rounded-lg border border-line bg-raised/60 px-2.5 py-1.5 text-[12.5px] text-text outline-none focus:border-lst"
                />
              )}
              <button type="submit" disabled={!capText.trim() || capBusy}
                className="kl-btn-press rounded-lg bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40">
                {capBusy ? 'Saving…' : 'Add'}
              </button>
            </form>

            {/* Today Smart Digest */}
            <section className="glass-card p-5 md:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} className="text-fil" aria-hidden="true" />
                  <span className="text-[13.5px] font-semibold text-text">Today Smart Digest</span>
                  {briefing?.generatedAt && (
                    <span className="font-mono text-[10.5px] text-faint">
                      · {briefing.generatedAt.slice(11, 16)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={briefingLoading}
                    onClick={() => { play('tick'); void loadBriefing() }}
                    className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text disabled:opacity-45"
                  >
                    <RefreshCw size={11} className={briefingLoading ? 'animate-spin' : ''} />
                    {briefingLoading ? 'Refreshing…' : 'Digest'}
                  </button>
                  <button
                    type="button"
                    disabled={briefingLoading || speakingBriefing}
                    onClick={() => void handleSpeakBriefing()}
                    title={prefs?.speechMuted ? 'Speech is muted in Settings' : 'Speak today’s briefing'}
                    className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil disabled:opacity-45"
                  >
                    {prefs?.speechMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    {prefs?.speechMuted ? 'Muted' : speakingBriefing ? 'Speaking…' : 'Speak Briefing'}
                  </button>
                </div>
              </div>

              {briefingError ? (
                <div className="rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-[12.5px] text-t2">
                  {briefingError}
                </div>
              ) : (
                <>
                  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {digestSections.filter((sec) => sec.status === 'ok' || sec.status === 'empty').map((sec) => (
                      <div key={sec.id} className="min-w-0 border-l-2 border-fil/40 pl-3">
                        <div className="text-[11.5px] font-medium text-mut">{sec.title}</div>
                        <p className={`m-0 mt-0.5 line-clamp-2 text-[13px] leading-5 ${sec.status === 'ok' ? 'text-text' : 'text-mut'}`}>{sec.text}</p>
                      </div>
                    ))}
                  </div>
                  {digestSections.some((sec) => sec.status !== 'ok' && sec.status !== 'empty') && (
                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-3">
                      <span className="mr-1 text-[11.5px] text-mut">Add to your digest:</span>
                      {digestSections.filter((sec) => sec.status !== 'ok' && sec.status !== 'empty').map((sec) => (
                        <button key={sec.id} type="button" title={sec.text}
                          onClick={() => flash(sec.text)}
                          className="kl-btn-press rounded-full border border-dashed border-line px-2.5 py-0.5 text-[11.5px] text-t2 hover:border-lst hover:text-text">
                          {sec.status === 'failed' || sec.status === 'timeout' ? `${sec.title} (retry)` : `+ ${sec.title}`}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Meeting Notes & Recorder */}
            <section className="glass-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 md:col-span-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Mic size={14} className={meetingStartedAt ? 'text-dng' : 'text-fil'} aria-hidden="true" />
                  <span className="text-[13.5px] font-semibold text-text">Meeting Notes & Recorder</span>
                  {meetingStartedAt && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-dng/40 bg-dng/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-dng tabular-nums">
                      <span className="size-1.5 animate-pulse rounded-full bg-dng" />
                      REC {formatElapsed(meetingElapsedMs)}
                    </span>
                  )}
                  {meetingExtracting && !meetingStartedAt && (
                    <span className="rounded-full bg-fil/15 px-2.5 py-0.5 font-mono text-[10.5px] text-fil">
                      Extracting action items…
                    </span>
                  )}
                </div>
                <p className="mt-1 mb-0 truncate text-[12px] text-mut">
                  {meetingErr ? (
                    <span className="text-dng">{meetingErr}</span>
                  ) : meetingMsg ? (
                    meetingMsg
                  ) : (
                    'Record meeting audio and auto-extract AI action items straight into your Tasks list.'
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {meetingStartedAt ? (
                  <button
                    type="button"
                    disabled={meetingBusy}
                    onClick={() => void handleStopMeeting()}
                    className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl border border-dng/40 bg-dng/15 px-3.5 py-1.5 text-[12.5px] font-medium text-dng hover:bg-dng/25 disabled:opacity-45"
                  >
                    <Square size={12} fill="currentColor" />
                    Stop & Extract Action Items
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={meetingBusy}
                    onClick={() => void handleStartMeeting()}
                    className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-45"
                  >
                    <Mic size={13} />
                    Start Recording
                  </button>
                )}
              </div>
            </section>
            <section className="glass-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-text">Calendar today</span>
                  {calConnected && calSource && (
                    <span className="rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10px] text-ok uppercase">{calSource}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {calSource !== 'google' && (
                    <button type="button" onClick={() => { play('tick'); setShowCalSetup((s) => !s) }}
                      className="kl-btn-press surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text">
                      {calSource === 'ical' ? 'Feed URL' : 'Sync .ics'}
                    </button>
                  )}
                  {calSource === 'google' ? (
                    <button type="button" onClick={() => { play('tick'); setAddingEvent((v) => !v) }}
                      className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] text-fil">
                      <Plus size={12} /> New event
                    </button>
                  ) : (
                    <button type="button" disabled={calConnecting} onClick={() => void connectGoogleCalendar()}
                      className="kl-btn-press surface-pill rounded-lg px-2.5 py-1 text-[12px] text-fil disabled:opacity-45">
                      {calConnecting ? 'Opening…' : 'Connect Google'}
                    </button>
                  )}
                </div>
              </div>

              {calNotice && (
                <div className="mb-3 rounded-xl border border-warn/35 bg-warn/10 px-3 py-2 text-[12px] text-t2">
                  {calNotice}
                </div>
              )}

              {showCalSetup && (
                <form className="mb-3 space-y-2 rounded-xl border border-subtle bg-inset p-3"
                  onSubmit={(e) => { e.preventDefault(); void syncIcalFeed() }}>
                  <div className="text-[11.5px] text-mut">
                    Paste any secret or public <span className="font-mono text-t2">.ics</span> calendar URL (Google, Outlook, Apple Calendar) — no API keys needed.
                  </div>
                  <div className="flex gap-2">
                    <input value={icalInput} onChange={(e) => setIcalInput(e.target.value)}
                      placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                      className="min-w-0 flex-1 rounded-lg border border-subtle bg-void px-2.5 py-1.5 font-mono text-[11.5px] text-text outline-none focus:border-lst" />
                    <button type="submit" disabled={calConnecting}
                      className="rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil disabled:opacity-45">
                      {icalInput.trim() ? 'Sync' : 'Clear'}
                    </button>
                  </div>
                </form>
              )}

              {calConnected && addingEvent && (
                <form
                  className="mb-3 space-y-2 rounded-xl border border-line bg-inset p-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!evSummary.trim() || !evWhen) return
                    const iso = new Date(evWhen).toISOString()
                    play('tick')
                    void kalki().post<{ ok?: boolean; error?: string }>('/api/calendar/create', {
                      summary: evSummary.trim(),
                      startTime: iso,
                      durationMins: evMins,
                    }).then((r) => {
                      if (r.ok && r.data?.ok) {
                        setEvSummary('')
                        setAddingEvent(false)
                        flash('Calendar event created')
                        void loadAll()
                      } else {
                        flash(r.data?.error || 'Could not create event')
                      }
                    })
                  }}
                >
                  <input value={evSummary} onChange={(e) => setEvSummary(e.target.value)} placeholder="Event title…"
                    className="w-full rounded-lg border border-line bg-void px-2.5 py-1.5 text-[12.5px] text-text outline-none focus:border-lst" />
                  <div className="flex items-center gap-2">
                    <input type="datetime-local" value={evWhen} onChange={(e) => setEvWhen(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-line bg-void px-2.5 py-1 text-[12px] text-text outline-none" />
                    <select value={evMins} onChange={(e) => setEvMins(Number(e.target.value))}
                      className="rounded-lg border border-line bg-void px-2 py-1 text-[12px] text-text outline-none">
                      <option value={30}>30m</option>
                      <option value={60}>1h</option>
                      <option value={90}>1.5h</option>
                    </select>
                    <button type="submit" disabled={!evSummary.trim()}
                      className="rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil disabled:opacity-40">Add</button>
                  </div>
                </form>
              )}
              {calConnected ? (
                events.length ? (
                  <div className="relative space-y-2.5 pl-4 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-[2px] before:rounded-full before:bg-line">
                    {events.map((ev, i) => (
                      <div key={ev.id || i} className="surface-soft relative rounded-xl px-3.5 py-2.5">
                        <span className="absolute -left-[14px] top-3.5 size-2 rounded-full bg-fil ring-2 ring-void" />
                        <div className="text-[13.5px] font-medium text-text">{ev.summary}</div>
                        <div className="mt-0.5 text-[12px] text-mut">{ev.when}{ev.location ? ` · ${ev.location}` : ''}</div>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-[13px] text-mut">Nothing scheduled for today.</p>
              ) : (
                <p className="text-[13px] text-mut">Calendar isn't connected yet. Click <span className="text-text font-medium">Sync .ics</span> to link any calendar with zero API keys, or configure Google OAuth.</p>
              )}
            </section>

            <section className="glass-card flex flex-col gap-4 p-5">
              {/* Focus & Pomodoro Control Panel */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Timer size={14} className="text-fil" aria-hidden="true" />
                    <span className="text-[13.5px] font-semibold text-text">Focus & Pomodoro</span>
                  </div>
                  <span className="font-mono text-[11px] text-mut">
                    {focusHistory?.todayMinutes ?? focus?.todayMinutes ?? 0}m today
                  </span>
                </div>

                {focus?.active ? (
                  <div className="space-y-3 rounded-xl border border-fil/30 bg-inset/80 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[30px] font-semibold leading-none tracking-tight text-text tabular-nums">
                          {formatCountdown(liveRemaining)}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-mut">
                          <span className="rounded-full bg-fil/15 px-2 py-0.5 font-mono text-[10px] uppercase text-fil">
                            {focus.mode === 'pomodoro'
                              ? `Pomodoro · C${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}`
                              : `${focus.minutes ?? 25}m Focus`}
                          </span>
                          {focus.paused && (
                            <span className="rounded-full bg-warn/15 px-2 py-0.5 font-mono text-[10px] uppercase text-warn">
                              Paused
                            </span>
                          )}
                          {focus.label && <span className="truncate text-t2">· {focus.label}</span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={focusBusy}
                          onClick={() => void handleTogglePauseFocus()}
                          className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] text-text hover:bg-overlay disabled:opacity-45"
                        >
                          {focus.paused ? <Play size={12} /> : <Pause size={12} />}
                          {focus.paused ? 'Resume' : 'Pause'}
                        </button>
                        <button
                          type="button"
                          disabled={focusBusy}
                          onClick={() => void handleExtendFocus()}
                          className="kl-btn-press surface-pill rounded-lg px-2.5 py-1.5 font-mono text-[11.5px] text-t2 hover:text-text disabled:opacity-45"
                        >
                          +5m
                        </button>
                        <button
                          type="button"
                          disabled={focusBusy}
                          onClick={() => void handleStopFocus()}
                          className="kl-btn-press inline-flex items-center gap-1 rounded-lg border border-dng/35 bg-dng/15 px-2.5 py-1.5 text-[12px] font-medium text-dng hover:bg-dng/25 disabled:opacity-45"
                        >
                          <Square size={11} fill="currentColor" />
                          Stop
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 rounded-xl border border-line bg-inset/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {([25, 50, 90] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              play('tick')
                              setPomodoroMode(false)
                              setFocusPreset(m)
                            }}
                            className={`rounded-lg px-2.5 py-1 font-mono text-[11.5px] transition-colors ${
                              !pomodoroMode && focusPreset === m
                                ? 'bg-fil font-medium text-on-fil'
                                : 'surface-pill text-t2 hover:text-text'
                            }`}
                          >
                            {m}m
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-pressed={pomodoroMode}
                        onClick={() => {
                          play('tick')
                          setPomodoroMode((v) => !v)
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] transition-colors ${
                          pomodoroMode
                            ? 'border border-fil/50 bg-fil/15 font-medium text-fil'
                            : 'surface-pill text-mut hover:text-t2'
                        }`}
                      >
                        <Flame size={12} />
                        Pomodoro 25/5
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        value={focusLabel}
                        onChange={(e) => setFocusLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            void handleStartFocus()
                          }
                        }}
                        placeholder="Session label (optional)…"
                        className="min-w-0 flex-1 rounded-lg border border-line bg-void px-2.5 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst"
                      />
                      <button
                        type="button"
                        disabled={focusBusy}
                        onClick={() => void handleStartFocus()}
                        className="kl-btn-press inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-45"
                      >
                        <Play size={12} />
                        {pomodoroMode ? 'Start 25/5' : `Start ${focusPreset}m`}
                      </button>
                    </div>
                  </div>
                )}

                {/* Recent Focus Sessions */}
                {focusHistory?.sessions && focusHistory.sessions.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-faint">
                      <span className="font-mono uppercase tracking-wider">Recent sessions</span>
                      <span className="font-mono">{focusHistory.periodMinutes ?? 0}m · 7d</span>
                    </div>
                    <div className="space-y-1">
                      {focusHistory.sessions.slice(0, 4).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-inset/50 px-2.5 py-1.5 text-[12px]"
                        >
                          <div className="min-w-0 flex-1 truncate text-t2">
                            {s.label || 'Focus session'}
                            <span className="ml-1.5 font-mono text-[10.5px] text-faint">
                              {formatSessionWhen(s.startedAt)}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px]">
                            <span className="text-mut">{Math.round(s.focusedMinutes ?? s.minutes)}m</span>
                            <span className={s.completed ? 'text-ok' : 'text-faint'}>
                              {s.completed ? 'Done' : 'Stopped'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Open Tasks */}
              <div className="rule-t pt-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[13.5px] font-semibold text-text">Open tasks</span>
                  <button
                    type="button"
                    onClick={() => { play('tick'); setTab('tasks') }}
                    className="text-[11.5px] text-fil hover:underline"
                  >
                    Manage all
                  </button>
                </div>
                {tasks.filter((t) => !t.done).length === 0 ? (
                  <p className="text-[13px] text-mut">No open tasks. Switch to Tasks to add something.</p>
                ) : (
                  <div className="space-y-2">
                    {tasks.filter((t) => !t.done).slice(0, 5).map((t) => (
                      <button key={t.id} type="button" onClick={() => void toggleTask(t.id)}
                        className="surface-soft flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-t2 hover:bg-overlay">
                        <span className="size-4 shrink-0 rounded border border-lst" />
                        <span className="truncate">{t.text}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {tab === 'notes' && (
          <div className="kl-content-in space-y-4">
            <div className="glass-card p-4">
              <textarea
                rows={3}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Write a note… Use #tags for quick grouping, or Markdown for formatting."
                className="w-full resize-none bg-transparent text-[13.5px] leading-6 text-text outline-none placeholder:text-faint"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[11.5px] text-faint">Supports #tags & Markdown</span>
                <button type="button" disabled={!newNote.trim()} onClick={() => void addNote()}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-35">
                  <Plus size={14} /> Save note
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line bg-inset px-3 py-1.5">
                <Search size={14} className="text-mut" />
                <input
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  placeholder="Search notes…"
                  className="w-full bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
                />
              </div>
              {tags.slice(0, 8).map((tg) => (
                <button key={tg} type="button" onClick={() => setNoteTag((cur) => (cur === tg ? '' : tg))}
                  className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    noteTag === tg ? 'bg-fil text-on-fil' : 'surface-pill text-mut hover:text-t2'
                  }`}>
                  #{tg}
                </button>
              ))}
              <button type="button" onClick={() => void exportNotes()}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12px] text-t2 hover:bg-overlay">
                <Download size={13} /> Export .md
              </button>
            </div>

            {deletedUndo && (
              <div className="flex items-center justify-between rounded-xl border border-line bg-raised px-4 py-2 text-[12.5px] text-t2">
                <span>Deleted note.</span>
                <button type="button" onClick={() => void restoreNote()} className="font-medium text-fil hover:underline">Undo delete</button>
              </div>
            )}

            <div className="space-y-3">
              {notes.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-mut">No notes match.</div>
              ) : notes.map((n) => (
                <div key={n.id} className="glass-card p-4">
                  {editingNote?.id === n.id ? (
                    <div>
                      <textarea
                        rows={4}
                        value={editingNote.text}
                        onChange={(e) => setEditingNote({ id: n.id, text: e.target.value })}
                        className="w-full resize-y rounded-lg border border-line bg-inset p-2.5 text-[13.5px] text-text outline-none focus:border-lst"
                      />
                      <div className="mt-2 flex justify-end gap-2">
                        <button type="button" onClick={() => setEditingNote(null)} className="surface-pill rounded-lg px-3 py-1 text-[12px] text-t2">Cancel</button>
                        <button type="button" onClick={() => void saveEditNote()} className="rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil">Save</button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-[13.5px] leading-6 text-t2"><Markdown text={n.text} /></div>
                      <div className="mt-3 flex items-center justify-between text-[11.5px] text-faint">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono">{n.date}</span>
                          {n.tags.map((tg) => (
                            <span key={tg} className="surface-pill rounded px-1.5 py-0.5 font-mono text-[10.5px] text-mut">#{tg}</span>
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <button type="button" aria-label="Edit note" onClick={() => setEditingNote({ id: n.id, text: n.text })}
                            className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text"><Edit3 size={13} /></button>
                          <button type="button" aria-label="Delete note" onClick={() => void deleteNote(n)}
                            className="rounded-md p-1 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={13} /></button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'tasks' && (
          <div className="kl-content-in space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); void quickAiAdd() }} className="glass-card flex flex-wrap items-center gap-2 p-3">
              <input
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                placeholder="Natural language quick add (e.g. 'Remind me tomorrow 6pm to push update high priority')…"
                className="min-w-[220px] flex-1 bg-transparent px-2 text-[12.5px] text-text outline-none placeholder:text-faint"
              />
              <button type="submit" disabled={!nlPrompt.trim()} className="rounded-lg bg-fil/15 px-3 py-1 text-[12px] font-medium text-fil disabled:opacity-40">
                Smart Add
              </button>
              <button type="button" onClick={() => void fetchSuggestions()} className="surface-pill rounded-lg px-3 py-1 text-[12px] text-t2 hover:text-text">
                Prioritize Plan
              </button>
            </form>

            {aiSuggestion && (
              <div className="glass-card flex items-start justify-between gap-3 border border-fil/30 p-3.5 text-[12.5px] text-t2">
                <Markdown text={aiSuggestion} />
                <button type="button" onClick={() => setAiSuggestion('')} className="text-mut hover:text-text"><X size={13} /></button>
              </div>
            )}

            <form onSubmit={(e) => { e.preventDefault(); void addTask() }} className="flex flex-wrap gap-2">
              <input
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add a task…"
                className="min-w-[200px] flex-1 rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text outline-none focus:border-lst"
              />
              <select value={newPriority} onChange={(e) => setNewPriority(e.target.value)} aria-label="Priority"
                className="rounded-xl border border-line bg-raised px-3 py-2 text-[12.5px] text-t2">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <input type="date" value={newDueAt} onChange={(e) => setNewDueAt(e.target.value)} aria-label="Due date"
                className="rounded-xl border border-line bg-inset px-3 py-2 text-[12px] text-t2 outline-none" />
              <button type="submit" disabled={!newTask.trim()}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-4 py-2 text-[13px] font-medium text-on-fil disabled:opacity-35">
                <Plus size={14} /> Add
              </button>
            </form>

            <div className="flex items-center justify-between text-[12px] text-mut">
              <span>{tasks.filter((t) => !t.done).length} active</span>
              <button type="button" onClick={() => setShowDoneTasks((v) => !v)} className="hover:text-t2">
                {showDoneTasks ? 'Hide completed' : 'Show completed'}
              </button>
            </div>

            <div className="surface-soft divide-subtle rounded-2xl">
              {tasks.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-mut">No tasks yet.</div>
              ) : tasks.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <button
                    type="button"
                    disabled={t.done}
                    onClick={() => void toggleTask(t.id)}
                    aria-label={t.done ? 'Completed' : 'Mark complete'}
                    className={`grid size-5 shrink-0 place-items-center rounded-md border ${
                      t.done ? 'border-ok/60 bg-ok/20 text-ok' : 'border-lst hover:border-fil'
                    }`}
                  >
                    {t.done && <Check size={12} />}
                  </button>
                  {editingTask?.id === t.id ? (
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <input value={editingTask.text} onChange={(e) => setEditingTask({ ...editingTask, text: e.target.value })}
                        className="min-w-[160px] flex-1 rounded-lg border border-line bg-inset px-2.5 py-1 text-[13px] text-text outline-none" />
                      <select value={editingTask.priority || 'medium'} onChange={(e) => setEditingTask({ ...editingTask, priority: e.target.value })}
                        className="rounded-lg border border-line bg-raised px-2 py-1 text-[12px] text-t2">
                        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                      </select>
                      <input type="date" value={editingTask.dueAt || ''} onChange={(e) => setEditingTask({ ...editingTask, dueAt: e.target.value })}
                        className="rounded-lg border border-line bg-inset px-2 py-1 text-[11.5px] text-t2" />
                      <button type="button" onClick={() => void saveEditTask()} className="rounded-lg bg-fil px-2.5 py-1 text-[11.5px] font-semibold text-on-fil">Save</button>
                      <button type="button" onClick={() => setEditingTask(null)} className="text-[11.5px] text-mut">Cancel</button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <span className={`block text-[13.5px] ${t.done ? 'text-faint line-through' : 'text-text'}`}>{t.text}</span>
                        <div className="flex items-center gap-2 text-[11px] text-faint">
                          {t.priority && (
                            <span className={`font-mono uppercase ${t.priority === 'high' ? 'text-warn' : 'text-mut'}`}>{t.priority}</span>
                          )}
                          {t.dueAt && <span>Due {t.dueAt}</span>}
                        </div>
                      </div>
                      <button type="button" aria-label="Edit task" onClick={() => setEditingTask(t)}
                        className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text">
                        <Edit3 size={13} />
                      </button>
                      <button type="button" aria-label="Delete task" onClick={() => void deleteTask(t.id)}
                        className="rounded-md p-1 text-mut hover:bg-dng/15 hover:text-dng">
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'reminders' && (
          <div className="kl-content-in space-y-5">
            <form onSubmit={(e) => { e.preventDefault(); void addReminder() }} className="glass-card space-y-3 p-4">
              <div className="grid gap-3 md:grid-cols-[1fr_180px_140px]">
                <input
                  value={remText}
                  onChange={(e) => setRemText(e.target.value)}
                  placeholder="Remind me to…"
                  className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text outline-none focus:border-lst"
                />
                <input
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  placeholder="in 30 minutes / 18:00"
                  className="rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-text outline-none focus:border-lst"
                />
                <select
                  value={remRepeat}
                  onChange={(e) => setRemRepeat(e.target.value)}
                  aria-label="Repeat"
                  className="rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-t2 outline-none"
                >
                  <option value="">Once</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[['In 10 min', 10], ['In 30 min', 30], ['In 1 hour', 60]].map(([lbl, mins]) => (
                    <button key={String(lbl)} type="button" onClick={() => setRemDue(formatMinutesFromNow(Number(mins)))}
                      className="surface-pill rounded-lg px-2.5 py-1 text-[12px] text-t2">
                      <Clock size={11} className="mr-1 inline" />{lbl}
                    </button>
                  ))}
                </div>
                <button type="submit" disabled={!remText.trim() || !remDue.trim()}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-35">
                  <Plus size={14} /> Set reminder
                </button>
              </div>
            </form>

            <div className="surface-soft divide-subtle rounded-2xl">
              {reminders.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-mut">No upcoming reminders.</div>
              ) : reminders.map((r) => (
                <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <BellRing size={15} className="shrink-0 text-fil" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] text-text">{r.text}</div>
                    <div className="text-[11.5px] text-mut">{r.due}{r.repeat ? ` · repeats ${r.repeat}` : ''}</div>
                  </div>
                  <button type="button" onClick={() => void kalki().post('/api/reminders/snooze', { id: r.id, minutes: 10 }).then(loadAll)}
                    className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-t2">+10m</button>
                  <button type="button" aria-label="Delete reminder"
                    onClick={() => void kalki().post('/api/reminders/delete', { id: r.id }).then(loadAll)}
                    className="rounded-md p-1 text-mut hover:bg-dng/15 hover:text-dng"><X size={14} /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Daily Utilities: Collapsible Quick Send & Saver drawer */}
        <section className="glass-card mt-6 overflow-hidden">
          <button
            type="button"
            aria-expanded={utilsOpen}
            onClick={() => { play('tick'); setUtilsOpen((v) => !v) }}
            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-raised/60"
          >
            <div className="flex items-center gap-2.5">
              <Send size={14} className="text-fil" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-t2">Quick Send & Saver</span>
              <span className="text-[12px] text-mut">WhatsApp quick message & YouTube media saver</span>
            </div>
            {utilsOpen ? <ChevronUp size={15} className="text-mut" /> : <ChevronDown size={15} className="text-mut" />}
          </button>

          {utilsOpen && (
            <div className="rule-t grid gap-4 p-5 md:grid-cols-2">
              {/* WhatsApp Quick Send */}
              <div className="space-y-2.5 rounded-xl border border-line bg-inset/60 p-4">
                <div className="flex items-center gap-2">
                  <MessageCircle size={14} className="text-ok" aria-hidden="true" />
                  <span className="text-[13px] font-medium text-text">WhatsApp Quick Send</span>
                </div>
                <input
                  value={waTo}
                  onChange={(e) => { setWaTo(e.target.value); setWaConfirming(false) }}
                  placeholder="Contact name or +country phone (e.g. +9198…)"
                  className="w-full rounded-lg border border-line bg-void px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst"
                />
                <textarea
                  rows={2}
                  value={waMessage}
                  onChange={(e) => { setWaMessage(e.target.value); setWaConfirming(false) }}
                  placeholder="Message text…"
                  className="w-full resize-none rounded-lg border border-line bg-void px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst"
                />
                {waConfirming ? (
                  <div className="space-y-2 rounded-lg border border-warn/35 bg-warn/10 p-2.5 text-[12px]">
                    <div className="font-medium text-text">Confirm WhatsApp send</div>
                    <div className="text-t2">
                      <span className="font-mono text-[11px] text-mut">To:</span> {waTo.trim()}
                    </div>
                    <div className="line-clamp-2 text-t2">
                      <span className="font-mono text-[11px] text-mut">Msg:</span> {waMessage.trim()}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={waBusy}
                        onClick={() => setWaConfirming(false)}
                        className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-t2"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={waBusy}
                        onClick={() => void handleSendWhatsApp()}
                        className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-3 py-1 text-[11.5px] font-medium text-on-fil disabled:opacity-45"
                      >
                        <Send size={11} />
                        {waBusy ? 'Sending…' : 'Confirm & Send'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-faint">Uses WhatsApp Web with preview</span>
                    <button
                      type="button"
                      disabled={!waTo.trim() || !waMessage.trim() || waBusy}
                      onClick={() => { play('tick'); setWaResult(null); setWaConfirming(true) }}
                      className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                    >
                      <Send size={12} /> Preview Send
                    </button>
                  </div>
                )}
                {waResult && (
                  <div className={`text-[12px] ${waResult.ok ? 'text-ok' : 'text-dng'}`}>
                    {waResult.text}
                  </div>
                )}
              </div>

              {/* YouTube Media Saver */}
              <div className="space-y-2.5 rounded-xl border border-line bg-inset/60 p-4">
                <div className="flex items-center gap-2">
                  <Video size={14} className="text-fil" aria-hidden="true" />
                  <span className="text-[13px] font-medium text-text">YouTube Media Saver</span>
                </div>
                <input
                  value={ytdlUrl}
                  onChange={(e) => setYtdlUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleDownloadMedia()
                    }
                  }}
                  placeholder="Paste YouTube or video URL…"
                  className="w-full rounded-lg border border-line bg-void px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => { play('tick'); setYtdlAudio(false) }}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] ${
                        !ytdlAudio ? 'bg-fil font-medium text-on-fil' : 'surface-pill text-t2'
                      }`}
                    >
                      Video
                    </button>
                    <button
                      type="button"
                      onClick={() => { play('tick'); setYtdlAudio(true) }}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] ${
                        ytdlAudio ? 'bg-fil font-medium text-on-fil' : 'surface-pill text-t2'
                      }`}
                    >
                      Audio (MP3)
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={!ytdlUrl.trim() || ytdlBusy}
                    onClick={() => void handleDownloadMedia()}
                    className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40"
                  >
                    <Download size={12} />
                    {ytdlBusy ? 'Downloading…' : 'Save Media'}
                  </button>
                </div>
                {ytdlResult && (
                  <div className={`break-all text-[12px] ${ytdlResult.ok ? 'text-ok' : 'text-dng'}`}>
                    {ytdlResult.text}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
