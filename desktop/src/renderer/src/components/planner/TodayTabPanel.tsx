/**
 * Planner Today view: Quick capture, Smart Digest, Meeting recorder, Calendar, Focus/Pomodoro, and Open Tasks.
 */
import { BellRing, FileText, Flame, ListTodo, Mic, Pause, Play, Plus, RefreshCw, Sparkles, Square, Timer, Volume2, VolumeX } from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import type { Status } from '@/state/store'
import { play } from '@/audio/sfx'
import {
  type BriefingPayload, type BriefingSection, type CalEvent, type FocusHistoryPayload,
  formatCountdown, formatElapsed, formatSessionWhen, type PlannerTab, type TaskItem,
} from './plannerShared'

export function TodayTabPanel(p: {
  capKind: 'task' | 'note' | 'reminder'
  setCapKind: (k: 'task' | 'note' | 'reminder') => void
  capText: string
  setCapText: (t: string) => void
  capWhen: string
  setCapWhen: (w: string) => void
  capBusy: boolean
  capture: () => Promise<void>
  briefing: BriefingPayload | null
  briefingLoading: boolean
  briefingError: string
  speakingBriefing: boolean
  prefs: Prefs | null
  digestSections: BriefingSection[]
  loadBriefing: () => Promise<void>
  handleSpeakBriefing: () => Promise<void>
  flash: (msg: string) => void
  meetingStartedAt: number | null
  meetingElapsedMs: number
  meetingBusy: boolean
  meetingExtracting: boolean
  meetingMsg: string
  meetingErr: string
  handleStartMeeting: () => Promise<void>
  handleStopMeeting: () => Promise<void>
  calConnected: boolean
  calSource: 'google' | 'ical' | null
  showCalSetup: boolean
  setShowCalSetup: React.Dispatch<React.SetStateAction<boolean>>
  addingEvent: boolean
  setAddingEvent: React.Dispatch<React.SetStateAction<boolean>>
  calConnecting: boolean
  connectGoogleCalendar: () => Promise<void>
  calNotice: string
  icalInput: string
  setIcalInput: (v: string) => void
  syncIcalFeed: () => Promise<void>
  evSummary: string
  setEvSummary: (v: string) => void
  evWhen: string
  setEvWhen: (v: string) => void
  evMins: number
  setEvMins: (m: number) => void
  events: CalEvent[]
  loadAll: () => Promise<void>
  focus: Status['focus']
  focusHistory: FocusHistoryPayload | null
  liveRemaining: number
  focusBusy: boolean
  focusPreset: 25 | 50 | 90
  setFocusPreset: (m: 25 | 50 | 90) => void
  pomodoroMode: boolean
  setPomodoroMode: React.Dispatch<React.SetStateAction<boolean>>
  focusLabel: string
  setFocusLabel: (v: string) => void
  handleTogglePauseFocus: () => Promise<void>
  handleExtendFocus: () => Promise<void>
  handleStopFocus: () => Promise<void>
  handleStartFocus: () => Promise<void>
  tasks: TaskItem[]
  setTab: (t: PlannerTab) => void
  toggleTask: (id: number) => Promise<void>
}) {
  const {
    capKind, setCapKind, capText, setCapText, capWhen, setCapWhen, capBusy, capture,
    briefing, briefingLoading, briefingError, speakingBriefing, prefs, digestSections,
    loadBriefing, handleSpeakBriefing, flash, meetingStartedAt, meetingElapsedMs,
    meetingBusy, meetingExtracting, meetingMsg, meetingErr, handleStartMeeting,
    handleStopMeeting, calConnected, calSource, showCalSetup, setShowCalSetup,
    addingEvent, setAddingEvent, calConnecting, connectGoogleCalendar, calNotice,
    icalInput, setIcalInput, syncIcalFeed, evSummary, setEvSummary, evWhen, setEvWhen,
    evMins, setEvMins, events, loadAll, focus, focusHistory, liveRemaining, focusBusy,
    focusPreset, setFocusPreset, pomodoroMode, setPomodoroMode, focusLabel, setFocusLabel,
    handleTogglePauseFocus, handleExtendFocus, handleStopFocus, handleStartFocus,
    tasks, setTab, toggleTask,
  } = p

  return (
    <div className="kl-content-in grid gap-4 md:grid-cols-2">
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

      <section className="glass-card p-5 md:col-span-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-fil" aria-hidden="true" />
            <span className="text-[13.5px] font-semibold text-text">Today Smart Digest</span>
            {briefing?.generatedAt && (
              <span className="font-mono text-[10.5px] text-faint">· {briefing.generatedAt.slice(11, 16)}</span>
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
          <div className="rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-[12.5px] text-t2">{briefingError}</div>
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
                  <button key={sec.id} type="button" title={sec.text} onClick={() => flash(sec.text)}
                    className="kl-btn-press rounded-full border border-dashed border-line px-2.5 py-0.5 text-[11.5px] text-t2 hover:border-lst hover:text-text">
                    {sec.status === 'failed' || sec.status === 'timeout' ? `${sec.title} (retry)` : `+ ${sec.title}`}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>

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
              <span className="rounded-full bg-fil/15 px-2.5 py-0.5 font-mono text-[10.5px] text-fil">Extracting action items…</span>
            )}
          </div>
          <p className="mt-1 mb-0 truncate text-[12px] text-mut">
            {meetingErr ? <span className="text-dng">{meetingErr}</span>
              : meetingMsg || 'Record meeting audio and auto-extract AI action items straight into your Tasks list.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {meetingStartedAt ? (
            <button type="button" disabled={meetingBusy} onClick={() => void handleStopMeeting()}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl border border-dng/40 bg-dng/15 px-3.5 py-1.5 text-[12.5px] font-medium text-dng hover:bg-dng/25 disabled:opacity-45">
              <Square size={12} fill="currentColor" /> Stop & Extract Action Items
            </button>
          ) : (
            <button type="button" disabled={meetingBusy} onClick={() => void handleStartMeeting()}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-45">
              <Mic size={13} /> Start Recording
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

        {calNotice && <div className="mb-3 rounded-xl border border-warn/35 bg-warn/10 px-3 py-2 text-[12px] text-t2">{calNotice}</div>}

        {showCalSetup && (
          <form className="mb-3 space-y-2 rounded-xl border border-subtle bg-inset p-3" onSubmit={(e) => { e.preventDefault(); void syncIcalFeed() }}>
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
          <form className="mb-3 space-y-2 rounded-xl border border-line bg-inset p-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!evSummary.trim() || !evWhen) return
              const iso = new Date(evWhen).toISOString()
              play('tick')
              void kalki().post<{ ok?: boolean; error?: string }>('/api/calendar/create', {
                summary: evSummary.trim(), startTime: iso, durationMins: evMins,
              }).then((r) => {
                if (r.ok && r.data?.ok) {
                  setEvSummary(''); setAddingEvent(false); flash('Calendar event created'); void loadAll()
                } else {
                  flash(r.data?.error || 'Could not create event')
                }
              })
            }}>
            <input value={evSummary} onChange={(e) => setEvSummary(e.target.value)} placeholder="Event title…"
              className="w-full rounded-lg border border-line bg-void px-2.5 py-1.5 text-[12.5px] text-text outline-none focus:border-lst" />
            <div className="flex items-center gap-2">
              <input type="datetime-local" value={evWhen} onChange={(e) => setEvWhen(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-line bg-void px-2.5 py-1 text-[12px] text-text outline-none" />
              <select value={evMins} onChange={(e) => setEvMins(Number(e.target.value))}
                className="rounded-lg border border-line bg-void px-2 py-1 text-[12px] text-text outline-none">
                <option value={30}>30m</option><option value={60}>1h</option><option value={90}>1.5h</option>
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
          <p className="text-[13px] text-mut">Calendar isn&apos;t connected yet. Click <span className="font-medium text-text">Sync .ics</span> to link any calendar with zero API keys, or configure Google OAuth.</p>
        )}
      </section>

      <section className="glass-card flex flex-col gap-4 p-5">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer size={14} className="text-fil" aria-hidden="true" />
              <span className="text-[13.5px] font-semibold text-text">Focus & Pomodoro</span>
            </div>
            <span className="font-mono text-[11px] text-mut">{focusHistory?.todayMinutes ?? focus?.todayMinutes ?? 0}m today</span>
          </div>

          {focus?.active ? (
            <div className="space-y-3 rounded-xl border border-fil/30 bg-inset/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[30px] font-semibold leading-none tracking-tight text-text tabular-nums">{formatCountdown(liveRemaining)}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-mut">
                    <span className="rounded-full bg-fil/15 px-2 py-0.5 font-mono text-[10px] uppercase text-fil">
                      {focus.mode === 'pomodoro' ? `Pomodoro · C${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}` : `${focus.minutes ?? 25}m Focus`}
                    </span>
                    {focus.paused && <span className="rounded-full bg-warn/15 px-2 py-0.5 font-mono text-[10px] uppercase text-warn">Paused</span>}
                    {focus.label && <span className="truncate text-t2">· {focus.label}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" disabled={focusBusy} onClick={() => void handleTogglePauseFocus()}
                    className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] text-text hover:bg-overlay disabled:opacity-45">
                    {focus.paused ? <Play size={12} /> : <Pause size={12} />} {focus.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" disabled={focusBusy} onClick={() => void handleExtendFocus()}
                    className="kl-btn-press surface-pill rounded-lg px-2.5 py-1.5 font-mono text-[11.5px] text-t2 hover:text-text disabled:opacity-45">+5m</button>
                  <button type="button" disabled={focusBusy} onClick={() => void handleStopFocus()}
                    className="kl-btn-press inline-flex items-center gap-1 rounded-lg border border-dng/35 bg-dng/15 px-2.5 py-1.5 text-[12px] font-medium text-dng hover:bg-dng/25 disabled:opacity-45">
                    <Square size={11} fill="currentColor" /> Stop
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-xl border border-line bg-inset/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {([25, 50, 90] as const).map((m) => (
                    <button key={m} type="button" onClick={() => { play('tick'); setPomodoroMode(false); setFocusPreset(m) }}
                      className={`rounded-lg px-2.5 py-1 font-mono text-[11.5px] transition-colors ${!pomodoroMode && focusPreset === m ? 'bg-fil font-medium text-on-fil' : 'surface-pill text-t2 hover:text-text'}`}>
                      {m}m
                    </button>
                  ))}
                </div>
                <button type="button" aria-pressed={pomodoroMode} onClick={() => { play('tick'); setPomodoroMode((v) => !v) }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] transition-colors ${pomodoroMode ? 'border border-fil/50 bg-fil/15 font-medium text-fil' : 'surface-pill text-mut hover:text-t2'}`}>
                  <Flame size={12} /> Pomodoro 25/5
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input value={focusLabel} onChange={(e) => setFocusLabel(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handleStartFocus() } }}
                  placeholder="Session label (optional)…"
                  className="min-w-0 flex-1 rounded-lg border border-line bg-void px-2.5 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst" />
                <button type="button" disabled={focusBusy} onClick={() => void handleStartFocus()}
                  className="kl-btn-press inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-45">
                  <Play size={12} /> {pomodoroMode ? 'Start 25/5' : `Start ${focusPreset}m`}
                </button>
              </div>
            </div>
          )}

          {focusHistory?.sessions && focusHistory.sessions.length > 0 && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-faint">
                <span className="font-mono uppercase tracking-wider">Recent sessions</span>
                <span className="font-mono">{focusHistory.periodMinutes ?? 0}m · 7d</span>
              </div>
              <div className="space-y-1">
                {focusHistory.sessions.slice(0, 4).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-inset/50 px-2.5 py-1.5 text-[12px]">
                    <div className="min-w-0 flex-1 truncate text-t2">
                      {s.label || 'Focus session'}
                      <span className="ml-1.5 font-mono text-[10.5px] text-faint">{formatSessionWhen(s.startedAt)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px]">
                      <span className="text-mut">{Math.round(s.focusedMinutes ?? s.minutes)}m</span>
                      <span className={s.completed ? 'text-ok' : 'text-faint'}>{s.completed ? 'Done' : 'Stopped'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rule-t pt-3">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[13.5px] font-semibold text-text">Open tasks</span>
            <button type="button" onClick={() => { play('tick'); setTab('tasks') }} className="text-[11.5px] text-fil hover:underline">Manage all</button>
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
  )
}
