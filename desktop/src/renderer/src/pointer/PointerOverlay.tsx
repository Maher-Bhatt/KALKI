import { useUiLanguage } from '@/lib/uiText'
/**
 * Transparent click-through full-display Pointer Overlay (?win=pointer).
 * Animates KALKI's luminous companion flying cleanly to the highlighted UI control,
 * extending a crisp vector pointer + pulsing spotlight box with readable step cue.
 */
import { useEffect, useRef, useState } from 'react'
import { kalki, type GuideState, type NumbersState } from '@/lib/bridge'
import './pointer.css'

export type PointerGuidePayload = GuideState

function easeOutPow(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - clamped, 2.4)
}

export function PointerOverlay() {
  useUiLanguage()
  const [guide, setGuide] = useState<PointerGuidePayload>({ active: false })
  const [numbers, setNumbers] = useState<NumbersState>({ active: false, badges: [] })
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stateRef = useRef<{
    curX: number
    curY: number
    fromX: number
    fromY: number
    toX: number
    toY: number
    flightStart: number
    flightDur: number
    arrived: boolean
    pointerExtend: number
    trail: Array<{ x: number; y: number; age: number }>
  }>({
    curX: window.innerWidth - 180,
    curY: window.innerHeight - 180,
    fromX: window.innerWidth - 180,
    fromY: window.innerHeight - 180,
    toX: window.innerWidth - 180,
    toY: window.innerHeight - 180,
    flightStart: 0,
    flightDur: 340,
    arrived: true,
    pointerExtend: 0,
    trail: [],
  })

  useEffect(() => {
    document.documentElement.classList.add('pointer-mode')
    const off = kalki().guide?.onState((next) => {
      setGuide(next)
      const st = stateRef.current
      const homeX = next.homeLocalDip ? next.homeLocalDip.x + 56 : window.innerWidth - 140
      const homeY = next.homeLocalDip ? next.homeLocalDip.y + 56 : window.innerHeight - 140
      if (next.active && next.anchorLocalDip) {
        const destX = next.anchorLocalDip.x + 74
        const destY = next.anchorLocalDip.y + 74
        const dist = Math.hypot(destX - st.curX, destY - st.curY)
        st.fromX = st.curX
        st.fromY = st.curY
        st.toX = destX
        st.toY = destY
        st.flightDur = Math.max(170, Math.min(460, dist * 0.42))
        st.flightStart = performance.now()
        st.arrived = false
        st.pointerExtend = 0
      } else if (!next.active) {
        const dist = Math.hypot(homeX - st.curX, homeY - st.curY)
        st.fromX = st.curX
        st.fromY = st.curY
        st.toX = homeX
        st.toY = homeY
        st.flightDur = Math.max(180, Math.min(380, dist * 0.35))
        st.flightStart = performance.now()
        st.arrived = false
        st.pointerExtend = 0
      }
    })
    const offNumbers = kalki().guide?.onNumbers?.((next) => {
      setNumbers(next)
    })
    void kalki().guide?.getState().then((s) => {
      if (s) setGuide(s)
    })
    void kalki().guide?.getNumbersState?.().then((n) => {
      if (n) setNumbers(n)
    })
    return () => {
      off?.()
      offNumbers?.()
      document.documentElement.classList.remove('pointer-mode')
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let last = performance.now()

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now

      const dpr = Math.max(1, window.devicePixelRatio || 1)
      const w = window.innerWidth
      const h = window.innerHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const st = stateRef.current
      if (!st.arrived) {
        const rawT = (now - st.flightStart) / st.flightDur
        const eased = easeOutPow(rawT)
        st.curX = st.fromX + (st.toX - st.fromX) * eased
        st.curY = st.fromY + (st.toY - st.fromY) * eased
        st.trail.push({ x: st.curX, y: st.curY, age: 0 })
        if (rawT >= 1) {
          st.curX = st.toX
          st.curY = st.toY
          st.arrived = true
        }
      }

      // Decay motion wake particles
      for (let i = st.trail.length - 1; i >= 0; i--) {
        st.trail[i].age += dt
        if (st.trail[i].age > 0.36) st.trail.splice(i, 1)
      }

      if (guide.active && st.arrived && guide.boxLocalDip) {
        st.pointerExtend = Math.min(1, st.pointerExtend + dt * 6.5)
      } else {
        st.pointerExtend = Math.max(0, st.pointerExtend - dt * 8)
      }

      const showSomething = guide.active || !st.arrived || st.trail.length > 0
      if (!showSomething) {
        // Park the animation loop when idle; [guide] effect restarts it when needed.
        return
      }

      // 1. Target spotlight bounding box & corner ticks
      const box = guide.active ? guide.boxLocalDip : null
      if (box) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.0055)
        ctx.save()
        ctx.fillStyle = `rgba(217, 155, 67, ${0.07 + pulse * 0.06})`
        ctx.strokeStyle = `rgba(242, 189, 102, ${0.65 + pulse * 0.3})`
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.roundRect(box.x - 4, box.y - 4, box.width + 8, box.height + 8, 10)
        ctx.fill()
        ctx.stroke()

        // Outer soft halo wave
        const ringPad = 6 + pulse * 8
        ctx.strokeStyle = `rgba(242, 189, 102, ${(1 - pulse) * 0.35})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.roundRect(box.x - ringPad, box.y - ringPad, box.width + ringPad * 2, box.height + ringPad * 2, 13)
        ctx.stroke()
        ctx.restore()
      }

      // 2. Luminous flight wake
      for (const p of st.trail) {
        const alpha = (1 - p.age / 0.36) * 0.45
        const rad = 8 * (1 - p.age / 0.36) + 2
        ctx.fillStyle = `rgba(242, 189, 102, ${alpha})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2)
        ctx.fill()
      }

      // 3. Laser/pointer ray extending from companion core toward target tip
      const tip = guide.pointerTipLocalDip ?? (box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null)
      if (guide.active && tip && st.pointerExtend > 0.02) {
        const px = st.curX + (tip.x - st.curX) * easeOutPow(st.pointerExtend)
        const py = st.curY + (tip.y - st.curY) * easeOutPow(st.pointerExtend)
        ctx.save()
        const grad = ctx.createLinearGradient(st.curX, st.curY, px, py)
        grad.addColorStop(0, 'rgba(217, 155, 67, 0.25)')
        grad.addColorStop(1, 'rgba(255, 224, 150, 0.96)')
        ctx.strokeStyle = grad
        ctx.lineWidth = 2.6
        ctx.lineCap = 'round'
        ctx.setLineDash([6, 4])
        ctx.beginPath()
        ctx.moveTo(st.curX, st.curY)
        ctx.lineTo(px, py)
        ctx.stroke()
        ctx.setLineDash([])

        // Pointer tip diamond
        ctx.fillStyle = '#ffe5a3'
        ctx.beginPath()
        ctx.arc(px, py, 5.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // 4. Original KALKI Guide Beacon Sprite (geometric warm-gold + obsidian facet core)
      const hoverY = st.arrived ? Math.sin(now * 0.0042) * 3.5 : 0
      const bx = st.curX
      const by = st.curY + hoverY
      const tilt = st.arrived ? 0 : Math.max(-0.26, Math.min(0.26, (st.toX - st.curX) * 0.0022))

      ctx.save()
      ctx.translate(bx, by)
      ctx.rotate(tilt)

      // Ambient halo
      const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, 34)
      halo.addColorStop(0, 'rgba(242, 189, 102, 0.42)')
      halo.addColorStop(1, 'rgba(242, 189, 102, 0)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(0, 0, 34, 0, Math.PI * 2)
      ctx.fill()

      // Orbiting telemetry ring
      ctx.save()
      ctx.rotate(now * 0.0014)
      ctx.strokeStyle = 'rgba(242, 189, 102, 0.72)'
      ctx.lineWidth = 1.6
      ctx.setLineDash([12, 8])
      ctx.beginPath()
      ctx.arc(0, 0, 23, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Sleek obsidian crest pill + inner amber core
      ctx.fillStyle = '#141312'
      ctx.strokeStyle = 'rgba(245, 200, 120, 0.9)'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.roundRect(-16, -14, 32, 28, 12)
      ctx.fill()
      ctx.stroke()

      // Expressive glowing eyes inside the crest (look toward target if pointing)
      const lookX = tip ? Math.max(-3.2, Math.min(3.2, (tip.x - bx) * 0.02)) : 0
      const lookY = tip ? Math.max(-2.2, Math.min(2.2, (tip.y - by) * 0.02)) : 0
      ctx.fillStyle = '#f5c469'
      ctx.beginPath()
      ctx.arc(-5.5 + lookX, -1 + lookY, 2.7, 0, Math.PI * 2)
      ctx.arc(5.5 + lookX, -1 + lookY, 2.7, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      raf = requestAnimationFrame(render)
    }

    raf = requestAnimationFrame(render)
    return () => cancelAnimationFrame(raf)
  }, [guide])

  const cardStyle = (() => {
    if (!guide.active || !guide.anchorLocalDip || !guide.instruction) return undefined
    const a = guide.anchorLocalDip
    const w = 276
    const x = Math.max(16, Math.min(window.innerWidth - w - 16, a.side === 'left' ? a.x - 140 : a.x + 12))
    const above = a.y > window.innerHeight - 210
    const y = above ? Math.max(16, a.y - 102) : Math.min(window.innerHeight - 130, a.y + 118)
    return { left: `${x}px`, top: `${y}px`, width: `${w}px` }
  })()

  return (
    <div className="pointer-root" aria-hidden="true">
      <canvas ref={canvasRef} className="pointer-canvas" />
      {numbers.active && numbers.badges?.map((b) => (
        <span
          key={`${b.number}-${b.id}`}
          className="pointer-number-badge"
          style={{ left: `${b.xDip}px`, top: `${b.yDip}px` }}
        >
          {b.number}
        </span>
      ))}
      {guide.active && guide.instruction && cardStyle && (
        <div className="pointer-card" style={cardStyle}>
          <div className="pointer-card-head">
            <span className="pointer-badge">
              {guide.status === 'locating'
                ? 'Scanning…'
                : guide.status === 'paused'
                  ? 'Paused'
                  : guide.autoRun
                    ? `Auto · Step ${guide.stepIndex ?? 1}`
                    : `Step ${guide.stepIndex ?? 1}`}
            </span>
            {guide.targetLabel && <span className="pointer-target">{guide.targetLabel}</span>}
          </div>
          <p className="pointer-text">{guide.instruction}</p>
          <span className="pointer-hint">
            {guide.status === 'paused'
              ? (guide.pauseReason || 'Paused — confirm in Notch to continue')
              : guide.autoRun
                ? (guide.action === 'type'
                    ? 'Auto-typing soon — move mouse or say Stop to pause'
                    : 'Auto-running — move mouse or say Stop to pause')
                : 'Click the highlighted control to continue'}
          </span>
        </div>
      )}
    </div>
  )
}
