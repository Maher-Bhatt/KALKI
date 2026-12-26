import { uiText } from '@/lib/uiText'
import { attempt, confirmed, requestSequence } from '../../../shared/deskRequests'
/**
 * Unified Planner: Today (Smart Digest, Meeting Recorder, Calendar, Focus & Pomodoro),
 * Notes (markdown + tags + search + export), Tasks (checklist), Reminders,
 * and Quick Send & Saver utilities (WhatsApp + Media Saver).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BellRing, CalendarDays, FileText, ListTodo, RefreshCw } from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import { computeFocusRemainingSec, useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { NotesTabPanel } from '@/components/planner/NotesTabPanel'
import { QuickUtilitiesDrawer } from '@/components/planner/QuickUtilitiesDrawer'
import { RemindersTabPanel, TasksTabPanel } from '@/components/planner/TasksRemindersTabs'
import { TodayTabPanel } from '@/components/planner/TodayTabPanel'
import {
  BRIEFING_SECTION_META, type BriefingPayload, type BriefingSection, type CalEvent, type FocusHistoryPayload,
  MEETING_EVENT, type NoteItem, type PlannerTab, readMeetingStartedAt,
  type ReminderItem, type TaskItem, writeMeetingStartedAt,
} from '@/components/planner/plannerShared'

export type { PlannerTab }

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

  const reads = useRef(requestSequence())
  const [readIssue, setReadIssue] = useState('')
  const [writeIssue, setWriteIssue] = useState('')
  const [revision, setRevision] = useState(0)
  const pending = useRef(new Set<string>())
  const saveItem = async (path: string, body: {id?:number|string; [key:string]:unknown}) => {
    const key = path + '/' + (body.id ?? '')
    if (pending.current.has(key)) return null
    pending.current.add(key)
    setWriteIssue('')
    try {
      const r = await attempt(kalki().post<{ok?:boolean;error?:string;deleted?:NoteItem}>(path,body))
      if (!confirmed(r)) {
        setWriteIssue(r.data?.error || 'Could not confirm this change. Refresh before trying again.')
        return null
      }
      reads.current.cancel()
      setRevision(n => n + 1)
      return r.data
    } finally { pending.current.delete(key) }
  }
  const lastNoteFilter = useRef('')
  const loadAll = useCallback(async () => {
    const current = reads.current.begin()
    if (!ready) return
    const [tRes, rRes, nRes, tgRes, cRes] = await Promise.all([
      attempt(kalki().post<{ tasks?: TaskItem[] }>('/api/tasks/list', { all: showDoneTasks })),
      attempt(kalki().post<{ reminders?: ReminderItem[] }>('/api/reminders/list', {})),
      noteQuery.trim() || noteTag
        ? attempt(kalki().post<{ notes?: NoteItem[] }>('/api/notes/search', { q: noteQuery.trim(), tag: noteTag }))
        : attempt(kalki().post<{ notes?: NoteItem[] }>('/api/notes/list', { n: 50 })),
      attempt(kalki().post<{ tags?: string[] }>('/api/notes/tags', {})),
      attempt(kalki().post<{ connected?: boolean; source?: 'google' | 'ical' | null; icalUrl?: string; events?: CalEvent[] }>('/api/calendar/today', {})),
    ])
    if (!current()) return
    const valid = (r: { ok: boolean; data?: unknown }) =>
      r.ok && !!r.data && (r.data as { ok?: boolean }).ok !== false && !(r.data as { error?: string }).error
    const failed = [(!valid(tRes) || !Array.isArray(tRes.data?.tasks)) && 'tasks',
      (!valid(rRes) || !Array.isArray(rRes.data?.reminders)) && 'reminders',
      (!valid(nRes) || !Array.isArray(nRes.data?.notes)) && 'notes',
      (!valid(tgRes) || !Array.isArray(tgRes.data?.tags)) && 'tags',
      (!valid(cRes) || typeof cRes.data?.connected !== 'boolean') && 'calendar'].filter(Boolean)
    setReadIssue(failed.length ? 'Could not refresh ' + failed.join(', ') + '. Previously loaded data may be out of date.' : '')
    if (failed.includes('notes') && lastNoteFilter.current !== JSON.stringify([noteQuery, noteTag])) { setNotes([]); lastNoteFilter.current = '' }
    if (!failed.includes('tasks') && tRes.ok && Array.isArray(tRes.data?.tasks)) setTasks(tRes.data.tasks)
    if (!failed.includes('reminders') && rRes.ok && Array.isArray(rRes.data?.reminders)) setReminders(rRes.data.reminders)
    if (!failed.includes('notes') && nRes.ok && Array.isArray(nRes.data?.notes)) {
      lastNoteFilter.current = JSON.stringify([noteQuery, noteTag])
      setNotes(nRes.data.notes)
    }
    if (!failed.includes('tags') && tgRes.ok && Array.isArray(tgRes.data?.tags)) setTags(tgRes.data.tags)
    if (!failed.includes('calendar') && cRes.ok && cRes.data) {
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

  const conversationSeq = status?.conversationSeq
  useEffect(() => {
    const timer = setTimeout(loadAll, noteQuery.trim() ? 180 : 0)
    window.addEventListener('focus',loadAll)
    return () => {
      clearTimeout(timer)
      reads.current.cancel()
      window.removeEventListener('focus',loadAll)
    }
  }, [loadAll, revision, conversationSeq])

  const addTask = async () => {
    if (!newTask.trim()) return
    play('tick')
    const r = await saveItem('/api/tasks/add', {
      text: newTask.trim(),
      priority: newPriority,
      dueAt: newDueAt.trim(),
    })
    if (r) {
      setNewTask(v => v === newTask ? '' : v)
      setNewDueAt(v => v === newDueAt ? '' : v)
    }
  }

  const saveEditTask = async () => {
    if (!editingTask || !editingTask.text.trim()) return
    play('tick')
    const r = await saveItem('/api/tasks/update', {
      id: editingTask.id,
      text: editingTask.text.trim(),
      priority: editingTask.priority || 'medium',
      dueAt: editingTask.dueAt || '',
    })
    if (r) {
      setEditingTask(null)
      flash('Task updated')
    }
  }

  const quickAiAdd = async () => {
    if (!nlPrompt.trim()) return
    play('tick')
    const r = await kalki().post<{ ok?: boolean; kind?: string }>('/api/planner/parse_ai', { text: nlPrompt.trim() })
    if (r.ok && r.data?.ok) {
      setNlPrompt('')
      setRevision(n => n + 1)
      flash(`Added ${r.data.kind || 'item'} from natural language`)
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
    const done = !tasks.find(t => t.id === id)?.done
    if (await saveItem('/api/tasks/update', { id, done })) flash(done ? 'Task complete' : 'Task reopened')
  }

  const deleteTask = async (id: number) => {
    play('tick')
    if (await saveItem('/api/tasks/delete', { id })) flash('Task removed')
  }

  const addNote = async () => {
    if (!newNote.trim()) return
    play('tick')
    const r = await saveItem('/api/notes/add', { text: newNote.trim() })
    if (r) {
      setNewNote(v => v === newNote ? '' : v)
      flash('Note saved')
    }
  }

  const saveEditNote = async () => {
    if (!editingNote || !editingNote.text.trim()) return
    play('tick')
    const r = await saveItem('/api/notes/update', { id: editingNote.id, text: editingNote.text.trim() })
    if (r) {
      setEditingNote(null)
      flash('Note updated')
    }
  }

  const deleteNote = async (n: NoteItem) => {
    play('tick')
    const r = await saveItem('/api/notes/delete', { id: n.id })
    if (r) {
      setDeletedUndo(r.deleted ?? n)
    }
  }

  const restoreNote = async () => {
    if (!deletedUndo) return
    play('tick')
    const r = await saveItem('/api/notes/restore', { note: deletedUndo })
    if (r) {
      setDeletedUndo(null)
      flash('Note restored')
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
      ? await saveItem('/api/tasks/add', { text, priority: 'medium', dueAt: '' })
      : capKind === 'note'
        ? await saveItem('/api/notes/add', { text })
        : await saveItem('/api/reminders/add', { text, due: capWhen.trim(), repeat: '' })
    setCapBusy(false)
    if (r) {
      setCapText(v => v === capText ? '' : v)
      flash(capKind === 'task' ? 'Task added' : capKind === 'note' ? 'Note saved' : 'Reminder set')
    }
  }

  const addReminder = async () => {
    if (!remText.trim() || !remDue.trim()) return
    play('tick')
    const r = await saveItem('/api/reminders/add', {text:remText.trim(),due:remDue.trim(),repeat:remRepeat})
    if (r) {
      setRemText(value => value === remText ? '' : value)
      setRemRepeat('')
      flash('Reminder set')
    }
  }

  const TABS: Array<[PlannerTab, string, typeof CalendarDays]> = [
    ['today', 'Today', CalendarDays],
    ['notes', `${uiText('Notes')} (${notes.length})`, FileText],
    ['tasks', `${uiText('Tasks')} (${tasks.filter((t) => !t.done).length})`, ListTodo],
    ['reminders', `${uiText('Reminders')} (${reminders.length})`, BellRing],
  ]

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8">
        {(writeIssue || readIssue) && <div role="alert" className="mb-4 flex justify-between gap-4 rounded-xl border border-warn/30 p-3 text-sm text-warn">
          {writeIssue || readIssue}
          <button type="button" onClick={() => { setWriteIssue(''); void loadAll() }}>Refresh</button>
        </div>}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">Planner</h1>
            <p className="mt-1 text-[13px] text-mut">{tasks.filter(t => !t.done).length} open tasks · {reminders.length} reminders · {events.length} calendar events today</p>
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
              {uiText(label)}
              {tab === id && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-fil" />}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          <TodayTabPanel
            capKind={capKind} setCapKind={setCapKind} capText={capText} setCapText={setCapText}
            capWhen={capWhen} setCapWhen={setCapWhen} capBusy={capBusy} capture={capture}
            briefing={briefing} briefingLoading={briefingLoading} briefingError={briefingError}
            speakingBriefing={speakingBriefing} prefs={prefs} digestSections={digestSections}
            loadBriefing={loadBriefing} handleSpeakBriefing={handleSpeakBriefing} flash={flash}
            meetingStartedAt={meetingStartedAt} meetingElapsedMs={meetingElapsedMs}
            meetingBusy={meetingBusy} meetingExtracting={meetingExtracting}
            meetingMsg={meetingMsg} meetingErr={meetingErr}
            handleStartMeeting={handleStartMeeting} handleStopMeeting={handleStopMeeting}
            calConnected={calConnected} calSource={calSource} showCalSetup={showCalSetup}
            setShowCalSetup={setShowCalSetup} addingEvent={addingEvent} setAddingEvent={setAddingEvent}
            calConnecting={calConnecting} connectGoogleCalendar={connectGoogleCalendar}
            calNotice={calNotice} icalInput={icalInput} setIcalInput={setIcalInput}
            syncIcalFeed={syncIcalFeed} evSummary={evSummary} setEvSummary={setEvSummary}
            evWhen={evWhen} setEvWhen={setEvWhen} evMins={evMins} setEvMins={setEvMins}
            events={events} loadAll={loadAll} focus={status?.focus} focusHistory={focusHistory}
            liveRemaining={liveRemaining} focusBusy={focusBusy} focusPreset={focusPreset}
            setFocusPreset={setFocusPreset} pomodoroMode={pomodoroMode} setPomodoroMode={setPomodoroMode}
            focusLabel={focusLabel} setFocusLabel={setFocusLabel}
            handleTogglePauseFocus={handleTogglePauseFocus} handleExtendFocus={handleExtendFocus}
            handleStopFocus={handleStopFocus} handleStartFocus={handleStartFocus}
            tasks={tasks} setTab={setTab} toggleTask={toggleTask}
          />
        )}

        {tab === 'notes' && (
          <NotesTabPanel
            newNote={newNote} setNewNote={setNewNote} addNote={addNote}
            noteQuery={noteQuery} setNoteQuery={setNoteQuery} tags={tags}
            noteTag={noteTag} setNoteTag={setNoteTag} exportNotes={exportNotes}
            deletedUndo={deletedUndo} restoreNote={restoreNote} notes={notes}
            editingNote={editingNote} setEditingNote={setEditingNote}
            saveEditNote={saveEditNote} deleteNote={deleteNote}
          />
        )}

        {tab === 'tasks' && (
          <TasksTabPanel
            nlPrompt={nlPrompt} setNlPrompt={setNlPrompt} quickAiAdd={quickAiAdd}
            fetchSuggestions={fetchSuggestions} aiSuggestion={aiSuggestion} setAiSuggestion={setAiSuggestion}
            newTask={newTask} setNewTask={setNewTask} newPriority={newPriority} setNewPriority={setNewPriority}
            newDueAt={newDueAt} setNewDueAt={setNewDueAt} addTask={addTask}
            tasks={tasks} showDoneTasks={showDoneTasks} setShowDoneTasks={setShowDoneTasks}
            toggleTask={toggleTask} editingTask={editingTask} setEditingTask={setEditingTask}
            saveEditTask={saveEditTask} deleteTask={deleteTask}
          />
        )}

        {tab === 'reminders' && (
          <RemindersTabPanel
            remText={remText} setRemText={setRemText} remDue={remDue} setRemDue={setRemDue}
            remRepeat={remRepeat} setRemRepeat={setRemRepeat} addReminder={addReminder}
            reminders={reminders} loadAll={loadAll}
          />
        )}

        <QuickUtilitiesDrawer />
      </div>
    </div>
  )
}
