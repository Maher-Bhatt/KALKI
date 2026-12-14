import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { say } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { TOUR, clampStop } from '@/lib/appTour'
import type { Page } from './Shell'

/**
 * The guided app tour: a card in the corner that opens each page in turn. KALKI says each
 * stop's line (unless speech is muted), the notch shows it, and the pet strikes a pose.
 * Keyboard: Right/Enter next, Left back, Esc ends it. Finishing or skipping saves appTourDone.
 */
export function AppTour({ onPage, onClose }: { onPage: (p: Page) => void; onClose: () => void }) {
  const [i, setI] = useState(0)
  const stop = TOUR[i]
  const last = i === TOUR.length - 1
  const closing = useRef(false)
  // The parent's onPage changes identity on every render; only a new stop should re-run this.
  const onPageRef = useRef(onPage)
  useEffect(() => { onPageRef.current = onPage }, [onPage])

  useEffect(() => {
    onPageRef.current(stop.page)
    kalki().pet.cue({ pose: stop.pose })
    void kalki().tour?.caption?.(stop.pill)
    void say(stop.say)
  }, [stop])

  const end = useCallback(() => {
    if (closing.current) return
    closing.current = true
    void kalki().tour?.caption?.('')
    void kalki().prefs.set({ appTourDone: true })
    onClose()
  }, [onClose])

  const go = useCallback((d: number) => {
    play('tick')
    if (d > 0 && last) { end(); return }
    setI((n) => clampStop(n + d))
  }, [last, end])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')
      if (e.key === 'Escape') end()
      else if (!typing && (e.key === 'ArrowRight' || e.key === 'Enter')) go(1)
      else if (!typing && e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, end])

  return (
    <div
      role="dialog"
      aria-label={`App tour, stop ${i + 1} of ${TOUR.length}: ${stop.title}`}
      className="kl-tour-card fixed bottom-6 right-6 z-[60] w-[360px] rounded-2xl border border-line bg-raised/95 p-4 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center gap-2">
        <Sparkles size={15} className="text-accent" aria-hidden="true" />
        <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-faint">Tour · {i + 1} / {TOUR.length}</span>
        <button type="button" onClick={end} aria-label="End the tour" className="ml-auto rounded-md p-1 text-mut hover:bg-white/5 hover:text-text">
          <X size={15} />
        </button>
      </div>
      <h2 className="m-0 mt-2 font-display text-[17px] font-semibold text-text">{stop.title}</h2>
      <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-t2" aria-live="polite">{stop.body}</p>
      {stop.tryIt && (
        <p className="m-0 mt-2.5 text-[12px] text-mut">
          Try saying <span className="rounded-md bg-inset px-1.5 py-0.5 font-mono text-[11.5px] text-text">{stop.tryIt}</span>
        </p>
      )}
      <div className="mt-3.5 flex items-center gap-1" aria-hidden="true">
        {TOUR.map((t, n) => (
          <span key={t.page} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${n <= i ? 'bg-accent' : 'bg-white/10'}`} />
        ))}
      </div>
      <div className="mt-3.5 flex items-center gap-2">
        <button type="button" onClick={end} className="text-[12px] text-faint hover:text-mut">Skip tour</button>
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={i === 0}
          className="ml-auto flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] text-t2 hover:bg-white/5 disabled:opacity-40"
        >
          <ArrowLeft size={13} /> Back
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          autoFocus
          className="flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-medium text-[#0b0b0c] hover:brightness-110"
        >
          {last ? 'Finish' : 'Next'} {!last && <ArrowRight size={13} />}
        </button>
      </div>
    </div>
  )
}

/** The once-only invitation that starts the tour, shown after the 15-second notch tour. */
export function AppTourInvite({ onStart, onLater }: { onStart: () => void; onLater: () => void }) {
  return (
    <div role="dialog" aria-label="Take the app tour" className="kl-tour-card fixed bottom-5 left-5 right-5 sm:left-auto z-[60] w-auto sm:w-[340px] max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line bg-raised/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-center gap-2">
        <Sparkles size={15} className="text-accent" aria-hidden="true" />
        <span className="text-[14px] font-semibold text-text">Want the one-minute tour?</span>
      </div>
      <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-t2">
        KALKI and your pet walk you through every part of the app, one page at a time. You can replay it from Settings.
      </p>
      <div className="mt-3.5 flex items-center justify-end gap-2">
        <button type="button" onClick={onLater} className="rounded-lg px-2.5 py-1.5 text-[12.5px] text-mut hover:bg-overlay">Not now</button>
        <button type="button" onClick={onStart} autoFocus className="rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-medium text-on-fil hover:brightness-110">
          Start the tour
        </button>
      </div>
    </div>
  )
}

/** Shown once after an update installed: the version and its release notes. */
export function WhatsNew({ version, notes, onClose }: { version: string; notes: string; onClose: () => void }) {
  return (
    <div role="dialog" aria-label={`What's new in KALKI ${version}`} className="kl-tour-card fixed bottom-5 left-5 right-5 sm:left-auto z-[60] flex max-h-[calc(100vh-2.5rem)] w-auto sm:w-[360px] max-w-[calc(100vw-2.5rem)] flex-col rounded-2xl border border-line bg-raised/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-center gap-2">
        <Sparkles size={15} className="text-accent" aria-hidden="true" />
        <span className="text-[14px] font-semibold text-text">You're on KALKI {version}</span>
        <button type="button" onClick={onClose} aria-label="Close" className="ml-auto rounded-md p-1 text-mut hover:bg-overlay hover:text-text">
          <X size={15} />
        </button>
      </div>
      <p className="scroll-quiet m-0 mt-2 min-h-0 flex-1 overflow-auto whitespace-pre-line text-[12.5px] leading-relaxed text-t2">
        {notes || 'Fixes and improvements throughout the app.'}
      </p>
      <div className="mt-3 flex shrink-0 justify-end">
        <button type="button" onClick={onClose} autoFocus className="rounded-lg bg-accent px-3 py-1.5 text-[12.5px] font-medium text-on-fil hover:brightness-110">Got it</button>
      </div>
    </div>
  )
}
