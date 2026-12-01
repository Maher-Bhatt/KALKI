/**
 * The pet on the desktop. It lives in its own transparent, always-on-top window that is
 * click-through everywhere except the pet and its speech bubble.
 *
 * - Idle habits on a schedule: looks around, cleans its glasses, stretches, wanders.
 * - Naps when you've been away from the keyboard and mouse for two minutes.
 * - Click to talk (same as holding the talk button). Right-click for its menu.
 * - Drag it anywhere: it dangles and leans with the motion, then lands with a thud.
 *   Drop it at the top-centre of the screen and it curls up in the notch.
 * - Poke it too often and it gets annoyed and walks off.
 * - Mirrors the real voice state: ears up while listening, dots while thinking, mouth
 *   moving with the actual audio while it speaks.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { IDLE_VOICE, kalki, lockOverlayHit, trackOverlayHits, type Prefs, type VoiceState } from '@/lib/bridge'
import { play, setSoundsEnabled } from '@/audio/sfx'
import type { VoicePhase } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { Mascot, type Pose } from './Mascot'
import './pet.css'

const SLEEP_AFTER_S = 120
const CLICK_MS = 260
const DRAG_PX = 5
const PET_W = 280
/** Drop with the cursor this close to the top-centre and the pet curls up in the notch. */
const DOCK_ZONE = { top: 48, halfWidth: 160 }

type Habit = { pose: Pose; ms: number; weight: number; cooldownMs: number }
const HABITS: Habit[] = [
  { pose: 'look-left', ms: 2400, weight: 4, cooldownMs: 0 },
  { pose: 'look-right', ms: 2400, weight: 4, cooldownMs: 0 },
  { pose: 'clean', ms: 3600, weight: 2, cooldownMs: 4 * 60_000 },
  { pose: 'stretch', ms: 2600, weight: 1.5, cooldownMs: 3 * 60_000 },
  { pose: 'walk', ms: 0, weight: 2.5, cooldownMs: 90_000 },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

export function PetWindow() {
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [pose, setPose] = useState<Pose>('enter')
  const [facing, setFacing] = useState<1 | -1>(1)
  const [tilt, setTilt] = useState(0)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [bubble, setBubble] = useState<string>('')
  const [mouth, setMouth] = useState(0)
  const [guideHandoff, setGuideHandoff] = useState(false)

  const busy = useRef(false) // a habit, walk, drag or reaction is playing
  const asleep = useRef(false)
  const dragging = useRef(false)
  const lastHabit = useRef(new Map<Pose, number>())
  const clicks = useRef<number[]>([])
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceActive = voice.phase !== 'idle' && voice.phase !== 'error'
  const onboarding = prefs !== null && !prefs.onboarded

  // ── Wiring ────────────────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.classList.add('overlay')
    const k = kalki()
    k.prefs.get().then((p) => { setPrefs(p); setSoundsEnabled(p.sounds) })
    const offPrefs = k.prefs.onChange((p) => { setPrefs(p); setSoundsEnabled(p.sounds) })
    const offVoice = k.voice.onState(setVoice)
    const offHits = trackOverlayHits()
    const offGuide = k.guide?.onState((g) => {
      if (g.active && (prefs?.screenGuidePointer ?? true)) {
        setPose('dash')
        setGuideHandoff(true)
      } else {
        setGuideHandoff((was) => {
          if (was) void act('drop', 560)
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
    const offCue = k.pet.onCue(({ pose: nextPose, text }) => {
      if (nextPose && !dragging.current) {
        void act(nextPose as Pose, nextPose === 'dance' ? 6500 : 4200)
      }
      if (text) say(text, 4500)
    })
    const offEvents = k.events.on((ev) => {
      if (dragging.current || onboarding) return
      if (ev.type === 'greeting' && ev.data && typeof ev.data === 'object') {
        const g = ev.data as { text?: string; mood?: string }
        void act(g.mood === 'savage' ? 'smirk' : 'wave', 3600)
        if (g.text) say(g.text, 4800)
        return
      }
      if (ev.type === 'screen_watch' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { active?: boolean; window?: string }
        if (d.active) {
          void act('work', 2400)
          say(d.window ? `Looking at ${d.window.slice(0, 32)}…` : 'Looking at screen…', 2500)
        }
      } else if (ev.type === 'music' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { action?: string }
        if (d.action === 'play' && !busy.current) {
          void act('dance', 3600)
        }
      }
    })
    // Carried out of the notch by the main process: dangle and swing, then land.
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
    const settle = setTimeout(() => setPose('idle'), 950)
    return () => { offPrefs(); offVoice(); offHits(); offGuide(); offUndock(); offCue(); offEvents(); offCarry(); clearTimeout(settle) }
  }, [])

  const say = useCallback((text: string, ms = 6000) => {
    setBubble(text)
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current)
    if (ms > 0) bubbleTimer.current = setTimeout(() => setBubble(''), ms)
  }, [])

  /** Play one pose for a while, then go back to idle. */
  const act = useCallback(async (next: Pose, ms: number) => {
    busy.current = true
    setPose(next)
    await sleep(ms)
    busy.current = false
    if (!dragging.current) setPose('idle')
  }, [])

  // ── Voice reactions ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (dragging.current) return
    if (voice.phase === 'listening') { asleep.current = false; setPose('listen'); setBubble('') }
    else if (voice.phase === 'transcribing' || voice.phase === 'thinking') {
      setPose('think')
      if (voice.heard && !onboarding) say(`“${voice.heard}”`, 0)
    } else if (voice.phase === 'speaking') {
      setPose('speak')
      if (voice.reply && !onboarding) say(voice.reply.length > 220 ? voice.reply.slice(0, 217) + '…' : voice.reply, 0)
    } else if (voice.phase === 'error') {
      if (!onboarding) say(voice.error, 5000)
      void act('sad', 1800)
    } else if (!busy.current) {
      setPose(asleep.current ? 'sleep' : 'idle')
      if (bubble && !onboarding) say(bubble, 6000)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.phase, voice.heard, voice.reply, voice.error])

  useEffect(() => { setMouth(voice.phase === 'speaking' ? voice.level : 0) }, [voice.level, voice.phase])

  // ── Naps ──────────────────────────────────────────────────────────────────
  useEffect(() => kalki().onIdle((seconds) => {
    if (onboarding || voiceActive || dragging.current) return
    if (seconds >= SLEEP_AFTER_S && !asleep.current && !busy.current) {
      asleep.current = true
      setPose('sleep')
    } else if (seconds < 5 && asleep.current) {
      asleep.current = false
      void act('wake', 1400)
    }
  }), [onboarding, voiceActive, act])

  // ── Wandering ─────────────────────────────────────────────────────────────
  const walk = useCallback(async () => {
    const where = await kalki().pet.position()
    if (!where) return
    const { area } = where
    const dir: 1 | -1 = Math.random() < 0.5 ? -1 : 1
    const startX = window.screenX
    let target = startX + dir * rand(80, 220)
    target = Math.min(Math.max(target, area.x), area.x + area.width - PET_W)
    if (Math.abs(target - startX) < 40) return
    busy.current = true
    setFacing(target > startX ? 1 : -1)
    setPose('walk')
    const speed = 70 // px per second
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

  useEffect(() => {
    let stop = false
    const loop = async () => {
      while (!stop) {
        await sleep(rand(7000, 15000))
        if (stop || busy.current || asleep.current || dragging.current || voiceActive || onboarding) continue
        const now = Date.now()
        const options = HABITS.filter((h) => now - (lastHabit.current.get(h.pose) ?? 0) >= h.cooldownMs)
        const total = options.reduce((n, h) => n + h.weight, 0)
        let pick = Math.random() * total
        const habit = options.find((h) => (pick -= h.weight) <= 0) ?? options[0]
        lastHabit.current.set(habit.pose, now)
        if (habit.pose === 'walk') await walk()
        else await act(habit.pose, habit.ms)
      }
    }
    void loop()
    return () => { stop = true }
  }, [voiceActive, onboarding, walk, act])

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
        setBubble('')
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
      say(['Hey! That tickles.', 'Okay, okay, I\'m awake!', 'I need some space…'][Math.floor(Math.random() * 3)], 3000)
      void act('annoyed', 1100).then(() => walk())
      return
    }
    if (clickTimer.current) clearTimeout(clickTimer.current)
    clickTimer.current = setTimeout(() => {
      if (clicks.current.length === 1 && !onboarding) {
        if (asleep.current) { asleep.current = false; void act('wake', 1400) }
        play('pop')
        kalki().voice.toggle()
      }
    }, CLICK_MS)
  }

  const showBubble = !!bubble
  const compMode = prefs?.companionMode ?? 'pet'
  const interactionOnly = compMode === 'interaction'
  const visibleNow = (!interactionOnly || voiceActive || showBubble || dragging.current) && !guideHandoff
  const orbPhase: VoicePhase = voice.phase === 'listening'
    ? 'listening'
    : voice.phase === 'speaking'
      ? 'speaking'
      : (voice.phase === 'thinking' || voice.phase === 'transcribing')
        ? 'thinking'
        : 'ready'

  return (
    <div className={`fixed inset-0 flex select-none flex-col items-center justify-end transition-all duration-200 ${guideHandoff ? 'pet-handoff' : visibleNow ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {showBubble && (
        <div data-hit className="pet-bubble mb-1 w-[260px] rounded-2xl border border-white/10 bg-[#121212]/95 px-4 py-3 text-[13px] leading-5 text-[#ededed] shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
          <p className="m-0">{bubble}</p>
        </div>
      )}
      {visibleNow && (
        <div data-hit onPointerDown={onPointerDown} onContextMenu={(e) => e.preventDefault()}
          className="cursor-grab p-2 active:cursor-grabbing" aria-label="KALKI companion. Click to talk, drag to move, right-click for options." role="button" tabIndex={-1}>
          {compMode === 'orb'
            ? <div className="pb-2"><Orb phase={orbPhase} level={voice.level} size={112} /></div>
            : <Mascot pose={pose} mouth={mouth} tilt={tilt} facing={facing} size={116} />}
        </div>
      )}
    </div>
  )
}
