/**
 * KALKI's Obsidian Solar-Eclipse Orb: a dark matte eclipse core ringed by a warm
 * amber-gold corona and, when `wide` is set, dual flowing horizon silk waves.
 * ready: calm eclipse breath + gentle gliding waves. listening: reacts live to mic
 * amplitude. thinking: luminous crescent comet orbits the eclipse. speaking:
 * dual-harmonic ripples pulse across corona and ribbons. off/muted: dim stillness.
 */
import { useEffect, useRef } from 'react'
import type { VoicePhase } from '@/lib/voicePhase'

const AMBER = [249, 115, 22]
const CHAMPAGNE = [253, 186, 116]
const OBSIDIAN_CORE = '#08090c'

export function Orb({
  phase,
  level,
  size = 240,
  wide = false,
  tilt = 0,
  facing = 1,
}: {
  phase: VoicePhase
  level: number
  size?: number
  wide?: boolean
  tilt?: number
  facing?: 1 | -1
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ phase, level })
  live.current = { phase, level }

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ctx = el.getContext('2d')
    if (!ctx) return

    const width = wide ? 560 : size
    const height = size
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    el.width = width * dpr
    el.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const cx = width / 2
    const cy = height / 2
    const isLight = () => document.documentElement.dataset.theme === 'light'
    const lowEnd = document.documentElement.dataset.lowEnd === 'true'
    const points = lowEnd ? 48 : 80

    let frame = 0
    let smooth = 0
    let lastDraw = 0
    const start = performance.now()

    const rgba = (rgb: number[], a: number) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, a))})`

    const drawRibbon = (time: number, dim: boolean, p: VoicePhase, ampBoost: number) => {
      const threads = [
        { freq: 0.0155, speed: 1.05, amp: 14, phase: 0.0, alpha: 0.36, width: 1.4, color: CHAMPAGNE },
        { freq: 0.0215, speed: -0.82, amp: 10, phase: 1.9, alpha: 0.24, width: 1.0, color: AMBER },
        { freq: 0.0125, speed: 0.58, amp: 18, phase: 3.7, alpha: 0.14, width: 0.9, color: AMBER },
      ]
      const light = isLight()
      const baseScale = dim ? 0.28 : p === 'speaking' ? 1.55 + ampBoost * 1.4 : p === 'listening' ? 1.15 + ampBoost * 1.8 : p === 'thinking' ? 1.1 : 0.72

      for (const th of threads) {
        const steps = lowEnd ? 56 : 96
        const ribbonGrad = ctx.createLinearGradient(0, cy, width, cy)
        const c = light ? [196, 128, 30] : th.color
        const peakAlpha = th.alpha * (dim ? 0.35 : p === 'speaking' || p === 'listening' ? 1.25 : 0.95)
        ribbonGrad.addColorStop(0, rgba(c, 0))
        ribbonGrad.addColorStop(0.18, rgba(c, peakAlpha * 0.45))
        ribbonGrad.addColorStop(0.5, rgba(c, peakAlpha))
        ribbonGrad.addColorStop(0.82, rgba(c, peakAlpha * 0.45))
        ribbonGrad.addColorStop(1, rgba(c, 0))

        ctx.strokeStyle = ribbonGrad
        ctx.lineWidth = th.width
        ctx.beginPath()
        for (let i = 0; i <= steps; i++) {
          const t = i / steps
          const x = t * width
          const edgeFade = Math.sin(t * Math.PI)
          const carrier = Math.sin(x * th.freq + time * th.speed + th.phase)
          const harmonic = Math.cos(x * th.freq * 1.65 - time * th.speed * 0.7 + th.phase)
          const y = cy + (carrier * 0.72 + harmonic * 0.28) * th.amp * baseScale * edgeFade
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }

    const draw = (now: number) => {
      // Cap frame redraw rate cleanly (<=30fps idle/lowEnd) to keep GPU/CPU footprint minimal.
      const minStepMs = lowEnd ? 40 : 32
      if (now - lastDraw < minStepMs) {
        frame = requestAnimationFrame(draw)
        return
      }
      lastDraw = now
      const time = (now - start) / 1000
      const { phase: p, level: lvl } = live.current
      smooth += (lvl - smooth) * 0.24
      const dim = p === 'offline'
      const subtle = p === 'muted'
      const light = isLight()
      const coreGold = light ? [217, 130, 24] : AMBER
      const crestGold = light ? [245, 179, 76] : CHAMPAGNE

      ctx.clearRect(0, 0, width, height)

      // Wide ambient dual silk wave ribbons behind the eclipse sphere.
      if (wide) {
        drawRibbon(time, dim || subtle, p, smooth)
      }

      const breath = p === 'ready' || p === 'off' ? Math.sin(time * 1.45) * 1.8 : 0
      const activePulse = p === 'listening' ? smooth * 7 : p === 'speaking' ? (Math.sin(time * 7.2) * 2.2 + smooth * 5.5) : 0
      const r = (wide ? Math.min(height * 0.30, 48) : size * 0.285) + breath + activePulse * 0.45

      // Soft ambient solar bloom behind the eclipse ring.
      const bloomR = r * (dim ? 1.55 : subtle ? 1.8 : 2.18 + smooth * 0.4)
      const bloom = ctx.createRadialGradient(cx, cy + r * 0.22, r * 0.65, cx, cy, bloomR)
      bloom.addColorStop(0, rgba(crestGold, dim ? 0.08 : subtle ? 0.16 : p === 'listening' ? 0.36 + smooth * 0.18 : 0.28))
      bloom.addColorStop(0.55, rgba(coreGold, dim ? 0.03 : subtle ? 0.06 : 0.11))
      bloom.addColorStop(1, rgba(coreGold, 0))
      ctx.fillStyle = bloom
      ctx.beginPath()
      ctx.arc(cx, cy, bloomR, 0, Math.PI * 2)
      ctx.fill()

      // Outer corona halo ring with subtle organic modulation when listening/speaking.
      ctx.strokeStyle = rgba(crestGold, dim ? 0.26 : subtle ? 0.5 : 0.88)
      ctx.lineWidth = dim ? 1.4 : 2.1 + smooth * 0.8
      ctx.beginPath()
      for (let i = 0; i <= points; i++) {
        const a = (i / points) * Math.PI * 2
        const ripple =
          p === 'listening'
            ? (Math.sin(a * 3 + time * 5.5) * 3.2 + Math.cos(a * 5 - time * 4) * 2) * smooth
            : p === 'speaking'
              ? Math.sin(a * 4 + time * 6.5) * (1.2 + smooth * 2.4)
              : 0
        const px = cx + Math.cos(a) * (r + ripple)
        const py = cy + Math.sin(a) * (r + ripple)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()

      // Obsidian solar eclipse sphere interior (deep matte dark core + warm inner lower crescent bounce).
      const coreGrad = ctx.createRadialGradient(cx - r * 0.24, cy - r * 0.34, r * 0.08, cx, cy, r)
      coreGrad.addColorStop(0, light ? '#1a1e2b' : '#131622')
      coreGrad.addColorStop(0.76, OBSIDIAN_CORE)
      coreGrad.addColorStop(1, '#05060a')
      ctx.fillStyle = coreGrad
      ctx.beginPath()
      ctx.arc(cx, cy, Math.max(4, r - 1), 0, Math.PI * 2)
      ctx.fill()

      // Signature warm bottom solar crescent gleam along the lower limb of the eclipse.
      const crescent = ctx.createLinearGradient(cx - r, cy - r * 0.1, cx + r * 0.6, cy + r)
      crescent.addColorStop(0, rgba(coreGold, 0))
      crescent.addColorStop(0.45, rgba(crestGold, dim ? 0.12 : 0.55))
      crescent.addColorStop(0.75, rgba([255, 246, 224], dim ? 0.2 : 0.96))
      crescent.addColorStop(1, rgba(coreGold, 0.18))
      ctx.strokeStyle = crescent
      ctx.lineWidth = dim ? 1.5 : 3.2 + smooth * 1.4
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(cx, cy, r + 0.5, Math.PI * 0.12, Math.PI * 0.92)
      ctx.stroke()

      // State-specific active arcs inside/on the eclipse corona.
      if (p === 'thinking') {
        const arcStart = time * 2.8
        ctx.strokeStyle = rgba(crestGold, 0.95)
        ctx.lineWidth = 2.8
        ctx.beginPath()
        ctx.arc(cx, cy, r + 5, arcStart, arcStart + 1.25)
        ctx.stroke()
      } else if (p === 'speaking') {
        for (let k = 0; k < 2; k++) {
          const progress = ((time * 0.85 + k * 0.5) % 1)
          ctx.strokeStyle = rgba(crestGold, (1 - progress) * 0.42)
          ctx.lineWidth = 1.4
          ctx.beginPath()
          ctx.arc(cx, cy, r + progress * (wide ? 28 : 18), 0, Math.PI * 2)
          ctx.stroke()
        }
      } else if (p === 'listening') {
        ctx.strokeStyle = rgba(crestGold, 0.38 + smooth * 0.35)
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(cx, cy, r + 4 + Math.sin(time * 9) * (2 + smooth * 5), 0, Math.PI * 2)
        ctx.stroke()
      }

      if (!reduce || p === 'listening' || p === 'thinking' || p === 'speaking') {
        frame = requestAnimationFrame(draw)
      }
    }

    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [size, wide, phase])

  return (
    <canvas
      ref={canvas}
      className={wide ? 'block max-w-full' : 'block'}
      style={{
        width: wide ? 'min(100%, 560px)' : size,
        height: size,
        transform: tilt || facing !== 1 ? `rotate(${(tilt * 0.45).toFixed(1)}deg) scaleX(${facing})` : undefined,
        transition: 'transform 110ms ease-out',
      }}
      aria-hidden="true"
    />
  )
}
