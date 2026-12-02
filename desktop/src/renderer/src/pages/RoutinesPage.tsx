/**
 * Routines & Automation Pipelines:
 * - Visual step builder with Stream ("Going Live", "Quick Break", "Wrap Up") + Productivity templates
 * - Supports App Launch, URL, Music, Focus, Volume, Speech, Delay, OBS Scene, Discord/Telegram Post, and Condition
 * - Duplicate routine, recent execution logs, and 5-trigger Schedule Manager backed by SQLite
 */
import { useCallback, useEffect, useState } from 'react'
import {
  AppWindow, ArrowDown, ArrowUp, Clock, Copy, Globe, Layers, Megaphone, MessageSquare,
  Music2, Play, Plus, Radio, Sparkles, Timer, Trash2, Volume2,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

interface RoutineItem {
  name: string
  aliases: string[]
  actions: Array<Array<string | number>>
  custom: boolean
}

interface ScheduleItem {
  id: string
  routineName: string
  triggerType: string
  scheduleSpec: string
  enabled: boolean
}

interface RunItem {
  id: string
  routineName: string
  status: string
  detail: string
  startedAt?: number
}

type StepKind =
  | 'open_app'
  | 'open_url'
  | 'set_volume'
  | 'focus_start'
  | 'play_music'
  | 'speak'
  | 'delay'
  | 'obs_scene'
  | 'discord_post'
  | 'telegram_post'

interface DraftStep { id: string; kind: StepKind; value: string }

const STEP_META: Array<{ kind: StepKind; label: string; placeholder: string; defaultVal: string; icon: typeof AppWindow }> = [
  { kind: 'open_app', label: 'Launch App', placeholder: 'e.g. code, obs64, discord', defaultVal: 'code', icon: AppWindow },
  { kind: 'open_url', label: 'Open URL', placeholder: 'https://github.com', defaultVal: 'https://', icon: Globe },
  { kind: 'play_music', label: 'Play Music', placeholder: 'lofi hip hop / focus beats', defaultVal: 'lofi hip hop beats', icon: Music2 },
  { kind: 'focus_start', label: 'Focus Timer', placeholder: 'Minutes (25)', defaultVal: '25', icon: Timer },
  { kind: 'set_volume', label: 'Set Volume', placeholder: '0-100', defaultVal: '45', icon: Volume2 },
  { kind: 'delay', label: 'Delay (sec)', placeholder: 'Seconds (e.g. 5)', defaultVal: '5', icon: Clock },
  { kind: 'obs_scene', label: 'OBS Scene', placeholder: 'Scene name (e.g. Main)', defaultVal: 'Starting Soon', icon: Radio },
  { kind: 'discord_post', label: 'Discord Msg', placeholder: 'Announcement text…', defaultVal: 'Going live now!', icon: Megaphone },
  { kind: 'telegram_post', label: 'Telegram Msg', placeholder: 'Notification text…', defaultVal: 'Update from KALKI', icon: MessageSquare },
  { kind: 'speak', label: 'Say Phrase', placeholder: 'Ready to lock in.', defaultVal: 'Routine armed.', icon: MessageSquare },
]

const STARTERS: Array<{ title: string; phrase: string; steps: Array<{ kind: StepKind; value: string }> }> = [
  {
    title: 'going live',
    phrase: 'go live setup',
    steps: [
      { kind: 'open_app', value: 'obs64' },
      { kind: 'obs_scene', value: 'Starting Soon' },
      { kind: 'speak', value: 'Pre-stream checklist ready. Confirm when you want to go live.' },
    ],
  },
  {
    title: 'quick break',
    phrase: 'take a break',
    steps: [
      { kind: 'obs_scene', value: 'BRB' },
      { kind: 'play_music', value: 'chill jazz piano' },
      { kind: 'speak', value: 'Break mode active.' },
    ],
  },
  {
    title: 'wrap up',
    phrase: 'wrap up stream',
    steps: [
      { kind: 'obs_scene', value: 'Ending' },
      { kind: 'delay', value: '3' },
      { kind: 'speak', value: 'Stream wrap up complete. Great session.' },
    ],
  },
  {
    title: 'deep sprint',
    phrase: 'deep sprint',
    steps: [
      { kind: 'open_app', value: 'code' },
      { kind: 'play_music', value: 'lofi hip hop beats' },
      { kind: 'focus_start', value: '45' },
      { kind: 'speak', value: 'Sprint armed. Zero distractions.' },
    ],
  },
]

const TRIGGERS = [
  ['manual', 'Manual button'],
  ['voice', 'Voice phrase'],
  ['schedule', 'Daily time (HH:MM)'],
  ['app_open', 'When app launches'],
  ['stream_event', 'Stream event'],
] as const

function describeAction(step: Array<string | number>): string {
  const [kind, arg] = step
  switch (kind) {
    case 'open_app': return `Open ${arg}`
    case 'kill_app': return `Close ${arg}`
    case 'open_url': return `Open ${String(arg).replace(/^https?:\/\//, '').slice(0, 32)}`
    case 'set_volume': return `Volume ${arg}%`
    case 'focus_start': return `${arg}m focus session`
    case 'delay': return `Wait ${arg}s`
    case 'obs_scene': return `OBS Scene: ${arg}`
    case 'discord_post': return `Discord: ${String(arg).slice(0, 24)}`
    case 'telegram_post': return `Telegram: ${String(arg).slice(0, 24)}`
    case 'play_music': return `Play ${arg || 'music'}`
    case 'speak': return `Say “${String(arg).slice(0, 34)}”`
    case 'set_state': return `Enter ${arg} state`
    default: return `${kind}${arg ? ` · ${arg}` : ''}`
  }
}

export function RoutinesPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [routines, setRoutines] = useState<RoutineItem[]>([])
  const [schedules, setSchedules] = useState<ScheduleItem[]>([])
  const [runs, setRuns] = useState<RunItem[]>([])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [phrase, setPhrase] = useState('')
  const [steps, setSteps] = useState<DraftStep[]>([
    { id: 's1', kind: 'open_app', value: 'code' },
    { id: 's2', kind: 'focus_start', value: '25' },
  ])
  const [schedRoutine, setSchedRoutine] = useState('')
  const [schedTrigger, setSchedTrigger] = useState('schedule')
  const [schedVal, setSchedVal] = useState('09:00')
  const [notice, setNotice] = useState('')

  const flash = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 2800)
  }

  const load = useCallback(async () => {
    if (!ready) return
    const [rRes, runRes] = await Promise.all([
      kalki().get<{ routines?: RoutineItem[] }>('/api/workflow/list'),
      kalki().get<{ runs?: RunItem[]; schedules?: ScheduleItem[] }>('/api/routines/runs'),
    ])
    if (rRes.ok && Array.isArray(rRes.data?.routines)) {
      setRoutines(rRes.data.routines)
      if (!schedRoutine && rRes.data.routines[0]) setSchedRoutine(rRes.data.routines[0].name)
    }
    if (runRes.ok) {
      if (Array.isArray(runRes.data?.schedules)) setSchedules(runRes.data.schedules)
      if (Array.isArray(runRes.data?.runs)) setRuns(runRes.data.runs)
    }
  }, [ready, schedRoutine])

  useEffect(() => {
    void load()
  }, [load])

  const runRoutine = async (mode: string) => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; result?: string; error?: string }>('/api/workflow', { mode })
    flash(r.ok ? (r.data?.result || `Started ${mode}`) : (r.data?.error || 'Could not run routine'))
    void load()
  }

  const duplicateRoutine = async (sourceName: string) => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; name?: string }>('/api/routines/duplicate', {
      sourceName,
      newName: `${sourceName} copy`,
    })
    if (r.ok && r.data?.ok) {
      flash(`Duplicated "${sourceName}"`)
      void load()
    }
  }

  const addSchedule = async () => {
    if (!schedRoutine) return
    play('tick')
    const r = await kalki().post('/api/routines/schedules/add', {
      routineName: schedRoutine,
      triggerType: schedTrigger,
      scheduleSpec: schedVal.trim() || '09:00',
    })
    if (r.ok) {
      flash('Trigger schedule saved')
      void load()
    }
  }

  const addStep = (kind: StepKind) => {
    play('tick')
    const meta = STEP_META.find((m) => m.kind === kind)!
    setSteps((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, kind, value: meta.defaultVal }])
  }

  const moveStep = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= steps.length) return
    setSteps((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(nextIdx, 0, item)
      return copy
    })
  }

  const saveRoutine = async () => {
    const clean = name.trim().toLowerCase()
    if (!clean) { flash('Enter a routine name first'); return }
    const actions: Array<Array<string | number>> = []
    for (const s of steps) {
      const val = s.value.trim()
      if (!val) continue
      if (s.kind === 'set_volume') actions.push(['set_volume', Math.max(0, Math.min(100, Number(val) || 50))])
      else if (s.kind === 'focus_start') actions.push(['focus_start', Math.max(5, Math.min(180, Number(val) || 25))])
      else if (s.kind === 'delay') actions.push(['delay', Math.max(1, Math.min(120, Number(val) || 3))])
      else if (s.kind === 'open_app') actions.push(['open_app', val.toLowerCase()])
      else actions.push([s.kind, val])
    }
    if (actions.length === 0) { flash('Add at least one step'); return }
    play('tick')
    const r = await kalki().post('/api/workflow/custom', {
      name: clean,
      aliases: phrase.trim() ? [phrase.trim().toLowerCase()] : [clean],
      actions,
    })
    if (r.ok) {
      setCreating(false); setName(''); setPhrase('')
      flash(`Saved "${clean}" pipeline`)
      await load()
    }
  }

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[940px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Routines & Automations</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Chain apps, OBS scenes, delays, Discord/Telegram posts & voice triggers into pipelines.</p>
          </div>
          <div className="flex items-center gap-2">
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{notice}</span>}
            <button type="button" onClick={() => { play('tick'); setCreating((c) => !c) }}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil">
              <Plus size={14} /> {creating ? 'Close Builder' : 'Build Routine'}
            </button>
          </div>
        </header>

        {creating && (
          <form className="glass-card kl-popover-in space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void saveRoutine() }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Layers size={13} className="text-fil" /> Visual Pipeline Builder
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-mut">Templates:</span>
                {STARTERS.map((st) => (
                  <button
                    key={st.title}
                    type="button"
                    onClick={() => {
                      play('tick')
                      setName(st.title)
                      setPhrase(st.phrase)
                      setSteps(st.steps.map((s, idx) => ({ id: `${st.title}-${idx}`, kind: s.kind, value: s.value })))
                    }}
                    className="surface-pill rounded-full px-2.5 py-0.5 text-[11px] text-t2 capitalize hover:text-text"
                  >
                    {st.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Routine name (e.g. evening flow)"
                className="rounded-xl border border-subtle bg-raised px-3 py-2 text-[13px] text-text outline-none focus:border-lst" />
              <input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="Voice trigger phrase (optional)"
                className="rounded-xl border border-subtle bg-raised px-3 py-2 text-[13px] text-text outline-none focus:border-lst" />
            </div>

            <div className="space-y-2">
              <div className="text-[11.5px] font-medium text-t2">Steps executed sequentially ({steps.length})</div>
              {steps.map((step, i) => {
                const meta = STEP_META.find((m) => m.kind === step.kind)!
                const Icon = meta.icon
                return (
                  <div key={step.id} className="surface-soft flex items-center gap-2 rounded-xl px-3 py-2">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-overlay font-mono text-[10.5px] text-fil">{i + 1}</span>
                    <span className="inline-flex w-28 shrink-0 items-center gap-1.5 text-[12px] font-medium text-t2">
                      <Icon size={13} className="text-fil" /> {meta.label}
                    </span>
                    <input
                      value={step.value}
                      onChange={(e) => setSteps((prev) => prev.map((x) => (x.id === step.id ? { ...x, value: e.target.value } : x)))}
                      placeholder={meta.placeholder}
                      className="min-w-0 flex-1 rounded-lg border border-subtle bg-void/60 px-2.5 py-1 text-[12.5px] text-text outline-none focus:border-lst"
                    />
                    <button type="button" onClick={() => moveStep(i, -1)} disabled={i === 0} aria-label="Move step up"
                      className="grid size-6 place-items-center rounded text-mut hover:bg-float disabled:opacity-25"><ArrowUp size={12} /></button>
                    <button type="button" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1} aria-label="Move step down"
                      className="grid size-6 place-items-center rounded text-mut hover:bg-float disabled:opacity-25"><ArrowDown size={12} /></button>
                    <button type="button" onClick={() => setSteps((prev) => prev.filter((x) => x.id !== step.id))} aria-label="Remove step"
                      className="grid size-6 place-items-center rounded text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={12} /></button>
                  </div>
                )
              })}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="mr-1 text-[11.5px] text-mut">Add step:</span>
                {STEP_META.map(({ kind, label, icon: Icon }) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => addStep(kind)}
                    className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-t2 hover:text-text"
                  >
                    <Icon size={11.5} className="text-fil" /> + {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreating(false)}
                className="surface-pill rounded-xl px-3.5 py-1.5 text-[12.5px] text-mut hover:text-text">Cancel</button>
              <button type="submit" disabled={!name.trim() || steps.length === 0}
                className="kl-btn-press rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40">Save Routine</button>
            </div>
          </form>
        )}

        <div className="kl-card-grid grid gap-3 sm:grid-cols-2">
          {routines.map((rt) => (
            <div key={rt.name} className="glass-card flex flex-col justify-between p-4">
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate font-display text-[15.5px] font-semibold capitalize text-text">{rt.name}</span>
                    {rt.custom && <span className="rounded-full bg-fil/15 px-2 py-0.5 font-mono text-[10px] text-fil">Custom</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" title="Duplicate routine" onClick={() => void duplicateRoutine(rt.name)}
                      className="rounded-md p-1.5 text-mut hover:bg-overlay hover:text-text"><Copy size={12} /></button>
                    {rt.custom && (
                      <button type="button" aria-label={`Delete ${rt.name}`}
                        onClick={() => {
                          play('tick')
                          void kalki().post('/api/workflow/custom/delete', { name: rt.name }).then(() => {
                            flash(`Deleted "${rt.name}"`)
                            void load()
                          })
                        }}
                        className="rounded-md p-1.5 text-mut hover:bg-dng/15 hover:text-dng">
                        <Trash2 size={13} />
                      </button>
                    )}
                    <button type="button" onClick={() => void runRoutine(rt.name)}
                      className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[12px] text-text hover:bg-fil hover:text-on-fil">
                      <Play size={11} /> Run
                    </button>
                  </div>
                </div>
                {rt.aliases.length > 0 && (
                  <p className="mb-2.5 text-[12px] text-mut">Voice cue: “{rt.aliases[0]}”</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {rt.actions.slice(0, 6).map((step, i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-overlay/80 px-2 py-1 text-[11.5px] text-t2">
                      <Sparkles size={10} className="shrink-0 text-fil" />
                      <span className="truncate max-w-[180px]">{describeAction(step)}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Triggers / Schedules & Recent History */}
        <div className="grid gap-4 md:grid-cols-2">
          <section className="glass-card p-5 space-y-3">
            <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <Clock size={13} className="text-fil" /> Automated Triggers ({schedules.length})
            </h2>
            <div className="grid gap-2 sm:grid-cols-3">
              <select value={schedRoutine} onChange={(e) => setSchedRoutine(e.target.value)}
                className="rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[12px] text-text capitalize">
                {routines.map((rt) => <option key={rt.name} value={rt.name}>{rt.name}</option>)}
              </select>
              <select value={schedTrigger} onChange={(e) => setSchedTrigger(e.target.value)}
                className="rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[12px] text-text">
                {TRIGGERS.map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
              </select>
              <div className="flex gap-1.5">
                <input value={schedVal} onChange={(e) => setSchedVal(e.target.value)} placeholder="09:00"
                  className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-2.5 py-1.5 text-[12px] text-text outline-none" />
                <button type="button" onClick={() => void addSchedule()} className="rounded-lg bg-fil px-2.5 text-[11.5px] font-semibold text-on-fil">Add</button>
              </div>
            </div>
            {schedules.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-subtle">
                {schedules.map((sc) => (
                  <div key={sc.id} className="flex items-center justify-between rounded-lg bg-overlay/50 px-3 py-1.5 text-[12px]">
                    <span className="capitalize text-text">{sc.routineName} · <span className="text-mut">{sc.triggerType} ({sc.scheduleSpec})</span></span>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => void kalki().post('/api/routines/schedules/toggle', { id: sc.id, enabled: !sc.enabled }).then(() => void load())}
                        className={`rounded px-2 py-0.5 text-[10.5px] ${sc.enabled ? 'bg-ok/15 text-ok' : 'bg-overlay text-mut'}`}>
                        {sc.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button type="button" onClick={() => void kalki().post('/api/routines/schedules/delete', { id: sc.id }).then(() => void load())}
                        className="rounded p-1 text-mut hover:text-dng"><Trash2 size={11} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="glass-card p-5 space-y-3">
            <h2 className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Recent Pipeline Runs ({runs.length})</h2>
            {runs.length === 0 ? (
              <p className="m-0 text-[12.5px] text-mut">No recorded routine runs yet.</p>
            ) : (
              <div className="space-y-1.5">
                {runs.slice(0, 6).map((rn) => (
                  <div key={rn.id} className="flex items-center justify-between rounded-lg bg-overlay/50 px-3 py-2 text-[12px]">
                    <div>
                      <div className="font-medium capitalize text-text">{rn.routineName}</div>
                      <div className="text-mut">{rn.detail}</div>
                    </div>
                    <span className="font-mono text-[10px] uppercase text-ok">{rn.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
