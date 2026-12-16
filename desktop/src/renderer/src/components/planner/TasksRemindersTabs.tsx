/**
 * Planner Tasks & Reminders tab panels.
 */
import { BellRing, Check, Clock, Edit3, Plus, Trash2, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { Markdown } from '@/components/Markdown'
import { formatMinutesFromNow, type ReminderItem, type TaskItem } from './plannerShared'

export function TasksTabPanel(p: {
  nlPrompt: string
  setNlPrompt: (v: string) => void
  quickAiAdd: () => Promise<void>
  fetchSuggestions: () => Promise<void>
  aiSuggestion: string
  setAiSuggestion: (v: string) => void
  newTask: string
  setNewTask: (v: string) => void
  newPriority: string
  setNewPriority: (v: string) => void
  newDueAt: string
  setNewDueAt: (v: string) => void
  addTask: () => Promise<void>
  tasks: TaskItem[]
  showDoneTasks: boolean
  setShowDoneTasks: React.Dispatch<React.SetStateAction<boolean>>
  toggleTask: (id: number) => Promise<void>
  editingTask: TaskItem | null
  setEditingTask: (t: TaskItem | null) => void
  saveEditTask: () => Promise<void>
  deleteTask: (id: number) => Promise<void>
}) {
  const {
    nlPrompt, setNlPrompt, quickAiAdd, fetchSuggestions, aiSuggestion, setAiSuggestion,
    newTask, setNewTask, newPriority, setNewPriority, newDueAt, setNewDueAt, addTask,
    tasks, showDoneTasks, setShowDoneTasks, toggleTask, editingTask, setEditingTask,
    saveEditTask, deleteTask,
  } = p

  return (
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
              aria-pressed={t.done}
              onClick={() => void toggleTask(t.id)}
              aria-label={t.done ? 'Reopen task' : 'Mark complete'}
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
  )
}

export function RemindersTabPanel(p: {
  remText: string
  setRemText: (v: string) => void
  remDue: string
  setRemDue: (v: string) => void
  remRepeat: string
  setRemRepeat: (v: string) => void
  addReminder: () => Promise<void>
  reminders: ReminderItem[]
  loadAll: () => Promise<void>
}) {
  const { remText, setRemText, remDue, setRemDue, remRepeat, setRemRepeat, addReminder, reminders, loadAll } = p
  return (
    <div className="kl-content-in space-y-5">
      <form onSubmit={(e) => { e.preventDefault(); void addReminder() }} className="glass-card space-y-3 p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_140px]">
          <input value={remText} onChange={(e) => setRemText(e.target.value)} placeholder="Remind me to…"
            className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text outline-none focus:border-lst" />
          <input value={remDue} onChange={(e) => setRemDue(e.target.value)} placeholder="in 30 minutes / 18:00"
            className="rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-text outline-none focus:border-lst" />
          <select value={remRepeat} onChange={(e) => setRemRepeat(e.target.value)} aria-label="Repeat"
            className="rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-t2 outline-none">
            <option value="">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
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
  )
}
