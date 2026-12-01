/**
 * Routines: voice-phrase action chains (Focus mode, Morning routine, Study mode, etc.)
 * plus a builder for custom routines persisted in workflows.py (/api/workflow/*).
 */
import { useCallback, useEffect, useState } from 'react'
import { Play, Plus, Sparkles, Trash2, Workflow } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface RoutineItem {
  name: string
  actions: string[][]
  aliases: string[]
  custom?: boolean
}

function describeAction(step: Array<string | number>): string {
  const [kind, ...args] = step
  if (kind === 'speak') return `Say "${args[0] ?? ''}"`
  if (kind === 'open_app') return `Open ${args[0] ?? 'app'}`
  if (kind === 'open_url') return `Open ${args[0] ?? 'link'}`
  if (kind === 'set_volume') return `Set volume to ${args[0] ?? 50}%`
  if (kind === 'kill_app') return `Close ${args[0] ?? 'app'}`
  if (kind === 'set_state') return `Switch voice mood → ${args[0] ?? ''}`
  if (kind === 'lock_pc') return 'Lock PC (requires approval)'
  return [kind, ...args].join(' · ')
}

export function RoutinesPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [routines, setRoutines] = useState<RoutineItem[]>([])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [phrase, setPhrase] = useState('')
  const [speakText, setSpeakText] = useState('')
  const [openApp, setOpenApp] = useState('')
  const [openUrl, setOpenUrl] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!ready) return
    const r = await kalki().get<{ routines?: RoutineItem[] }>('/api/workflow/list')
    if (r.ok && Array.isArray(r.data?.routines)) setRoutines(r.data.routines)
  }, [ready])

  useEffect(() => { void load() }, [load])

  const flash = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 2400)
  }

  const runRoutine = async (mode: string) => {
    play('tick')
    const r = await kalki().post<{ ok?: boolean; result?: string; error?: string }>('/api/workflow', { mode })
    if (r.ok) flash(`Triggered "${mode}"`)
    else flash(r.data?.error || "Couldn't run routine")
  }

  const saveCustom = async () => {
    const clean = name.trim().toLowerCase()
    if (!clean) return
    const actions: Array<Array<string | number>> = []
    if (openApp.trim()) actions.push(['open_app', openApp.trim().toLowerCase()])
    if (openUrl.trim()) actions.push(['open_url', openUrl.trim()])
    if (speakText.trim()) actions.push(['speak', speakText.trim()])
    if (actions.length === 0) {
      flash('Add at least one action step')
      return
    }
    play('tick')
    const r = await kalki().post('/api/workflow/custom', {
      name: clean,
      aliases: phrase.trim() ? [phrase.trim().toLowerCase()] : [clean],
      actions,
    })
    if (r.ok) {
      setCreating(false)
      setName(''); setPhrase(''); setSpeakText(''); setOpenApp(''); setOpenUrl('')
      flash('Routine saved')
      await load()
    }
  }

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8 kl-content-in">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">Routines</h1>
            <p className="mt-1 text-[13px] text-mut">Say a phrase or click once to run multi-step PC and assistant automations.</p>
          </div>
          <div className="flex items-center gap-3">
            {notice && <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{notice}</span>}
            <button type="button" onClick={() => { play('tick'); setCreating((v) => !v) }}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-4 py-2 text-[13px] font-medium text-on-fil">
              <Plus size={14} /> New routine
            </button>
          </div>
        </div>

        {creating && (
          <form onSubmit={(e) => { e.preventDefault(); void saveCustom() }} className="kl-content-in glass-card mb-6 space-y-3 p-5">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Create custom routine</div>
            <div className="grid gap-3 md:grid-cols-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Routine name (e.g. deep work)"
                className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text outline-none focus:border-lst" />
              <input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="Trigger phrase (e.g. let's lock in)"
                className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text outline-none focus:border-lst" />
              <input value={openApp} onChange={(e) => setOpenApp(e.target.value)} placeholder="Open app (code, chrome, spotify, terminal)"
                className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13px] text-text outline-none focus:border-lst" />
              <input value={openUrl} onChange={(e) => setOpenUrl(e.target.value)} placeholder="Open URL (https://...)"
                className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13px] text-text outline-none focus:border-lst" />
            </div>
            <input value={speakText} onChange={(e) => setSpeakText(e.target.value)} placeholder="Say out loud when activated (optional)"
              className="w-full rounded-xl border border-line bg-inset px-3.5 py-2 text-[13px] text-text outline-none focus:border-lst" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreating(false)} className="surface-pill rounded-xl px-3.5 py-1.5 text-[12.5px] text-t2">Cancel</button>
              <button type="submit" disabled={!name.trim()} className="rounded-xl bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-35">Save routine</button>
            </div>
          </form>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          {routines.map((rt) => (
            <div key={rt.name} className="glass-card flex flex-col justify-between p-4">
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[14.5px] font-medium capitalize text-text">
                    <Workflow size={15} className="text-fil" />
                    {rt.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {rt.custom && (
                      <button
                        type="button"
                        aria-label={`Delete ${rt.name}`}
                        title="Delete custom routine"
                        onClick={() => {
                          play('tick')
                          void kalki().post('/api/workflow/custom/delete', { name: rt.name }).then(() => {
                            flash(`Deleted "${rt.name}"`)
                            void load()
                          })
                        }}
                        className="rounded-md p-1.5 text-mut hover:bg-dng/15 hover:text-dng"
                      >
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
                  <p className="mb-2.5 text-[12px] text-mut">Say “{rt.aliases[0]}”</p>
                )}
                <ul className="m-0 space-y-1 pl-0 text-[12px] text-t2">
                  {rt.actions.slice(0, 5).map((step, i) => (
                    <li key={i} className="flex items-center gap-1.5 list-none">
                      <Sparkles size={11} className="shrink-0 text-faint" />
                      <span className="truncate">{describeAction(step)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
