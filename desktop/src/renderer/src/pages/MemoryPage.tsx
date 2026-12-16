import { attempt, confirmed, requestSequence } from '../../../shared/deskRequests'
/**
 * Memory workspace: view, search, add, edit and delete long-term memories backed by
 * /api/memory/{list,add,update,delete} and RAM-only search.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Brain, Edit3, Plus, Search, Trash2 } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface MemoryDoc {
  id: string
  text: string
  type?: string
  importance?: number
  tags?: string[]
  created_at?: string
  metadata?: { source?: string; auto_extracted?: boolean; context_user?: string }
}

const SOURCES: Record<string, string> = {
  conversation: 'Learned from a chat',
  asked: 'You asked KALKI to remember this',
  assistant: 'Saved by KALKI during a chat',
  note: 'From a note you dictated',
  screen: 'Read from your screen',
  memory_page: 'Added by you here',
}

/** Where a memory came from, so nothing is remembered without a reason you can see. */
function memorySource(m: MemoryDoc): { label: string; quote: string } {
  const meta = m.metadata || {}
  const key = meta.source || (meta.auto_extracted ? 'conversation' : m.type === 'vision' ? 'screen' : '')
  return { label: SOURCES[key] || 'Source not recorded (saved before sources were kept)', quote: key === 'conversation' ? (meta.context_user || '').trim() : '' }
}

export function MemoryPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const seq = useStore((s) => s.status?.conversationSeq ?? 0)
  const [memories, setMemories] = useState<MemoryDoc[]>([])
  const [searchResults, setSearchResults] = useState<MemoryDoc[] | null>(null)
  const [query, setQuery] = useState('')
  const [newText, setNewText] = useState('')
  const [importance, setImportance] = useState(6)
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [notice, setNotice] = useState('')

  const [unreadable, setUnreadable] = useState(0)
  const listRequests = useRef(requestSequence())
  const searchRequests = useRef(requestSequence())
  const load = useCallback(async () => {
    const current = listRequests.current.begin()
    if (!ready) return
    const r = await attempt(kalki().post<{ ok?: boolean; memories?: MemoryDoc[]; unreadableCount?: number; error?: string }>('/api/memory/list', {}))
    if (!current()) return
    if (r.ok && r.data?.ok !== false && Array.isArray(r.data?.memories)) {
      searchRequests.current.cancel()
      setSearchResults(null)
      setUnreadable(r.data.unreadableCount ?? 0)
      setMemories(r.data.memories)
      setErrorMsg('')
    } else {
      setErrorMsg(r.data?.error || 'Could not load encrypted memories from storage.')
    }
  }, [ready])

  useEffect(() => {
    void load()
    window.addEventListener('focus', load)
    return () => { listRequests.current.cancel(); window.removeEventListener('focus', load) }
  }, [load, seq])

  useEffect(() => {
    const q = query.trim()
    if (!q || !ready) {
      setSearchResults(null)
      return
    }
    setSearchResults(null)
    const current = searchRequests.current.begin()
    const timer = setTimeout(async () => {
      const r = await attempt(kalki().post<{ ok?: boolean; memories?: MemoryDoc[]; error?: string }>('/api/memory/search', { query: q, limit: 25 }))
      if (current()) {
        if (r.ok && r.data?.ok !== false && Array.isArray(r.data?.memories)) setSearchResults(r.data.memories)
        else {
          setSearchResults(null)
          if (r.data?.error) setErrorMsg(r.data.error)
        }
      }
    }, 150)
    return () => { searchRequests.current.cancel(); clearTimeout(timer) }
  }, [query, ready, memories])

  function syncChanges() {
    const warn = () => setErrorMsg('Saved on this PC. Sync is unavailable.')
    void kalki().sync.now().then(({ phase }) => {
      if (phase === 'offline' || phase === 'error') warn()
    }).catch(warn)
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return memories
    if (searchResults !== null) return searchResults
    const terms = q.split(/\s+/).filter(Boolean)
    return memories.filter((m) => {
      const hay = `${m.text} ${m.type || ''} ${(m.tags ?? []).join(' ')}`.toLowerCase()
      return hay.includes(q) || terms.some((t) => hay.includes(t))
    })
  }, [memories, query, searchResults])

  const add = async () => {
    if (!newText.trim() || busy) return
    play('tick')
    setBusy(true)
    setErrorMsg('')
    const r = await attempt(kalki().post<{ ok?: boolean; error?: string }>('/api/memory/add', { text: newText.trim(), importance }))
    setBusy(false)
    if (confirmed(r)) {
      setNewText((draft) => draft === newText ? '' : draft)
      setNotice('Saved to encrypted memory')
      setTimeout(() => setNotice(''), 2000)
      await load()
      syncChanges()
    } else {
      setErrorMsg(r.data?.error || 'Could not save memory — your text was preserved.')
    }
  }

  const saveEdit = async () => {
    if (!editing || !editing.text.trim() || busy) return
    play('tick')
    setBusy(true)
    setErrorMsg('')
    const r = await attempt(kalki().post<{ ok?: boolean; error?: string }>('/api/memory/update', { id: editing.id, text: editing.text.trim() }))
    setBusy(false)
    if (confirmed(r)) {
      setEditing(current => current?.id === editing.id && current.text === editing.text ? null : current)
      setNotice('Updated encrypted memory')
      setTimeout(() => setNotice(''), 2000)
      await load()
      syncChanges()
    } else {
      setErrorMsg(r.data?.error || 'Could not update memory — edits were kept open.')
    }
  }

  const remove = async (id: string) => {
    if (busy) return
    play('tick')
    setBusy(true)
    setConfirmDeleteId(null)
    setErrorMsg('')
    const r = await attempt(kalki().post<{ ok?: boolean; error?: string }>('/api/memory/delete', { id }))
    setBusy(false)
    if (confirmed(r)) {
      setMemories(items => items.filter(m => m.id !== id))
      setEditing(current => current?.id === id ? null : current)
      setSearchResults(null)
      setNotice('Memory removed')
      setTimeout(() => setNotice(''), 2000)
      await load()
      syncChanges()
    } else {
      setErrorMsg(r.data?.error || 'Could not delete memory.')
    }
  }

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[860px] px-10 py-8 kl-content-in">
        {unreadable > 0 && <p role="status" className="mb-3 rounded-xl border border-warn/30 p-3 text-sm text-warn">
          {unreadable} saved {unreadable === 1 ? 'memory is' : 'memories are'} unreadable on this Windows profile. The original records are still in storage.
        </p>}
        {errorMsg && (
          <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-t2">
            <span>{errorMsg}</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void load()} className="rounded-lg bg-overlay px-2.5 py-1 text-[11.5px] text-text">Retry</button>
              <button type="button" onClick={() => setErrorMsg('')} className="text-[11.5px] text-mut hover:text-text">Dismiss</button>
            </div>
          </div>
        )}
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">Memory</h1>
            <p className="mt-1 text-[13px] text-mut">Facts, preferences and context KALKI keeps encrypted on your PC.</p>
          </div>
          {notice && <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-ok">{notice}</span>}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void add() }} className="glass-card mb-6 space-y-3 p-4">
          <div className="flex gap-2">
            <input
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Teach KALKI something to remember…"
              className="flex-1 rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text outline-none focus:border-lst"
            />
            <button type="submit" disabled={!newText.trim() || busy || !ready}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-4 py-2 text-[13px] font-medium text-on-fil disabled:opacity-35">
              <Plus size={14} /> Remember
            </button>
          </div>
          <div className="flex items-center gap-3 text-[12px] text-mut">
            <span>Importance:</span>
            <input type="range" min={1} max={10} value={importance} onChange={(e) => setImportance(Number(e.target.value))} aria-label="Importance" className="accent-fil" />
            <span className="font-mono text-t2">{importance}/10</span>
          </div>
        </form>

        <div className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-inset px-3 py-2">
          <Search size={14} className="text-mut" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${memories.length} memories…`}
            className="w-full bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
          />
        </div>

        <div className="space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-mut">
              {memories.length === 0 ? 'No saved memories yet — chat with KALKI or add one above.' : `No memories match “${query.trim()}”.`}
            </div>
          ) : filtered.map((m) => (
            <div key={m.id} className="glass-card flex items-start gap-3 p-4">
              <span className="tone-amber mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg">
                <Brain size={14} />
              </span>
              <div className="min-w-0 flex-1">
                {editing?.id === m.id ? (
                  <div className="space-y-2">
                    <textarea rows={2} value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
                      className="w-full rounded-lg border border-line bg-inset p-2 text-[13.5px] text-text outline-none" />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditing(null)} className="surface-pill rounded-lg px-2.5 py-1 text-[12px] text-t2">Cancel</button>
                      <button type="button" onClick={() => void saveEdit()} className="rounded-lg bg-fil px-2.5 py-1 text-[12px] font-medium text-on-fil">Save</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-[13.5px] leading-6 text-text">{m.text}</div>
                    {(() => { const src = memorySource(m); return (
                      <div className="mt-1 text-[12px] text-mut">
                        {src.label}{src.quote && <span className="text-faint"> · you said “{src.quote.length > 140 ? `${src.quote.slice(0, 140)}…` : src.quote}”</span>}
                      </div>
                    ) })()}
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-faint">
                      <span>{m.type || 'fact'}</span>
                      <span>· priority {m.importance ?? 5}</span>
                      {m.created_at && <span>· {m.created_at.slice(0, 10)}</span>}
                    </div>
                  </>
                )}
              </div>
              {editing?.id !== m.id && (
                <div className="flex gap-1">
                  <button type="button" aria-label="Edit memory" onClick={() => { setConfirmDeleteId(null); setEditing({ id: m.id, text: m.text }) }}
                    className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text"><Edit3 size={13} /></button>
                  {confirmDeleteId === m.id ? (
                    <button type="button" onClick={() => void remove(m.id)}
                      className="rounded-md bg-dng px-2 py-0.5 text-[11px] font-medium text-white">Delete</button>
                  ) : (
                    <button type="button" aria-label="Delete memory" onClick={() => setConfirmDeleteId(m.id)}
                      className="rounded-md p-1 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={13} /></button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
