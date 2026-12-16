/**
 * Chat conversation view:
 * - User messages (right) and assistant replies (left) with Markdown & timestamps
 * - Copy, Retry response, and Replay voice buttons
 * - Interactive 6-state Action Cards (pending, running, completed, failed, cancelled, waiting)
 *   with inline Approve / Deny actions
 * - Obsidian + Ember Composer supporting voice toggle, real file/image attachments, and screen analysis
 */
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import {
  AlertTriangle, Ban, Check, Clock, Copy, FileText, Loader2, Mic, Monitor,
  Paperclip, RotateCcw, Send, ShieldAlert, Sparkles, Square, Volume2, X,
} from 'lucide-react'
import { kalki, type ToolCard } from '@/lib/bridge'
import { saveThread, useStore, type Message } from '@/state/store'
import { play } from '@/audio/sfx'
import { FixButton } from './FixButton'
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
    <div className={`kl-content-in rounded-xl border ${meta.border} bg-raised/90 px-3 py-2 text-[12.5px]`}>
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
        <div className="surface-pill max-w-[75%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[14px] leading-6 text-text">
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
          <span>{message.content ? 'Incomplete answer.' : 'Reply ended.'} <span className="text-mut">{message.error}</span></span>
        </div>
      )}
      {(message.done || message.failed) && !streaming && (
        <FixButton text={message.error || message.content} onRetry={anyStreaming ? undefined : () => void retry(message.id)} className="mt-2" />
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
  const saveFailed = useStore((s) => s.saveErrorFor === s.threadId)
  const messages = useStore((s) => s.messages)
  const streamingId = useStore((s) => s.streamingId)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages])
  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[820px] flex-col gap-6 px-8 py-8" aria-live="polite">
        {messages.map((m) => <Row key={m.id} message={m} streaming={m.id === streamingId} />)}
        {saveFailed && !streamingId && (
          <div role="alert" className="text-sm text-dng">
            This chat hasn’t been saved. Retry before leaving.
            <button className="ml-2 underline" onClick={() => void saveThread()}>Retry save</button>
          </div>
        )}
        <div ref={end} />
      </div>
    </div>
  )
}

interface AttachedItem {
  name: string
  kind: 'text' | 'image'
  textContent?: string
  imageDataUrl?: string
  sizeLabel: string
}

export function Composer({
  autoFocus = false,
  compact = false,
  hero = false,
  talkLabel = 'Mic',
  listening = false,
  onSubmitted,
}: {
  autoFocus?: boolean
  compact?: boolean
  hero?: boolean
  talkLabel?: string
  listening?: boolean
  onSubmitted?: () => void
}) {
  const [text, setText] = useState('')
  const [attachment, setAttachment] = useState<AttachedItem | null>(null)
  const [attaching, setAttaching] = useState(false)
  const send = useStore((s) => s.send)
  const stop = useStore((s) => s.stop)
  const streaming = useStore((s) => !!s.streamingId)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const area = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (autoFocus) area.current?.focus() }, [autoFocus])

  const submit = async () => {
    const clean = text.trim()
    if ((!clean && !attachment) || streaming || !ready || attaching) return

    let finalPrompt = clean
    if (attachment) {
      if (attachment.kind === 'text' && attachment.textContent) {
        finalPrompt = `${clean || `Summarize and analyze "${attachment.name}"`}\n\n[Attached file: ${attachment.name}]\n${attachment.textContent.slice(0, 12000)}`
      } else if (attachment.kind === 'image' && attachment.imageDataUrl) {
        setAttaching(true)
        const vRes = await kalki().post<{ ok?: boolean; reply?: string; error?: string }>('/api/vision/image', {
          image: attachment.imageDataUrl,
          question: clean || 'Describe and analyze everything visible in this image.',
          quiet: true,
        })
        setAttaching(false)
        const desc = vRes.ok && vRes.data?.reply
          ? vRes.data.reply
          : `Image attached (${attachment.name}); describe or ask follow-up.`
        finalPrompt = `${clean || `Analyze "${attachment.name}"`}\n\n[Image Vision Context — ${attachment.name}]\n${desc}`
      }
      setAttachment(null)
    }

    if (!finalPrompt.trim()) return
    setText('')
    void send(finalPrompt, attachment ? undefined : 'typed')
    onSubmitted?.()
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void submit()
    }
  }

  const onPickFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const kb = Math.max(1, Math.round(file.size / 1024))
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAttachment({ name: file.name, kind: 'image', imageDataUrl: reader.result, sizeLabel })
        }
      }
      reader.readAsDataURL(file)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachment({ name: file.name, kind: 'text', textContent: reader.result, sizeLabel })
      }
    }
    reader.readAsText(file)
  }

  const triggerScreenAnalyze = () => {
    if (!ready || streaming) return
    play('tick')
    const clean = text.trim()
    setText('')
    void send(clean ? `${clean} (inspect my screen right now)` : "What's on my screen right now? Inspect and summarize cleanly.")
    onSubmitted?.()
  }

  const triggerVoiceToggle = () => {
    if (!ready) return
    play('tick')
    kalki().voice.toggle()
  }

  const canSend = (Boolean(text.trim()) || Boolean(attachment)) && ready && !attaching

  return (
    <div className={hero ? 'w-full' : compact ? 'mx-auto w-full max-w-[680px]' : 'mx-auto w-full max-w-[820px] px-8 pb-6'}>
      <div className={`rounded-2xl border bg-raised transition-colors focus-within:border-fil/55 ${
        hero
          ? 'border-line p-4 shadow-[0_12px_36px_rgba(0,0,0,0.34)]'
          : 'border-line p-2.5 pl-4 shadow-[0_8px_24px_rgba(0,0,0,0.22)]'
      }`}>
        <div className="flex items-start gap-2.5">
          {hero && (
            <span className="mt-1 grid size-6 shrink-0 place-items-center rounded-md bg-fil/15 text-fil" aria-hidden="true">
              <Sparkles size={14} />
            </span>
          )}
          <label htmlFor="composer" className="sr-only">Ask KALKI</label>
          <textarea
            id="composer"
            ref={area}
            rows={hero ? 2 : 1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder={ready ? 'Ask KALKI anything…' : "Waiting for KALKI's engine…"}
            className={`no-focus-ring max-h-40 flex-1 resize-none bg-transparent text-[14px] leading-6 text-text outline-none placeholder:text-faint ${
              hero ? 'min-h-[50px] pt-0.5' : 'min-h-[34px] py-1.5'
            }`}
          />
        </div>

        {attachment && (
          <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-fil/30 bg-fil/10 px-2.5 py-1 text-[12px] text-t2">
            {attachment.kind === 'image' && attachment.imageDataUrl ? (
              <img src={attachment.imageDataUrl} alt="" className="size-5 rounded object-cover" />
            ) : (
              <FileText size={13} className="text-fil" />
            )}
            <span className="max-w-[200px] truncate">{attachment.name}</span>
            <span className="font-mono text-[10.5px] text-mut">{attachment.sizeLabel}</span>
            <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment" className="text-mut hover:text-text">
              <X size={12} />
            </button>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".txt,.md,.json,.py,.ts,.tsx,.js,.jsx,.csv,.log,.html,.css,.yml,.yaml,.png,.jpg,.jpeg,.webp"
          onChange={onPickFile}
        />

        <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={triggerVoiceToggle}
              disabled={!ready}
              title={listening ? 'Finish speaking' : 'Voice input'}
              aria-label="Voice input"
              className={`kl-btn-press grid size-8 place-items-center rounded-lg transition-colors disabled:opacity-35 ${
                listening ? 'bg-fil/20 text-fil' : 'text-mut hover:bg-overlay hover:text-text'
              }`}
            >
              <Mic size={15} className={listening ? 'animate-pulse' : ''} />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!ready}
              title="Attach text, code, markdown or image"
              aria-label="Attach file"
              className="kl-btn-press grid size-8 place-items-center rounded-lg text-mut transition-colors hover:bg-overlay hover:text-text disabled:opacity-35"
            >
              <Paperclip size={15} />
            </button>
            <button
              type="button"
              onClick={triggerScreenAnalyze}
              disabled={!ready || streaming}
              title="Analyse active screen"
              aria-label="Analyse active screen"
              className="kl-btn-press grid size-8 place-items-center rounded-lg text-mut transition-colors hover:bg-overlay hover:text-text disabled:opacity-35"
            >
              <Monitor size={15} />
            </button>
          </div>

          <div className="flex items-center gap-3">
            {hero && (
              <button
                type="button"
                onClick={triggerVoiceToggle}
                disabled={!ready}
                className="hidden items-center gap-1.5 text-[12px] text-mut transition-colors hover:text-t2 sm:inline-flex"
              >
                <span>Hold</span>
                <Mic size={13} className="text-t2" aria-hidden="true" />
                <span>{talkLabel === 'Mic' ? 'to talk' : `${talkLabel} to talk`}</span>
              </button>
            )}
            {streaming ? (
              <button type="button" onClick={stop} aria-label="Stop generating" className="kl-btn-press grid size-8 place-items-center rounded-lg bg-float text-text hover:bg-lst">
                <Square size={13} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void submit()}
                disabled={!canSend}
                aria-label="Send message"
                className="kl-btn-press grid size-8 place-items-center rounded-lg bg-fil text-on-fil transition-opacity hover:brightness-110 disabled:bg-overlay disabled:text-faint"
              >
                {attaching ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
