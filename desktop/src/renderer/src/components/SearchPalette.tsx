/**
 * Unified Ctrl+K / Cmd+K search and quick-command palette.
 * Searches FTS5 chats + notes + RAM-only memories via /api/search/all alongside quick navigation.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Brain, CalendarDays, Command, FileText, Home, MessageSquare, Music2,
  Plug, Search, Settings, Shield, Sparkles, SquarePen, Workflow, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import type { Page } from './Shell'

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
  kind: 'command' | 'chat' | 'note' | 'memory'
  title: string
  subtitle?: string
  icon: typeof Home
  action: () => void
}

export function SearchPalette({
  open,
  onClose,
  onNavigate,
  onNewConversation,
  onLoadThread,
}: {
  open: boolean
  onClose: () => void
  onNavigate: (page: Page, subTab?: string) => void
  onNewConversation: () => void
  onLoadThread?: (threadId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [hits, setHits] = useState<SearchResponse>({})
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setQuery('')
      setHits({})
      setCursor(0)
      return
    }
    const id = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(id)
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

  const commands: PaletteItem[] = useMemo(() => {
    const all: PaletteItem[] = [
      { key: 'cmd-home', kind: 'command', title: 'Go to Home', subtitle: 'Voice & chat assistant', icon: Home, action: () => onNavigate('home') },
      { key: 'cmd-new', kind: 'command', title: 'New conversation', subtitle: 'Start a fresh thread', icon: SquarePen, action: () => { onNewConversation(); onNavigate('home') } },
      { key: 'cmd-planner', kind: 'command', title: 'Open Planner', subtitle: 'Today, Notes, Tasks & Reminders', icon: CalendarDays, action: () => onNavigate('planner') },
      { key: 'cmd-notes', kind: 'command', title: 'Planner · Notes', subtitle: 'Markdown notes & search', icon: FileText, action: () => onNavigate('planner', 'notes') },
      { key: 'cmd-tasks', kind: 'command', title: 'Planner · Tasks', subtitle: 'Checklist & due items', icon: FileText, action: () => onNavigate('planner', 'tasks') },
      { key: 'cmd-reminders', kind: 'command', title: 'Planner · Reminders', subtitle: 'Quick presets & scheduled alerts', icon: FileText, action: () => onNavigate('planner', 'reminders') },
      { key: 'cmd-memory', kind: 'command', title: 'Open Memory', subtitle: 'Search & manage saved facts', icon: Brain, action: () => onNavigate('memory') },
      { key: 'cmd-music', kind: 'command', title: 'Open Music', subtitle: 'Built-in player & playlists', icon: Music2, action: () => onNavigate('music') },
      { key: 'cmd-routines', kind: 'command', title: 'Open Routines', subtitle: 'Voice phrase automations', icon: Workflow, action: () => onNavigate('routines') },
      { key: 'cmd-integrations', kind: 'command', title: 'Open Integrations', subtitle: 'Calendar, Mail, Spotify, GitHub & Voice', icon: Plug, action: () => onNavigate('integrations') },
      { key: 'cmd-system', kind: 'command', title: 'Open System & Security', subtitle: 'Telemetry, processes & scanner', icon: Shield, action: () => onNavigate('system') },
      { key: 'cmd-settings', kind: 'command', title: 'Open Settings', subtitle: 'Audio, personality, companion & notch', icon: Settings, action: () => onNavigate('settings') },
    ]
    const q = query.trim().toLowerCase()
    if (!q) return all
    return all.filter((c) => c.title.toLowerCase().includes(q) || (c.subtitle ?? '').toLowerCase().includes(q))
  }, [query, onNavigate, onNewConversation])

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
    onClose()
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
        className="kl-modal-rise w-full max-w-[580px] overflow-hidden rounded-2xl border border-white/10 bg-[#121214]/95 shadow-[0_24px_80px_rgba(0,0,0,0.7)]"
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
            placeholder="Search chats, notes, memories, or jump to a page…"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-text outline-none placeholder:text-faint"
          />
          {loading && <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">Searching</span>}
          <button type="button" onClick={onClose} aria-label="Close search" className="rounded-md p-1 text-mut hover:bg-white/8 hover:text-text">
            <X size={14} />
          </button>
        </div>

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
                    selected ? 'bg-white/9 text-text' : 'text-t2 hover:bg-white/5'
                  }`}
                >
                  <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${
                    selected ? 'bg-fil/16 text-fil' : 'bg-white/5 text-mut'
                  }`}>
                    <Icon size={14} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px]">{it.title}</span>
                    {it.subtitle && <span className="block truncate text-[11.5px] text-mut">{it.subtitle}</span>}
                  </span>
                  <span className="shrink-0 rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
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
