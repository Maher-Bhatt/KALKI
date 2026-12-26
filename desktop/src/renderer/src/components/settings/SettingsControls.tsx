import { uiText } from '@/lib/uiText'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { CheckCircle2, Trash2 } from 'lucide-react'
import { play } from '@/audio/sfx'
import type { SyncState } from '@/lib/bridge'

/**
 * Settings search. While there's a query every category is rendered, and each Row shows only
 * if its title or hint has every word of the query (or its group's title does). Groups with
 * nothing left hide themselves with CSS (:has), so custom blocks need no wiring.
 */
export const SearchCtx = createContext<string[]>([])

export const matches = (words: string[], ...text: (string | undefined)[]) => {
  const hay = text.filter(Boolean).join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}

export function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const words = useContext(SearchCtx)
  if (words.length && !matches(words, title, hint)) return null
  return (
    <div className="kl-set-row rule-b flex flex-wrap items-center justify-between gap-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] text-text">{title}</div>
        {hint && <div className="mt-0.5 text-[12px] leading-5 text-mut">{hint}</div>}
      </div>
      <div className="max-w-full shrink-0">{children}</div>
    </div>
  )
}

/** A custom block (not a Row) that search can still find, by its keywords. */
export function Searchable({ keywords, children }: { keywords: string; children: ReactNode }) {
  const words = useContext(SearchCtx)
  if (words.length && !matches(words, keywords)) return null
  return <div className="kl-set-row">{children}</div>
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  const words = useContext(SearchCtx)
  const whole = words.length > 0 && matches(words, title)
  return (
    <section className="kl-set-group mb-9">
      <h2 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-t2">{title}</h2>
      <SearchCtx.Provider value={whole ? [] : words}>{children}</SearchCtx.Provider>
    </section>
  )
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap rounded-lg bg-raised p-0.5">
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value}
          onClick={() => { if (v !== value) { play('tick'); onChange(v) } }}
          className={`rounded-md px-3 py-1.5 text-[12.5px] transition-colors ${v === value ? 'bg-float text-text' : 'text-mut hover:text-t2'}`}>
          {uiText(text)}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => { play('tick'); onChange(!on) }}
      className={`relative h-6 w-10 rounded-full transition-colors ${on ? 'bg-fil' : 'bg-float'}`}>
      <span className={`absolute top-1 size-4 rounded-full transition-all ${on ? 'left-5 bg-on-fil' : 'left-1 bg-mut'}`} />
    </button>
  )
}

export function TextInputRow({
  title,
  hint,
  label,
  value,
  placeholder,
  maxLength = 200,
  mono = false,
  widthClass = 'w-56',
  onCommit,
}: {
  title: string
  hint?: string
  label: string
  value: string
  placeholder?: string
  maxLength?: number
  mono?: boolean
  widthClass?: string
  onCommit: (next: string) => void
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft(value) }, [value])

  const commit = () => {
    const trimmed = draft.trim()
    if (trimmed !== value) onCommit(trimmed)
  }

  return (
    <Row title={title} hint={hint}>
      <form onSubmit={(e) => { e.preventDefault(); commit() }}>
        <input
          aria-label={label}
          value={draft}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className={`${widthClass} rounded-lg border border-line bg-inset px-3 py-1.5 ${mono ? 'font-mono text-[12px]' : 'text-[13px]'} text-text outline-none focus:border-lst`}
        />
      </form>
    </Row>
  )
}

export function NumberInputRow({
  title,
  hint,
  label,
  value,
  min,
  max,
  step = 1,
  allowEmpty = false,
  suffix,
  placeholder,
  onCommit,
}: {
  title: string
  hint?: string
  label: string
  value: number | null | undefined
  min: number
  max: number
  step?: number
  allowEmpty?: boolean
  suffix?: string
  placeholder?: string
  onCommit: (next: number | null) => void
}) {
  const strValue = value === null || value === undefined || Number.isNaN(Number(value)) ? '' : String(value)
  const [draft, setDraft] = useState(strValue)
  useEffect(() => { setDraft(strValue) }, [strValue])

  const commit = () => {
    const raw = draft.trim()
    if (raw === '') {
      if (allowEmpty) {
        if (strValue !== '') onCommit(null)
      } else {
        setDraft(strValue)
      }
      return
    }
    const parsed = step < 1 ? Number.parseFloat(raw) : Number.parseInt(raw, 10)
    if (!Number.isFinite(parsed)) {
      setDraft(strValue)
      return
    }
    const clamped = Math.max(min, Math.min(max, parsed))
    setDraft(String(clamped))
    if (clamped !== Number(value)) onCommit(clamped)
  }

  return (
    <Row title={title} hint={hint}>
      <form onSubmit={(e) => { e.preventDefault(); commit() }} className="flex items-center gap-2">
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className="w-28 rounded-lg border border-line bg-inset px-3 py-1.5 text-right font-mono text-[12.5px] text-text outline-none focus:border-lst"
        />
        {suffix && <span className="font-mono text-[11.5px] text-mut">{suffix}</span>}
      </form>
    </Row>
  )
}

export function CommaListRow({
  title,
  hint,
  label,
  items,
  placeholder,
  minItems = 0,
  onCommit,
}: {
  title: string
  hint?: string
  label: string
  items: string[]
  placeholder?: string
  minItems?: number
  onCommit: (next: string[]) => void
}) {
  const joined = items.join(', ')
  const [draft, setDraft] = useState(joined)
  useEffect(() => { setDraft(joined) }, [joined])

  const commit = () => {
    const next = draft.split(',').map((s) => s.trim()).filter(Boolean)
    if (next.length < minItems) {
      setDraft(joined)
      return
    }
    if (next.join(', ') !== items.join(', ')) onCommit(next)
  }

  return (
    <Row title={title} hint={hint}>
      <form onSubmit={(e) => { e.preventDefault(); commit() }} className="flex items-center gap-2">
        <input
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          className="w-64 rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst"
        />
        <button
          type="button"
          onClick={commit}
          className="rounded-lg bg-raised px-2.5 py-1.5 text-[12px] text-t2 hover:bg-overlay"
        >
          Apply
        </button>
      </form>
    </Row>
  )
}

export function SecretRow({
  secretKey,
  label,
  hint,
  isSet,
  draft,
  placeholder,
  onDraftChange,
  onSave,
  onClear,
}: {
  secretKey: string
  label: string
  hint?: string
  isSet: boolean
  draft: string
  placeholder?: string
  onDraftChange: (key: string, val: string) => void
  onSave: (key: string, label: string, val: string) => void
  onClear: (key: string, label: string) => void
}) {
  return (
    <Row title={label} hint={hint}>
      <div className="flex items-center gap-2">
        {isSet && (
          <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10.5px] text-ok">
            <CheckCircle2 size={11} /> Set
          </span>
        )}
        <input
          type="password"
          value={draft}
          onChange={(e) => onDraftChange(secretKey, e.target.value)}
          placeholder={isSet ? 'Enter new value to replace…' : (placeholder || 'Paste secret…')}
          aria-label={label}
          className="w-52 rounded-lg border border-line bg-inset px-3 py-1.5 font-mono text-[12px] text-text outline-none placeholder:text-faint focus:border-lst"
        />
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={() => {
            const val = draft.trim()
            if (val) onSave(secretKey, label, val)
          }}
          className="rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-35"
        >
          Save
        </button>
        {isSet && (
          <button
            type="button"
            title={`Clear ${label}`}
            aria-label={`Clear ${label}`}
            onClick={() => onClear(secretKey, label)}
            className="rounded-lg bg-raised p-1.5 text-mut hover:bg-dng/15 hover:text-dng"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </Row>
  )
}

export function formatSyncTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function syncHint(sync: SyncState): string {
  const base = (() => {
    if (sync.phase === 'syncing') return 'Syncing chats…'
    if (sync.phase === 'synced' && sync.lastSyncedAt) return `Chats synced · ${formatSyncTime(sync.lastSyncedAt)}`
    if (sync.phase === 'offline') return sync.lastSyncedAt ? `Sync offline · last synced ${formatSyncTime(sync.lastSyncedAt)}` : 'Sync offline'
    if (sync.phase === 'error') return sync.error || 'Chat sync failed'
    return sync.lastSyncedAt ? `Chats synced · ${formatSyncTime(sync.lastSyncedAt)}` : 'Chats not synced yet'
  })()
  return sync.notice ? `${base} · ${sync.notice}` : base
}

export function stringList(raw: unknown, fallback: string[] = []): string[] {
  return Array.isArray(raw) ? raw.map((item) => String(item).trim()).filter(Boolean) : fallback
}
