/**
 * KALKI's filament orb: a ring of light that shows what the voice is doing.
 * ready: slow breath. listening: follows the real mic level. thinking: a travelling arc.
 * speaking: ripples outward. off/muted/offline: dim and still.
 */
import { useEffect, useRef } from 'react'
import type { VoicePhase } from '@/lib/voicePhase'

const FIL = [239, 227, 207]

export function Orb({ phase, level, size = 240 }: { phase: VoicePhase; level: number; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ phase, level })
  live.current = { phase, level }

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    el.width = size * dpr
    el.height = size * dpr
    ctx.scale(dpr, dpr)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let smooth = 0
    let frame = 0
    const c = size / 2
    const base = size * 0.3

    const isLight = () => document.documentElement.dataset.theme === 'light'
    const rgba = (a: number) => {
      const rgb = isLight() ? [62, 46, 32] : FIL
      return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`
    }

    const draw = (t: number) => {
      const { phase: p, level: lv } = live.current
      const time = reduce ? 0 : t / 1000
      smooth += (Math.min(1, Math.max(0, lv)) - smooth) * 0.2
      ctx.clearRect(0, 0, size, size)
      const dim = p === 'off' || p === 'muted' || p === 'offline'
      const light = isLight()

      // Glow behind the ring.
      const glowR = base * (1.8 + (p === 'listening' ? smooth * 0.6 : 0) + (p === 'speaking' ? 0.15 * Math.sin(time * 6) : 0))
      const glow = ctx.createRadialGradient(c, c, base * 0.4, c, c, glowR)
      glow.addColorStop(0, rgba(dim ? (light ? 0.08 : 0.05) : (light ? 0.14 : 0.2)))
      glow.addColorStop(0.55, dim ? 'rgba(226,132,58,0.04)' : (light ? 'rgba(196,100,31,0.14)' : 'rgba(226,132,58,0.12)'))
      glow.addColorStop(1, 'rgba(226,132,58,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, size, size)

      // The ring itself: breathing radius, wobble from the mic when listening.
      const breathe = p === 'ready' ? Math.sin(time * 1.4) * 2 : 0
      ctx.lineWidth = 2
      ctx.strokeStyle = rgba(dim ? (light ? 0.42 : 0.25) : 0.85)
      ctx.beginPath()
      const steps = 120
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2
        const wobble = p === 'listening' ? smooth * 10 * Math.sin(a * 6 + time * 8) : 0
        const r = base + breathe + wobble
        const x = c + Math.cos(a) * r
        const y = c + Math.sin(a) * r
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()

      if (p === 'thinking') {
        const start = time * 3.4
        ctx.lineWidth = 3
        ctx.strokeStyle = rgba(0.95)
        ctx.beginPath()
        ctx.arc(c, c, base + 9, start, start + Math.PI * 0.58)
        ctx.stroke()

        // Counter-rotating fine inner spark arc
        ctx.lineWidth = 1.4
        ctx.strokeStyle = 'rgba(226, 132, 58, 0.7)'
        ctx.beginPath()
        ctx.arc(c, c, base + 15, -time * 2.1, -time * 2.1 + Math.PI * 0.32)
        ctx.stroke()
      }

      if (p === 'speaking') {
        for (let k = 0; k < 3; k++) {
          const prog = ((time * 0.85 + k / 3) % 1)
          ctx.lineWidth = 1.6
          ctx.strokeStyle = rgba(0.55 * (1 - prog))
          ctx.beginPath()
          ctx.arc(c, c, base + 6 + prog * base * 0.65, 0, Math.PI * 2)
          ctx.stroke()
        }
        // Subtle speech harmonic shimmer
        ctx.lineWidth = 1.2
        ctx.strokeStyle = 'rgba(226, 132, 58, 0.45)'
        ctx.beginPath()
        ctx.arc(c, c, base + 3 + smooth * 7 * Math.sin(time * 9), 0, Math.PI * 2)
        ctx.stroke()
      }

      // Core.
      ctx.fillStyle = rgba(dim ? 0.3 : 0.95)
      ctx.beginPath()
      ctx.arc(c, c, 5 + (p === 'listening' ? smooth * 6 : 0), 0, Math.PI * 2)
      ctx.fill()

      if (!reduce || p === 'listening') frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [size, phase])

  return <canvas ref={canvas} style={{ width: size, height: size }} aria-hidden="true" />
}
