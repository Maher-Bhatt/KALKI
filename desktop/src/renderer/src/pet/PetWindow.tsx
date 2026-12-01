/**
 * The pet on the desktop. It lives in its own transparent, always-on-top window that is
 * click-through everywhere except the companion itself.
 *
 * - Conversational captions & transcripts live cleanly in the Notch (zero speech clouds here).
 * - Spontaneous habits: teleporting across screen edges, lounging in its cyber chair sipping coffee,
 *   perching atop active application windows (avoiding window close/min controls), cleaning glasses,
 *   stretching, walking, dancing with headphones when music plays, and dashing to target apps.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { IDLE_VOICE, kalki, lockOverlayHit, trackOverlayHits, type Prefs, type Rect, type VoiceState } from '@/lib/bridge'
import { play, setSoundsEnabled } from '@/audio/sfx'
import type { VoicePhase } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { Mascot, type Pose } from './Mascot'
import './pet.css'

const SLEEP_AFTER_S = 120
const CLICK_MS = 260
const DRAG_PX = 5
const PET_W = 280
const PET_H = 300
const DOCK_ZONE = { top: 48, halfWidth: 160 }

type HabitKind = 'look-left' | 'look-right' | 'clean' | 'stretch' | 'walk' | 'sit-chair' | 'teleport' | 'perch'
type Habit = { kind: HabitKind; ms: number; weight: number; cooldownMs: number }
const HABITS: Habit[] = [
  { kind: 'look-left', ms: 2200, weight: 3.5, cooldownMs: 0 },
  { kind: 'look-right', ms: 2200, weight: 3.5, cooldownMs: 0 },
  { kind: 'clean', ms: 3400, weight: 2.5, cooldownMs: 75_000 },
  { kind: 'stretch', ms: 2600, weight: 1.8, cooldownMs: 90_000 },
  { kind: 'sit-chair', ms: 6500, weight: 2.8, cooldownMs: 95_000 },
  { kind: 'perch', ms: 6200, weight: 2.2, cooldownMs: 110_000 },
  { kind: 'teleport', ms: 0, weight: 2.4, cooldownMs: 85_000 },
  { kind: 'walk', ms: 0, weight: 2.5, cooldownMs: 55_000 },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

export function PetWindow() {
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [pose, setPose] = useState<Pose>('enter')
  const [facing, setFacing] = useState<1 | -1>(1)
  const [tilt, setTilt] = useState(0)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [tipNote, setTipNote] = useState<string>('')
  const [mouth, setMouth] = useState(0)
  const [guideHandoff, setGuideHandoff] = useState(false)

  const busy = useRef(false)
  const asleep = useRef(false)
  const dragging = useRef(false)
  const lastHabit = useRef(new Map<HabitKind, number>())
  const clicks = useRef<number[]>([])
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceActive = voice.phase !== 'idle' && voice.phase !== 'error'
  const onboarding = prefs !== null && !prefs.onboarded

  const flashTip = useCallback((text: string, ms = 2600) => {
    setTipNote(text)
    if (tipTimer.current) clearTimeout(tipTimer.current)
    if (ms > 0) tipTimer.current = setTimeout(() => setTipNote(''), ms)
  }, [])

  const act = useCallback(async (next: Pose, ms: number) => {
    busy.current = true
    setPose(next)
    await sleep(ms)
    busy.current = false
    if (!dragging.current) setPose('idle')
  }, [])

  /** Smoothly sprint the companion to a target window or screen coordinate. */
  const dashToTarget = useCallback(async (rect: Rect) => {
    const where = await kalki().pet.position()
    if (!where || dragging.current) return
    const { area } = where
    const desiredX = rect.x + rect.width + 12 < area.x + area.width - PET_W + 40
      ? rect.x + rect.width - 54
      : Math.max(area.x, rect.x - PET_W + 58)
    const desiredY = Math.max(
      area.y,
      Math.min(area.y + area.height - PET_H + 16, rect.y + 32),
    )
    const startX = window.screenX
    const startY = window.screenY
    const dist = Math.hypot(desiredX - startX, desiredY - startY)
    if (dist < 24) {
      void act('point', 2400)
      return
    }
    busy.current = true
    setFacing(desiredX >= startX ? 1 : -1)
    setPose('dash')
    play('whooshOut')
    const dur = Math.max(260, Math.min(580, dist * 0.45))
    const t0 = performance.now()
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        if (dragging.current) return resolve()
        const raw = Math.min(1, (now - t0) / dur)
        const eased = 1 - Math.pow(1 - raw, 2.4)
        kalki().pet.moveTo(startX + (desiredX - startX) * eased, startY + (desiredY - startY) * eased)
        if (raw >= 1) resolve()
        else requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    if (!dragging.current) {
      setPose('point')
      await sleep(2100)
    }
    busy.current = false
    if (!dragging.current) {
      setPose('idle')
      kalki().pet.savePosition()
    }
  }, [act])

  // ── Wiring ────────────────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.classList.add('overlay')
    const k = kalki()
    const applyLowEnd = (p: Prefs) => {
      document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false'
    }
    k.prefs.get().then((p) => { setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offPrefs = k.prefs.onChange((p) => { setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offVoice = k.voice.onState(setVoice)
    const offHits = trackOverlayHits()
    const offGuide = k.guide?.onState((g) => {
      if (g.active && (prefs?.screenGuidePointer ?? true)) {
        setPose('dash')
        setGuideHandoff(true)
      } else {
        setGuideHandoff((was) => {
          if (was) void act('drop', 540)
          return false
        })
      }
    }) ?? (() => {})
    const offUndock = k.pet.onUndocked(() => {
      dragging.current = false
      lockOverlayHit(false)
      setTilt(0)
      play('whooshOut')
      void act('drop', 600)
    })
    const offCue = k.pet.onCue(({ pose: nextPose, targetDip }) => {
      if (targetDip && !dragging.current) {
        void dashToTarget(targetDip)
        return
      }
      if (nextPose && !dragging.current) {
        void act(nextPose as Pose, nextPose === 'dance' ? 6500 : 4200)
      }
    })
    const offEvents = k.events.on((ev) => {
      if (dragging.current || onboarding) return
      if (ev.type === 'greeting' && ev.data && typeof ev.data === 'object') {
        const g = ev.data as { mood?: string }
        void act(g.mood === 'savage' ? 'smirk' : 'wave', 3400)
        return
      }
      if (ev.type === 'screen_watch' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { active?: boolean }
        if (d.active) void act('work', 2400)
      } else if (ev.type === 'music' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { action?: string }
        if (d.action === 'play' && !busy.current) {
          void act('dance', 3800)
        }
      }
    })
    let lean = 0
    const offCarry = k.pet.onCarry(({ carrying, vx }) => {
      if (carrying) {
        dragging.current = true
        asleep.current = false
        lean = lean * 0.75 + Math.max(-40, Math.min(40, -vx * 3)) * 0.25
        setTilt(lean)
        setPose('drag')
      } else {
        dragging.current = false
        lean = 0
        setTilt(0)
        play('thud')
        void act('drop', 560)
      }
    })
    play('whooshIn')
    const settle = setTimeout(() => setPose('idle'), 900)
    return () => { offPrefs(); offVoice(); offHits(); offGuide(); offUndock(); offCue(); offEvents(); offCarry(); clearTimeout(settle) }
  }, [act, dashToTarget, onboarding, prefs?.screenGuidePointer])

  // ── Voice reactions (pure animation, zero speech cloud bubble!) ────────────
  useEffect(() => {
    if (dragging.current) return
    if (voice.phase === 'listening') {
      asleep.current = false
      setPose('listen')
      setTipNote('')
    } else if (voice.phase === 'transcribing' || voice.phase === 'thinking') {
      setPose('think')
    } else if (voice.phase === 'speaking') {
      setPose('speak')
      setTipNote('')
    } else if (voice.phase === 'error') {
      if (!onboarding && voice.error) flashTip(voice.error, 4000)
      void act('sad', 1600)
    } else if (!busy.current) {
      setPose(asleep.current ? 'sleep' : 'idle')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.phase, voice.error])

  useEffect(() => {
    setMouth(voice.phase === 'speaking' ? voice.level : 0)
  }, [voice.level, voice.phase])

  // ── Naps ──────────────────────────────────────────────────────────────────
  useEffect(() => kalki().onIdle((seconds) => {
    if (onboarding || voiceActive || dragging.current) return
    if (seconds >= SLEEP_AFTER_S && !asleep.current && !busy.current) {
      asleep.current = true
      setPose('sleep')
    } else if (seconds < 5 && asleep.current) {
      asleep.current = false
      void act('wake', 1300)
    }
  }), [onboarding, voiceActive, act])

  // ── Spontaneous Habits: Teleport, Chair, Window Perch, Walk ───────────────
  const walk = useCallback(async () => {
    const where = await kalki().pet.position()
    if (!where) return
    const { area } = where
    const dir: 1 | -1 = Math.random() < 0.5 ? -1 : 1
    const startX = window.screenX
    let target = startX + dir * rand(90, 230)
    target = Math.min(Math.max(target, area.x), area.x + area.width - PET_W)
    if (Math.abs(target - startX) < 40) return
    busy.current = true
    setFacing(target > startX ? 1 : -1)
    setPose('walk')
    const speed = 78
    const y = window.screenY
    let x = startX
    let last = performance.now()
    let stepAt = 0
    await new Promise<void>((resolve) => {
      const frame = (now: number) => {
        if (dragging.current) return resolve()
        const dt = (now - last) / 1000
        last = now
        x += Math.sign(target - x) * speed * dt
        if ((target - startX > 0 && x >= target) || (target - startX < 0 && x <= target)) x = target
        kalki().pet.moveTo(x, y)
        stepAt += dt
        if (stepAt > 0.5) { stepAt = 0; play('step') }
        if (x === target) resolve()
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    busy.current = false
    if (!dragging.current) { setPose('idle'); kalki().pet.savePosition() }
  }, [])

  const teleportOpposite = useCallback(async () => {
    const where = await kalki().pet.position()
    if (!where || dragging.current) return
    const { area } = where
    const mid = area.x + area.width / 2
    const goLeft = window.screenX + PET_W / 2 > mid
    const destX = goLeft ? area.x + 26 : area.x + area.width - PET_W - 26
    const destY = area.y + area.height - PET_H + 18
    busy.current = true
    setPose('teleport-out')
    play('whooshOut')
    await sleep(380)
    if (dragging.current) { busy.current = false; return }
    kalki().pet.moveTo(destX, destY)
    setFacing(goLeft ? 1 : -1)
    setPose('teleport-in')
    play('whooshIn')
    await sleep(520)
    busy.current = false
    if (!dragging.current) { setPose('idle'); kalki().pet.savePosition() }
  }, [])

  const perchOnActiveWindow = useCallback(async (ms: number) => {
    const fg = await kalki().pet.foregroundRect?.()
    if (!fg || !fg.ok || fg.width < 360 || fg.height < 220 || dragging.current) {
      await act('sit-chair', 5500)
      return
    }
    const { area } = fg
    // Keep rightmost 160px of window free for window minimize/maximize/close controls
    const safeMaxX = fg.x + fg.width - 160 - PET_W * 0.55
    const safeMinX = fg.x + 24
    if (safeMaxX <= safeMinX) {
      await act('sit-chair', 5500)
      return
    }
    const perchX = Math.max(area.x, Math.min(area.x + area.width - PET_W, safeMinX + Math.random() * (safeMaxX - safeMinX)))
    const perchY = Math.max(area.y - PET_H + 135, fg.y - PET_H + 108)
    const oldX = window.screenX
    const oldY = window.screenY
    busy.current = true
    setPose('teleport-out')
    await sleep(340)
    if (dragging.current) { busy.current = false; return }
    kalki().pet.moveTo(perchX, perchY)
    setFacing(perchX > area.x + area.width / 2 ? -1 : 1)
    setPose('perch')
    play('whooshIn')
    await sleep(ms)
    if (dragging.current) { busy.current = false; return }
    // Drop back neatly if still perching
    setPose('teleport-out')
    await sleep(300)
    if (!dragging.current) {
      kalki().pet.moveTo(oldX, oldY)
      setPose('teleport-in')
      await sleep(420)
      setPose('idle')
    }
    busy.current = false
  }, [act])

  useEffect(() => {
    let stop = false
    const loop = async () => {
      while (!stop) {
        await sleep(rand(6500, 14000))
        if (stop || busy.current || asleep.current || dragging.current || voiceActive || onboarding) continue
        const now = Date.now()
        const options = HABITS.filter((h) => now - (lastHabit.current.get(h.kind) ?? 0) >= h.cooldownMs)
        const total = options.reduce((n, h) => n + h.weight, 0)
        let pick = Math.random() * total
        const habit = options.find((h) => (pick -= h.weight) <= 0) ?? options[0]
        lastHabit.current.set(habit.kind, now)
        if (habit.kind === 'walk') await walk()
        else if (habit.kind === 'teleport') await teleportOpposite()
        else if (habit.kind === 'perch') await perchOnActiveWindow(habit.ms)
        else await act(habit.kind, habit.ms)
      }
    }
    void loop()
    return () => { stop = true }
  }, [voiceActive, onboarding, walk, teleportOpposite, perchOnActiveWindow, act])

  // ── Click, poke, drag ─────────────────────────────────────────────────────
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button === 2) { kalki().pet.menu(); return }
    if (e.button !== 0) return
    const el = e.currentTarget
    try { el.setPointerCapture(e.pointerId) } catch { /* capture is optional */ }
    const offX = e.screenX - window.screenX
    const offY = e.screenY - window.screenY
    const start = { x: e.screenX, y: e.screenY }
    let moved = false
    let finished = false
    let lastX = e.screenX
    let lastT = performance.now()
    let lean = 0
    let end = { x: e.screenX, y: e.screenY }

    const cleanup = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancelDrag)
      window.removeEventListener('blur', cancelDrag)
      el.removeEventListener('lostpointercapture', cancelDrag)
      try {
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      } catch { /* ignore */ }
    }

    const move = (ev: PointerEvent) => {
      if (finished) return
      if (!moved && Math.hypot(ev.screenX - start.x, ev.screenY - start.y) < DRAG_PX) return
      if (!moved) {
        moved = true
        dragging.current = true
        lockOverlayHit(true)
        asleep.current = false
        setTipNote('')
        setPose('drag')
      }
      const now = performance.now()
      const vx = (ev.screenX - lastX) / Math.max(1, now - lastT) * 16
      lastX = ev.screenX
      lastT = now
      end = { x: ev.screenX, y: ev.screenY }
      lean = lean * 0.75 + Math.max(-40, Math.min(40, -vx * 3)) * 0.25
      setTilt(lean)
      kalki().pet.moveTo(Math.round(ev.screenX - offX), Math.round(ev.screenY - offY))
    }

    const cancelDrag = () => {
      if (finished) return
      finished = true
      cleanup()
      const wasMoved = moved
      dragging.current = false
      lockOverlayHit(false)
      setTilt(0)
      if (wasMoved) {
        kalki().pet.savePosition()
        void act('drop', 420)
      }
    }

    const up = async () => {
      if (finished) return
      finished = true
      cleanup()
      if (!moved) {
        dragging.current = false
        lockOverlayHit(false)
        onClick()
        return
      }
      dragging.current = false
      lockOverlayHit(false)
      setTilt(0)
      const where = await kalki().pet.position()
      if (where) {
        const screenCentre = where.area.x + where.area.width / 2
        const nearNotch = end.y <= where.area.y + DOCK_ZONE.top && Math.abs(end.x - screenCentre) < DOCK_ZONE.halfWidth
        if (nearNotch) {
          play('whooshIn')
          kalki().pet.dock()
          setPose('idle')
          return
        }
      }
      play('thud')
      kalki().pet.savePosition()
      void act('drop', 560)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancelDrag)
    window.addEventListener('blur', cancelDrag)
    el.addEventListener('lostpointercapture', cancelDrag)
  }

  const onClick = () => {
    const now = Date.now()
    clicks.current = [...clicks.current.filter((t) => now - t < 3000), now]
    if (clicks.current.length >= 5) {
      clicks.current = []
      if (clickTimer.current) clearTimeout(clickTimer.current)
      flashTip(['Watch the goggles!', 'Hey! Personal space.', 'Alright, alright, teleporting out…'][Math.floor(Math.random() * 3)], 2400)
      void act('annoyed', 950).then(() => teleportOpposite())
      return
    }
    if (clickTimer.current) clearTimeout(clickTimer.current)
    clickTimer.current = setTimeout(() => {
      if (clicks.current.length === 1 && !onboarding) {
        if (asleep.current) { asleep.current = false; void act('wake', 1300) }
        play('pop')
        kalki().voice.toggle()
      }
    }, CLICK_MS)
  }

  const compMode = prefs?.companionMode ?? 'pet'
  const interactionOnly = compMode === 'interaction'
  const visibleNow = (!interactionOnly || voiceActive || !!tipNote || dragging.current) && !guideHandoff
  const orbPhase: VoicePhase = voice.phase === 'listening'
    ? 'listening'
    : voice.phase === 'speaking'
      ? 'speaking'
      : (voice.phase === 'thinking' || voice.phase === 'transcribing')
        ? 'thinking'
        : 'ready'

  return (
    <div className={`fixed inset-0 flex select-none flex-col items-center justify-end transition-all duration-200 ${guideHandoff ? 'pet-handoff' : visibleNow ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {tipNote && (
        <div data-hit className="mb-1 max-w-[230px] rounded-full border border-white/12 bg-[#12141e]/95 px-3 py-1 text-center text-[11.5px] font-medium text-[#ffe3b8] shadow-lg">
          {tipNote}
        </div>
      )}
      {visibleNow && (
        <div data-hit onPointerDown={onPointerDown} onContextMenu={(e) => e.preventDefault()}
          className="cursor-grab p-2 active:cursor-grabbing" aria-label="KALKI companion. Click to talk, drag to move, right-click for options." role="button" tabIndex={-1}>
          {compMode === 'orb'
            ? <div className="pb-2"><Orb phase={orbPhase} level={voice.level} size={112} /></div>
            : <Mascot pose={pose} mouth={mouth} tilt={tilt} facing={facing} size={120} />}
        </div>
      )}
    </div>
  )
}
