import { useUiLanguage } from '@/lib/uiText'
/**
 * Privacy-first abstract pixel-glitch overlay rendered during the 3-second rage-lock countdown.
 * Draws purely procedural pixel tear strips & chromatic blocks (ZERO desktopCapturer screenshots)
 * and keeps the centered Cancel Lock (Esc) button interactive while clicking elsewhere passes through.
 */
import { useEffect, useRef, useState } from 'react'
import { kalki, type RageState } from '../lib/bridge'

const INITIAL_STATE: RageState = {
  phase: 'countdown',
  remainingSec: 3,
  preview: false,
  cooldownUntil: 0,
  lastOutcome: '',
  lastErrorCode: null,
  reason: 'Poked repeatedly',
  lockRequestedAt: null,
  lockObservedAt: null,
}

export function GlitchOverlay() {
  useUiLanguage()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const [rage, setRage] = useState<RageState>(INITIAL_STATE)
  const rageRef = useRef<RageState>(INITIAL_STATE)
  rageRef.current = rage

  // Sync live countdown & phase transitions from Electron main process.
  useEffect(() => {
    void kalki().pet.rageStatus?.().then((s) => {
      if (s && s.phase !== 'idle') setRage(s)
    })
    const off = kalki().pet.onRageState?.((next) => setRage(next))
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void kalki().pet.rageCancel?.('Cancelled with Escape')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      off?.()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  // Keep only the Cancel Lock button clickable so other mouse events remain unblocked.
  useEffect(() => {
    const syncRect = () => {
      const btn = cancelBtnRef.current
      if (!btn) {
        kalki().overlay.rects([])
        return
      }
      const r = btn.getBoundingClientRect()
      kalki().overlay.rects([[Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]])
    }
    syncRect()
    const ro = new ResizeObserver(syncRect)
    if (cancelBtnRef.current) ro.observe(cancelBtnRef.current)
    window.addEventListener('resize', syncRect)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', syncRect)
      kalki().overlay.rects([])
    }
  }, [rage.phase])

  // Procedural pixel-tear / scanline canvas (~28 fps cap for low CPU/GPU load).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    let raf = 0
    let lastDraw = 0
    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw)
      if (ts - lastDraw < 35) return
      lastDraw = ts

      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)

      // Subtle translucent dark veil — transparent enough to stay aware of the desktop.
      const urgency = rageRef.current.phase === 'locking' ? 1 : Math.max(0.4, (4 - rageRef.current.remainingSec) / 3)
      ctx.fillStyle = `rgba(9, 9, 11, ${0.22 + urgency * 0.14})`
      ctx.fillRect(0, 0, w, h)

      // Crisp horizontal scanlines (4px stride).
      ctx.fillStyle = 'rgba(244, 240, 232, 0.035)'
      for (let y = (Math.floor(ts / 60) % 4); y < h; y += 6) {
        ctx.fillRect(0, y, w, 1)
      }

      // Procedural chromatic tear bars & pixel noise blocks (no screen pixels ever sampled).
      const bandCount = 10 + Math.floor(urgency * 14)
      for (let i = 0; i < bandCount; i++) {
        const y = Math.floor(Math.random() * h)
        const bh = 2 + Math.floor(Math.random() * 14)
        const bx = Math.floor(Math.random() * w * 0.85)
        const bw = 40 + Math.floor(Math.random() * (w * 0.45))
        const roll = i % 3
        ctx.fillStyle =
          roll === 0
            ? `rgba(249, 115, 22, ${0.14 + Math.random() * 0.24})`
            : roll === 1
              ? `rgba(34, 211, 238, ${0.10 + Math.random() * 0.20})`
              : `rgba(239, 68, 68, ${0.12 + Math.random() * 0.22})`
        ctx.fillRect(bx, y, bw, bh)
      }

      // Scattered chunky 8x8 pixel corruption blocks near edges.
      for (let j = 0; j < 26; j++) {
        const px = Math.floor((Math.random() * w) / 8) * 8
        const py = Math.floor((Math.random() * h) / 8) * 8
        const size = (1 + (j % 3)) * 8
        ctx.fillStyle = j % 4 === 0 ? 'rgba(249, 115, 22, 0.36)' : 'rgba(244, 240, 232, 0.14)'
        ctx.fillRect(px, py, size, 8)
      }
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  const preview = Boolean(rage.preview)
  const locking = rage.phase === 'locking'

  return (
    <div className="fixed inset-0 select-none overflow-hidden" role="alertdialog" aria-live="assertive" aria-label="KALKI companion lock countdown">
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div className="relative z-10 flex h-full w-full items-center justify-center p-6 pointer-events-none">
        <div className="w-full max-w-[420px] rounded-2xl border border-[#f97316]/60 bg-[#09090b]/95 p-6 text-center shadow-[0_0_40px_rgba(249,115,22,0.22)]">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#f97316]/40 bg-[#f97316]/12 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#f97316]">
            {preview ? 'Preview Mode · PC Safe' : 'Companion Limit Reached'}
          </div>

          <h2 className="m-0 text-[20px] font-semibold tracking-tight text-[#f4f0e8]">
            {preview
              ? `Lock preview · ${rage.remainingSec}s (PC will NOT lock)`
              : locking
                ? 'Locking Windows workstation…'
                : `KALKI is locking Windows in ${rage.remainingSec}…`}
          </h2>

          <p className="mt-2 mb-5 text-[13px] leading-5 text-[#a6a4a0]">
            {preview
              ? 'Safe test preview of the visual glitch and Escape abort flow.'
              : 'Press Escape or click Cancel below to abort before Windows locks.'}
          </p>

          <button
            ref={cancelBtnRef}
            data-hit
            type="button"
            disabled={locking}
            onClick={() => void kalki().pet.rageCancel?.('Cancelled via button')}
            className="pointer-events-auto inline-flex min-h-[44px] min-w-[200px] items-center justify-center rounded-xl border border-[#f97316] bg-[#f97316] px-5 py-2.5 text-[14px] font-semibold text-[#09090b] transition hover:bg-[#fb923c] focus:outline-none focus:ring-2 focus:ring-[#f4f0e8] disabled:opacity-50"
          >
            Cancel Lock (Esc)
          </button>
        </div>
      </div>
    </div>
  )
}
