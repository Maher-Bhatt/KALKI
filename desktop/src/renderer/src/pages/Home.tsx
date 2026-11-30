/**
 * Home is voice-first: the orb and one line saying what KALKI is doing. Switch to chat to
 * read and type. Sending anything switches to chat so the answer is visible.
 */
import { AudioLines, MessageSquare, RotateCw } from 'lucide-react'
import { useStore } from '@/state/store'
import { voicePhase, phaseLine } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { StatusChips } from '@/components/StatusChips'
import { Composer, MessageList } from '@/components/Conversation'

function ServiceProblem() {
  const sidecar = useStore((s) => s.sidecar)
  if (sidecar.phase !== 'failed') return null
  return (
    <div role="alert" className="mx-auto mt-4 flex max-w-[560px] items-center gap-3 rounded-xl border border-dng/40 bg-dng/10 px-4 py-3 text-[13px] text-t2">
      <span className="flex-1">{sidecar.detail || "KALKI's service stopped."}</span>
      <button type="button" onClick={() => location.reload()} className="inline-flex items-center gap-1.5 rounded-lg bg-float px-3 py-1.5 text-text hover:bg-lst">
        <RotateCw size={13} aria-hidden="true" /> Reload
      </button>
    </div>
  )
}

export function Home() {
  const mode = useStore((s) => s.homeMode)
  const setMode = useStore((s) => s.setHomeMode)
  const status = useStore((s) => s.status)
  const streaming = useStore((s) => !!s.streamingId)
  const hasMessages = useStore((s) => s.messages.length > 0)
  const phase = voicePhase(status, streaming)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 px-5 py-3">
        <StatusChips />
        <button type="button" onClick={() => setMode(mode === 'voice' ? 'chat' : 'voice')}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-ls px-3 py-1.5 text-[12.5px] text-t2 hover:bg-raised">
          {mode === 'voice' ? <><MessageSquare size={14} aria-hidden="true" /> Chat</> : <><AudioLines size={14} aria-hidden="true" /> Voice</>}
        </button>
      </div>
      <ServiceProblem />

      {mode === 'voice' ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 pb-10">
          <Orb phase={phase} level={status?.micLevel ?? 0} />
          <p className="text-[14px] text-mut" role="status" aria-live="polite">{phaseLine(phase, status)}</p>
          {hasMessages && (
            <button type="button" onClick={() => setMode('chat')} className="text-[12.5px] text-faint underline decoration-line underline-offset-4 hover:text-mut">
              Show the conversation
            </button>
          )}
          <div className="w-full max-w-[640px]"><Composer /></div>
        </div>
      ) : (
        <>
          {hasMessages ? <MessageList /> : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <p className="font-display text-[22px] text-text">What can I do for you{status?.title ? `, ${status.title}` : ''}?</p>
              <p className="text-[13px] text-mut">Ask a question, give a task, or say “brief me”.</p>
            </div>
          )}
          <Composer autoFocus />
        </>
      )}
    </div>
  )
}
