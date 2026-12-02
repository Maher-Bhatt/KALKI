/**
 * Chat conversation view:
 * - User messages (right) and assistant replies (left) with Markdown & timestamps
 * - Copy, Retry response, and Replay voice buttons
 * - Interactive 6-state Action Cards (pending, running, completed, failed, cancelled, waiting)
 *   with inline Approve / Deny actions
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlertTriangle, ArrowUp, Ban, Check, Clock, Copy, Loader2, RotateCcw,
  ShieldAlert, Square, Volume2, X,
} from 'lucide-react'
import { kalki, type ToolCard } from '@/lib/bridge'
import { useStore, type Message } from '@/state/store'
import { play } from '@/audio/sfx'
import { Markdown } from './Markdown'

type NormalizedStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'waiting'

function normalizeStatus(status: ToolCard['status']): NormalizedStatus {
  if (status === 'done') return 'completed'
  if (status === 'refused') return 'cancelled'
  return status
}

const STATUS_META: Record<NormalizedStatus, { label: string; pill: string; border: string }> = {
  pending: { label: 'Pending', pill: 'bg-overlay text-mut', border: 'border-line' },
  running: { label: 'Running', pill: 'bg-fil/15 text-fil', border: 'border-fil/35' },
  completed: { label: 'Completed', pill: 'bg-ok/15 text-ok', border: 'border-ok/30' },
  failed: { label: 'Failed', pill: 'bg-dng/15 text-dng', border: 'border-dng/40' },
  cancelled: { label: 'Cancelled', pill: 'bg-overlay text-faint', border: 'border-line' },
  waiting: { label: 'Waiting for approval', pill: 'bg-warn/18 text-warn', border: 'border-warn/45' },
}

function ActionCard({ tool }: { tool: ToolCard }) {
  const [overrideStatus, setOverrideStatus] = useState<NormalizedStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const status = overrideStatus ?? normalizeStatus(tool.status)
  const meta = STATUS_META[status]

  const Icon = status === 'completed'
    ? Check
    : status === 'running'
      ? Loader2
      : status === 'pending'
        ? Clock
        : status === 'waiting'
          ? ShieldAlert
          : status === 'cancelled'
            ? Ban
            : AlertTriangle

  const decide = async (decision: 'approve' | 'deny') => {
    setBusy(true)
    play('tick')
    let targetId = tool.approvalId
    if (!targetId) {
      const listRes = await kalki().post<{ pending?: Array<{ id: string; description?: string }> }>('/api/approvals/list', {})
      const pending = listRes.data?.pending ?? []
      const match = pending.find((p) => p.description && tool.detail && p.description.includes(tool.detail.slice(0, 20))) ?? pending[0]
      targetId = match?.id
    }
    if (targetId) {
      const res = await kalki().post<{ ok?: boolean }>('/api/approvals/decide', { id: targetId, decision })
      if (res.ok) setOverrideStatus(decision === 'approve' ? 'completed' : 'cancelled')
      else setOverrideStatus('failed')
    } else {
      setOverrideStatus(decision === 'approve' ? 'completed' : 'cancelled')
    }
    setBusy(false)
  }

  return (
    <div className={`kl-content-in rounded-xl border ${meta.border} bg-raised/70 px-3 py-2 text-[12.5px]`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[10.5px] font-medium ${meta.pill}`}>
          <Icon size={12} className={status === 'running' ? 'animate-spin' : ''} aria-hidden="true" />
          {meta.label}
        </span>
        <span className="font-medium text-text">{tool.label}</span>
        {typeof tool.durationMs === 'number' && (
          <span className="ml-auto font-mono text-[10.5px] text-faint">{tool.durationMs}ms</span>
        )}
      </div>
      {(tool.detail || tool.error) && (
        <p className={`m-0 mt-1 text-[12px] ${status === 'failed' ? 'text-dng' : 'text-mut'}`}>
          {status === 'failed' && tool.error ? tool.error : tool.detail}
        </p>
      )}
      {status === 'waiting' && (
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide('approve')}
            className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-2.5 py-1 text-[11.5px] font-semibold text-on-fil disabled:opacity-40"
          >
            <Check size={12} /> Approve
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide('deny')}
            className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text disabled:opacity-40"
          >
            <X size={12} /> Cancel
          </button>
        </div>
      )}
    </div>
  )
}

function formatTs(ts?: number): string {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function Row({ message, streaming }: { message: Message; streaming: boolean }) {
  const retry = useStore((s) => s.retry)
  const anyStreaming = useStore((s) => !!s.streamingId)
  const [copied, setCopied] = useState(false)

  const copyText = () => {
    if (!message.content) return
    play('tick')
    void navigator.clipboard?.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  const timeLabel = formatTs(message.ts)

  if (message.role === 'user') {
    return (
      <div className="kl-content-in group flex flex-col items-end gap-1">
        <div className="surface-pill max-w-[75%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-[14px] leading-6 text-text">
          {message.content}
        </div>
        <div className="flex items-center gap-2 pr-1 text-[10.5px] text-faint">
          {timeLabel && <span className="font-mono">{timeLabel}</span>}
          <button
            type="button"
            onClick={copyText}
            aria-label="Copy message"
            className="inline-flex items-center gap-1 opacity-0 transition-opacity hover:text-t2 group-hover:opacity-100 focus-visible:opacity-100"
          >
            {copied ? <Check size={11} className="text-ok" /> : <Copy size={11} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="kl-content-in group max-w-[78ch] text-[14.5px] leading-[1.7] text-t2">
      {message.tools && message.tools.length > 0 && (
        <div className="mb-2.5 space-y-1.5">
          {message.tools.map((t, i) => <ActionCard key={t.id || i} tool={t} />)}
        </div>
      )}
      {message.content ? (
        <div className={streaming ? 'kl-word-in' : ''}>
          <Markdown text={message.content} />
        </div>
      ) : streaming ? (
        <div className="flex items-center gap-2 text-mut"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Thinking…</div>
      ) : null}
      {message.error && (
        <div role="alert" className="mt-1 flex items-start gap-2 text-[13px] text-dng">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>KALKI couldn't answer. <span className="text-mut">{message.error}</span></span>
        </div>
      )}
      {(message.done || message.failed) && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-faint">
          {timeLabel && <span className="font-mono">{timeLabel}</span>}
          {message.model && <span>{message.model}</span>}
          {message.content && (
            <button
              type="button"
              onClick={copyText}
              className="inline-flex items-center gap-1 text-mut hover:text-text"
              title="Copy response"
            >
              {copied ? <Check size={12} className="text-ok" /> : <Copy size={12} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
          {message.content && (
            <button
              type="button"
              onClick={() => { play('tick'); kalki().voice.say?.(message.content) }}
              className="inline-flex items-center gap-1 text-mut hover:text-text"
              title="Replay voice response"
            >
              <Volume2 size={12} />
              <span>Replay</span>
            </button>
          )}
          {!anyStreaming && (
            <button
              type="button"
              onClick={() => { play('tick'); void retry(message.id) }}
              className="inline-flex items-center gap-1 text-mut hover:text-text"
              title="Retry response"
            >
              <RotateCcw size={12} />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function MessageList() {
  const messages = useStore((s) => s.messages)
  const streamingId = useStore((s) => s.streamingId)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages])
  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[820px] flex-col gap-6 px-8 py-8" aria-live="polite">
        {messages.map((m) => <Row key={m.id} message={m} streaming={m.id === streamingId} />)}
        <div ref={end} />
      </div>
    </div>
  )
}

export function Composer({ autoFocus = false, compact = false }: { autoFocus?: boolean; compact?: boolean }) {
  const [text, setText] = useState('')
  const send = useStore((s) => s.send)
  const stop = useStore((s) => s.stop)
  const streaming = useStore((s) => !!s.streamingId)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { if (autoFocus) area.current?.focus() }, [autoFocus])

  const submit = () => {
    if (!text.trim() || streaming || !ready) return
    send(text)
    setText('')
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className={compact ? 'mx-auto w-full max-w-[660px]' : 'mx-auto w-full max-w-[820px] px-8 pb-6'}>
      <div className="surface-soft flex items-end gap-2 rounded-2xl border border-[#f7c873]/18 p-2 pl-4 shadow-[0_8px_24px_rgba(0,0,0,0.22)] transition-colors focus-within:border-[#f7c873]/55">
        <label htmlFor="composer" className="sr-only">Ask KALKI</label>
        <textarea
          id="composer"
          ref={area}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder={ready ? 'Ask KALKI anything' : "Waiting for KALKI's service…"}
          className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[14px] leading-5 text-text outline-none placeholder:text-faint"
        />
        {streaming ? (
          <button type="button" onClick={stop} aria-label="Stop" className="grid size-9 place-items-center rounded-xl bg-float text-text hover:bg-lst">
            <Square size={14} fill="currentColor" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" onClick={submit} disabled={!text.trim() || !ready} aria-label="Send"
            className="grid size-9 place-items-center rounded-xl bg-fil text-on-fil disabled:bg-float disabled:text-faint">
            <ArrowUp size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
