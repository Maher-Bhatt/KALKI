/**
 * Answers, kept calm: your words on the right, KALKI's on the left as plain text with no
 * bubble, tool steps as quiet lines above the answer.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, ArrowUp, Check, Loader2, Square, X } from 'lucide-react'
import { useStore, type Message } from '@/state/store'
import type { ToolCard } from '@/lib/bridge'
import { Markdown } from './Markdown'

const TOOL_WORD: Record<ToolCard['status'], string> = {
  done: '',
  waiting: 'Waiting for your approval',
  refused: 'Not allowed',
  failed: "Didn't work",
}

function ToolLine({ tool }: { tool: ToolCard }) {
  const Icon = tool.status === 'done' ? Check : tool.status === 'refused' ? X : AlertTriangle
  const tone = tool.status === 'done' ? 'text-mut' : 'text-warn'
  return (
    <div className={`kl-content-in flex items-center gap-2 text-[12.5px] ${tone}`}>
      <Icon size={13} className={tool.status === 'done' ? 'text-ok' : ''} aria-hidden="true" />
      <span>{tool.label}</span>
      {tool.detail && <span className="truncate text-faint">— {tool.detail}</span>}
      {TOOL_WORD[tool.status] && <span className="text-faint">· {TOOL_WORD[tool.status]}</span>}
    </div>
  )
}

function Row({ message, streaming }: { message: Message; streaming: boolean }) {
  if (message.role === 'user') {
    return (
      <div className="kl-content-in flex justify-end">
        <div className="max-w-[75%] whitespace-pre-wrap rounded-2xl bg-white/8 px-4 py-2 text-[14px] leading-6 text-text shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
          {message.content}
        </div>
      </div>
    )
  }
  return (
    <div className="kl-content-in max-w-[78ch] text-[14.5px] leading-[1.7] text-t2">
      {message.content ? (
        <div className={streaming ? 'kl-word-in' : ''}>
          <Markdown text={message.content} />
        </div>
      ) : streaming ? (
        <div className="flex items-center gap-2 text-mut"><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Thinking…</div>
      ) : null}
      {message.tools && message.tools.length > 0 && (
        <div className="mt-2.5 space-y-1 border-l border-white/10 pl-3">{message.tools.map((t, i) => <ToolLine key={i} tool={t} />)}</div>
      )}
      {message.error && (
        <div role="alert" className="mt-1 flex items-start gap-2 text-[13px] text-dng">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>KALKI couldn't answer. <span className="text-mut">{message.error}</span></span>
        </div>
      )}
      {message.done && message.model && <div className="mt-1 text-[11px] text-faint">{message.model}</div>}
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

export function Composer({ autoFocus = false }: { autoFocus?: boolean }) {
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
    <div className="mx-auto w-full max-w-[820px] px-8 pb-6">
      <div className="flex items-end gap-2 rounded-2xl bg-white/5 p-2 pl-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09),0_10px_30px_rgba(0,0,0,0.25)] focus-within:shadow-[inset_0_0_0_1px_rgba(255,227,184,0.35),0_10px_30px_rgba(0,0,0,0.25)]">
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
