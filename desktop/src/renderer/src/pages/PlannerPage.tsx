/**
 * Unified Planner: Today (Calendar & Focus), Notes (markdown + tags + search + export),
 * Tasks (checklist), and Reminders (quick presets + repeat + snooze).
 */
import { useCallback, useEffect, useState } from 'react'
import {
  BellRing, CalendarDays, Check, Clock, Download, Edit3, FileText, ListTodo,
  Plus, RefreshCw, Search, Trash2, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { Markdown } from '@/components/Markdown'

export type PlannerTab = 'today' | 'notes' | 'tasks' | 'reminders'

interface NoteItem { id: number; text: string; tags: string[]; ts: number; date: string }
interface TaskItem { id: number; text: string; done: boolean; created?: string; dueAt?: string; priority?: string; category?: string }
interface ReminderItem { id: number; text: string; due: string; due_ts?: number; repeat?: string }
interface CalEvent { id: string; summary: string; when: string; location?: string }

function formatMinutesFromNow(mins: number): string {
  const d = new Date(Date.now() + mins * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function PlannerPage({ initialTab = 'today' }: { initialTab?: PlannerTab }) {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const [tab, setTab] = useState<PlannerTab>(initialTab)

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
  const [remDue, setRemDue] = useState('in 30 minutes')
  const [remRepeat, setRemRepeat] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const flash = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 2200)
  }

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
            <button type="button" onClick={() => { play('tick'); void loadAll() }}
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
            <section className="glass-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Calendar today</span>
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

            <section className="glass-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Focus & Open tasks</span>
                <button
                  type="button"
                  onClick={() => void kalki().post(status?.focus?.active ? '/api/focus/stop' : '/api/focus/start', status?.focus?.active ? {} : { minutes: 25 })}
                  className="kl-btn-press rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil"
                >
                  {status?.focus?.active ? 'Stop focus' : 'Start 25m focus'}
                </button>
              </div>
              {tasks.filter((t) => !t.done).length === 0 ? (
                <p className="text-[13px] text-mut">No open tasks. Switch to Tasks to add something.</p>
              ) : (
                <div className="space-y-2">
                  {tasks.filter((t) => !t.done).slice(0, 6).map((t) => (
                    <button key={t.id} type="button" onClick={() => void toggleTask(t.id)}
                      className="surface-soft flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-t2 hover:bg-overlay">
                      <span className="size-4 rounded border border-lst" />
                      <span className="truncate">{t.text}</span>
                    </button>
                  ))}
                </div>
              )}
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
      </div>
    </div>
  )
}
