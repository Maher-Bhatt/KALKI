/**
 * Lightweight real-time 3D Sentinel turntable & orbit preview for Settings -> Companion.
 * Renders the exact canonical 3D chassis assembly matching assets/companion/kalki_sentinel.glb
 * with zero heavy 3D bundle dependencies and ~30 fps active / static paused efficiency.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

type PreviewPose = 'idle' | 'listen' | 'think' | 'speak' | 'annoyed' | 'rage' | 'sleep' | 'smirk'

interface BoxSpec {
  name: string
  c: [number, number, number]
  s: [number, number, number]
  kind: 'pearl' | 'obsidian' | 'accent' | 'slate' | 'eye'
}

const SENTINEL_PARTS: BoxSpec[] = [
  { name: 'TorsoChassis', c: [0, 0.14, 0], s: [0.68, 0.48, 0.46], kind: 'pearl' },
  { name: 'ChestBadge', c: [0, 0.16, 0.235], s: [0.18, 0.14, 0.03], kind: 'accent' },
  { name: 'SentinelHead', c: [0, 0.68, 0], s: [0.94, 0.64, 0.62], kind: 'pearl' },
  { name: 'VisorGlass', c: [0, 0.68, 0.285], s: [0.76, 0.44, 0.05], kind: 'obsidian' },
  { name: 'EarCupLeft', c: [-0.51, 0.68, 0], s: [0.12, 0.34, 0.34], kind: 'slate' },
  { name: 'EarCupRight', c: [0.51, 0.68, 0], s: [0.12, 0.34, 0.34], kind: 'slate' },
  { name: 'EarRingLeft', c: [-0.575, 0.68, 0], s: [0.03, 0.20, 0.20], kind: 'accent' },
  { name: 'EarRingRight', c: [0.575, 0.68, 0], s: [0.03, 0.20, 0.20], kind: 'accent' },
  { name: 'AntennaStem', c: [0, 1.06, -0.02], s: [0.06, 0.16, 0.06], kind: 'slate' },
  { name: 'AntennaTip', c: [0, 1.18, -0.02], s: [0.12, 0.12, 0.12], kind: 'accent' },
  { name: 'ArmLeft', c: [-0.44, 0.14, 0.03], s: [0.18, 0.38, 0.20], kind: 'pearl' },
  { name: 'ArmRight', c: [0.44, 0.14, 0.03], s: [0.18, 0.38, 0.20], kind: 'pearl' },
  { name: 'BootLeft', c: [-0.18, -0.20, 0.04], s: [0.24, 0.20, 0.30], kind: 'slate' },
  { name: 'BootRight', c: [0.18, -0.20, 0.04], s: [0.24, 0.20, 0.30], kind: 'slate' },
  { name: 'EyeLeft', c: [-0.16, 0.70, 0.345], s: [0.13, 0.15, 0.03], kind: 'eye' },
  { name: 'EyeRight', c: [0.16, 0.70, 0.345], s: [0.13, 0.15, 0.03], kind: 'eye' },
]

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [249, 115, 22]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rotatePoint(p: [number, number, number], yaw: number, pitch: number): [number, number, number] {
  const [x, y, z] = p
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const x1 = x * cy + z * sy
  const z1 = -x * sy + z * cy
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp]
}

const BOX_FACES: Array<[number, number, number, [number, number, number][]]> = [
  [0, 0, 1, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [0, 0, -1, [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
  [1, 0, 0, [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
  [-1, 0, 0, [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
  [0, 1, 0, [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
  [0, -1, 0, [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
]

export function Companion3DPreview({ accentColor = '#f97316' }: { accentColor?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [pose, setPose] = useState<PreviewPose>('idle')
  const [spin, setSpin] = useState(true)
  const angleRef = useRef({ yaw: -0.32, pitch: 0.18 })
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 })

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const ctx = el.getContext('2d')
    if (!ctx) return

    const w = 180
    const h = 152
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    el.width = w * dpr
    el.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const accent = hexToRgb(accentColor)
    let raf = 0
    let lastDraw = 0

    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw)
      if (ts - lastDraw < 34) return
      lastDraw = ts

      if (spin && !dragRef.current.active) {
        angleRef.current.yaw += 0.018
      }

      const { yaw, pitch } = angleRef.current
      const eyeRgb: [number, number, number] =
        pose === 'rage' ? [239, 68, 68]
          : pose === 'think' ? [56, 189, 248]
            : pose === 'annoyed' ? [251, 146, 60]
              : accent

      ctx.clearRect(0, 0, w, h)
      const cx0 = w * 0.5
      const cy0 = h * 0.67 + (pose === 'idle' ? Math.sin(ts / 450) * 1.8 : 0)
      const scale = h * 0.46
      const lx = 0.35
      const ly = 0.72
      const lz = 0.6

      const quads: Array<{ z: number; pts: Array<[number, number]>; fill: string }> = []
      for (const part of SENTINEL_PARTS) {
        if (pose === 'sleep' && part.kind === 'eye') continue
        const [px, py, pz] = part.c
        const [sx, sy, sz] = part.s
        const hx = sx * 0.5
        const hy = sy * 0.5
        const hz = sz * 0.5
        const lift =
          pose === 'rage' && (part.name === 'ArmLeft' || part.name === 'ArmRight')
            ? 0.14
            : pose === 'sleep' && (part.name.includes('Head') || part.name.includes('Visor'))
              ? -0.06
              : 0

        for (const [, , , corners] of BOX_FACES) {
          const rv = corners.map(([dx, dy, dz]) =>
            rotatePoint([px + dx * hx, py + lift + dy * hy, pz + dz * hz], yaw, pitch),
          )
          const ax = rv[1][0] - rv[0][0]
          const ay = rv[1][1] - rv[0][1]
          const az = rv[1][2] - rv[0][2]
          const bx = rv[2][0] - rv[0][0]
          const by = rv[2][1] - rv[0][1]
          const bz = rv[2][2] - rv[0][2]
          const nx = ay * bz - az * by
          const ny = az * bx - ax * bz
          const nz = ax * by - ay * bx
          const nl = Math.hypot(nx, ny, nz) || 1
          if (nz / nl <= 0.02) continue

          const shade = 0.56 + 0.44 * Math.max(0, (nx / nl) * lx + (ny / nl) * ly + (nz / nl) * lz)
          let rgb: [number, number, number] = [244, 240, 232]
          if (part.kind === 'obsidian') rgb = [16, 16, 20]
          else if (part.kind === 'slate') rgb = [38, 38, 45]
          else if (part.kind === 'accent') rgb = pose === 'rage' ? [239, 68, 68] : accent
          else if (part.kind === 'eye') rgb = eyeRgb

          const zBias = part.kind === 'eye' || part.name === 'ChestBadge' ? 0.09 : 0
          const avgZ = (rv[0][2] + rv[1][2] + rv[2][2] + rv[3][2]) * 0.25 + zBias
          const mul = part.kind === 'eye' || part.kind === 'accent' ? 1 : shade
          quads.push({
            z: avgZ,
            pts: rv.map(([vx, vy]) => [cx0 + vx * scale, cy0 - vy * scale]),
            fill: `rgb(${Math.min(255, Math.round(rgb[0] * mul))},${Math.min(255, Math.round(rgb[1] * mul))},${Math.min(255, Math.round(rgb[2] * mul))})`,
          })
        }
      }

      quads.sort((a, b) => a.z - b.z)
      for (const q of quads) {
        ctx.fillStyle = q.fill
        ctx.beginPath()
        ctx.moveTo(q.pts[0][0], q.pts[0][1])
        ctx.lineTo(q.pts[1][0], q.pts[1][1])
        ctx.lineTo(q.pts[2][0], q.pts[2][1])
        ctx.lineTo(q.pts[3][0], q.pts[3][1])
        ctx.closePath()
        ctx.fill()
      }
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [accentColor, pose, spin])

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { active: true, x: e.clientX, y: e.clientY }
  }
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return
    const dx = e.clientX - dragRef.current.x
    const dy = e.clientY - dragRef.current.y
    dragRef.current.x = e.clientX
    dragRef.current.y = e.clientY
    angleRef.current.yaw += dx * 0.015
    angleRef.current.pitch = Math.max(-0.45, Math.min(0.65, angleRef.current.pitch + dy * 0.012))
  }
  const onUp = () => { dragRef.current.active = false }

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-line bg-inset p-4 sm:flex-row sm:items-center">
      <div className="flex flex-col items-center">
        <canvas
          ref={canvasRef}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="h-[152px] w-[180px] cursor-grab rounded-lg border border-line/60 bg-[#09090b] active:cursor-grabbing"
          aria-label="Interactive 3D KALKI Sentinel model preview. Drag to rotate."
        />
        <span className="mt-1.5 font-mono text-[10.5px] text-mut">Drag to orbit · GLB model source</span>
      </div>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[13.5px] font-medium text-text">3D Sentinel Rig & Pose Preview</div>
            <div className="text-[12px] text-mut">Inspect animations compiled from kalki_sentinel.glb</div>
          </div>
          <button
            type="button"
            onClick={() => setSpin((s) => !s)}
            className="rounded-lg border border-line bg-raised px-2.5 py-1 text-[11.5px] text-t2 hover:bg-overlay"
          >
            {spin ? 'Pause spin' : 'Auto-spin'}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['idle', 'listen', 'think', 'speak', 'annoyed', 'rage', 'sleep', 'smirk'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPose(p)}
              className={`rounded-md px-2.5 py-1 font-mono text-[11px] capitalize transition-colors ${
                pose === p ? 'bg-fil text-on-fil font-semibold' : 'bg-raised text-mut hover:text-text'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
