import { useUiLanguage } from '@/lib/uiText'
/**
 * The pet on the desktop. It lives in its own transparent, always-on-top window that is
 * click-through everywhere except the companion itself.
 *
 * - Conversational captions & transcripts live cleanly in the Notch (zero speech clouds here).
 * - Bolt, the robot: dances while music plays, walks to a screen corner to nap when you're away,
 *   portals across the screen, sips coffee on its stool, perches on the active window (clear of its
 *   close/minimise buttons), polishes its face screen, and gets angry if you keep poking it.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { IDLE_VOICE, kalki, lockOverlayHit, trackOverlayHits, type Prefs, type RageState, type Rect, type VoiceState } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { play, setQuietMode, setSoundsEnabled } from '@/audio/sfx'
import { speak, type Playback } from '@/audio/speech'
import type { VoicePhase } from '@/lib/voicePhase'
import { Orb } from '@/components/Orb'
import { FuturisticCompanion, type Pose } from './Mascot'
import { Bolt, setLiveBeat } from './Bolt'
import { useActivePet } from '@/lib/pets'
import { overDock } from '../../../main/petDragLogic'
import './pet.css'

const SLEEP_AFTER_S = 120
const HIT_WINDOW_MS = 18_000
const ANGRY_HIDE_MS = 60_000
const DRAG_PX = 5
const PET_W = 280
const PET_H = 300

type HabitKind = 'check-watch' | 'yawn' | 'groom' | 'paw-tap' | 'ear-twitch' | 'tail-chase' | 'shrug' | 'look-left' | 'look-right' | 'work' | 'inspect' | 'clean' | 'stretch' | 'walk' | 'sit-chair' | 'teleport' | 'perch'
type Habit = { kind: HabitKind; ms: number; weight: number; cooldownMs: number }
const HABITS: Habit[] = [
  { kind: 'check-watch', ms: 3600, weight: 1.4, cooldownMs: 95_000 },
  { kind: 'yawn', ms: 3800, weight: 1.0, cooldownMs: 120_000 },
  { kind: 'groom', ms: 4000, weight: 1.4, cooldownMs: 100_000 },
  { kind: 'paw-tap', ms: 3200, weight: 1.2, cooldownMs: 65_000 },
  { kind: 'ear-twitch', ms: 2200, weight: 2.0, cooldownMs: 30_000 },
  { kind: 'tail-chase', ms: 3600, weight: 0.5, cooldownMs: 180_000 },
  { kind: 'shrug', ms: 2400, weight: 0.8, cooldownMs: 120_000 },
  { kind: 'look-left', ms: 2200, weight: 3.0, cooldownMs: 0 },
  { kind: 'look-right', ms: 2200, weight: 3.0, cooldownMs: 0 },
  { kind: 'work', ms: 5800, weight: 3.0, cooldownMs: 65_000 },
  { kind: 'inspect', ms: 2600, weight: 2.2, cooldownMs: 60_000 },
  { kind: 'clean', ms: 2600, weight: 2.0, cooldownMs: 70_000 },
  { kind: 'stretch', ms: 2600, weight: 1.8, cooldownMs: 85_000 },
  { kind: 'sit-chair', ms: 6500, weight: 2.8, cooldownMs: 90_000 },
  { kind: 'perch', ms: 6200, weight: 2.2, cooldownMs: 110_000 },
  { kind: 'teleport', ms: 0, weight: 2.4, cooldownMs: 85_000 },
  { kind: 'walk', ms: 0, weight: 2.5, cooldownMs: 55_000 },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

/** 'music' or 'movie' while something plays, else null. */
function mediaMoodOf(status: unknown, source: unknown): 'music' | 'movie' | null {
  if (String(status ?? '') !== 'Playing') return null
  const movie = /netflix|prime video|disney|hotstar|vlc|mpc-hc|potplayer|movies & tv|films/.test(String(source ?? '').toLowerCase())
  return movie ? 'movie' : 'music'
}

export function PetWindow() {
  useUiLanguage()
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const pet = useActivePet(prefs)
  const [pose, setPose] = useState<Pose>('enter')
  const [facing, setFacing] = useState<1 | -1>(1)
  const [tilt, setTilt] = useState(0)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [tipNote, setTipNote] = useState<string>('')
  const [mouth, setMouth] = useState(0)
  const [guideHandoff, setGuideHandoff] = useState(false)

  const busy = useRef(false)
  const actGeneration = useRef(0)
  const [mediaMood, setMediaMood] = useState<'music' | 'movie' | null>(null)
  const asleep = useRef(false)
  const dragging = useRef(false)
  const nativeCarry = useRef(false)
  // A completed drag must also retire moves still sleeping between animation frames.
  const movementId = useRef(0)
  const carryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const armCarryTimeout = useCallback(() => {
    if (carryTimer.current) clearTimeout(carryTimer.current)
    carryTimer.current = setTimeout(() => {
      carryTimer.current = null
      dragging.current = false
      lockOverlayHit(false)
      setTilt(0)
      setPose('idle')
    }, 2500)
  }, [])
  const releaseGesture = useRef<(() => void) | null>(null)
  const hidingRef = useRef(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const petPlaybackRef = useRef<Playback | null>(null)
  const lastHabit = useRef(new Map<HabitKind, number>())
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastRagePhase = useRef<RageState['phase']>('idle')
  const [osLocked, setOsLocked] = useState(false)
  const speakingOrListening = useRef(false)
  const pausedRef = useRef(false)
  const status = useStore((s) => s.status)
  const voiceActive = voice.phase !== 'idle' && voice.phase !== 'error'
  const onboarding = prefs !== null && !prefs.onboarded
  const compStyle = prefs?.companionStyle ?? (prefs?.companionMode === 'orb' ? 'orb' : 'pet')
  const compVis = prefs?.companionVisibility ?? (prefs?.companionMode === 'interaction' ? 'interaction' : 'always')
  const interactionOnly = compVis === 'interaction'
  const visibleNow = compVis !== 'hidden' && (!interactionOnly || voiceActive || !!tipNote || dragging.current) && !guideHandoff
  const cinemaQuiet = Boolean(prefs?.cinemaQuietEnabled !== false && status?.quietActive)
  const paused = !visibleNow || Boolean(prefs?.petDocked) || osLocked || cinemaQuiet
  pausedRef.current = paused

  useEffect(() => {
    setQuietMode(paused)
  }, [paused])

  useEffect(() => () => {
    releaseGesture.current?.()
    if (carryTimer.current) clearTimeout(carryTimer.current)
    if (hideTimer.current) clearTimeout(hideTimer.current)
    if (tapTimer.current) clearTimeout(tapTimer.current)
    if (tipTimer.current) clearTimeout(tipTimer.current)
    petPlaybackRef.current?.stop()
    petPlaybackRef.current = null
  }, [])

  const speakPetLine = useCallback(async (text: string) => {
    if (!text) return
    const latestPrefs = await kalki().prefs.get().catch(() => null)
    kalki().voice.report({ ...IDLE_VOICE, phase: 'speaking', heard: '', reply: text, level: 0.45 })
    if (latestPrefs?.speechMuted) {
      setTimeout(() => { kalki().voice.report({ ...IDLE_VOICE, phase: 'idle', reply: text }) }, 1800)
      return
    }
    try {
      petPlaybackRef.current?.stop()
      const pb = await speak(
        text,
        (lvl) => {
          setMouth(Math.min(1, lvl * 1.45))
          kalki().voice.report({ ...IDLE_VOICE, phase: 'speaking', heard: '', reply: text, level: Math.min(1, lvl) })
        },
        {
          muted: latestPrefs?.speechMuted,
          volume: latestPrefs?.speechVolume ?? 100,
          outputDeviceId: latestPrefs?.outputDeviceId || '',
          texture: latestPrefs?.voiceTexture ?? 'natural',
        },
      )
      if (!pb) {
        setMouth(0)
        kalki().voice.report({ ...IDLE_VOICE, phase: 'idle', reply: text })
        return
      }
      petPlaybackRef.current = pb
      await pb.done
      if (petPlaybackRef.current === pb) petPlaybackRef.current = null
    } finally {
      setMouth(0)
      kalki().voice.report({ ...IDLE_VOICE, phase: 'idle', reply: text })
    }
  }, [])

  const flashTip = useCallback((text: string, ms = 2600) => {
    setTipNote(text)
    if (tipTimer.current) clearTimeout(tipTimer.current)
    if (ms > 0) tipTimer.current = setTimeout(() => setTipNote(''), ms)
  }, [])

  const act = useCallback(async (next: Pose, ms: number) => {
    const generation = ++actGeneration.current
    busy.current = true
    setPose(next)
    await sleep(ms)
    if (generation !== actGeneration.current) return
    busy.current = false
    if (!dragging.current && !speakingOrListening.current) setPose(asleep.current ? 'sleep' : 'idle')
  }, [])

  /** Smoothly sprint the companion to a target window or screen coordinate. */
  const dashToTarget = useCallback(async (rect: Rect) => {
    const movement = movementId.current
    const where = await kalki().pet.position()
    if (movement !== movementId.current || dragging.current) return
    if (!where) return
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
        if (movement !== movementId.current || dragging.current) return resolve()
        const raw = Math.min(1, (now - t0) / dur)
        const eased = 1 - Math.pow(1 - raw, 2.4)
        kalki().pet.moveTo(startX + (desiredX - startX) * eased, startY + (desiredY - startY) * eased)
        if (raw >= 1) resolve()
        else requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    if (movement === movementId.current && !dragging.current) {
      setPose('point')
      await sleep(2100)
    }
    if (movement !== movementId.current) return
    busy.current = false
    if (movement === movementId.current && !dragging.current) {
      setPose('idle')
      kalki().pet.savePosition()
    }
  }, [act])

  // ── Wiring ────────────────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.classList.add('overlay')
    startStore()
    const k = kalki()
    const applyLowEnd = (p: Prefs) => {
      document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false'
    }
    k.prefs.get().then((p) => { nativeCarry.current = p.hotkeyAvailable === true; setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offPrefs = k.prefs.onChange((p) => { nativeCarry.current = p.hotkeyAvailable === true; setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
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
      if (dragging.current || onboarding || pausedRef.current || speakingOrListening.current) return
      if (ev.type === 'greeting' && ev.data && typeof ev.data === 'object') {
        const g = ev.data as { mood?: string }
        void act(g.mood === 'savage' ? 'smirk' : 'wave', 3400)
        return
      }
      if (ev.type === 'screen_watch' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { active?: boolean }
        if (d.active) void act('work', 2400)
      } else if (ev.type === 'music' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { action?: string; status?: string; source?: string }
        // The sidecar pushes every play/pause/track change, so the pet needn't poll for it.
        if (d.status !== undefined) setMediaMood(mediaMoodOf(d.status, d.source))
        if (d.action === 'play' && !busy.current) {
          void act('dance', 3800)
        }
      } else if (ev.type === 'beat' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { bpm?: number; beatAt?: number }
        setLiveBeat(Number(d.bpm) || 0, Number(d.beatAt))
      } else if (ev.type === 'alert') {
        void act('annoyed', 2200)
      }
    })
    let lean = 0
    // First-minute tour: wave when introduced, listen when the talk key is explained.
    const offTour = k.tour?.onStep(({ step }) => {
      if (dragging.current) return
      if (step === 'bolt') void act('wave', 3800)
      else if (step === 'talk') void act('listen', 3800)
    }) ?? (() => {})
    const offCarry = k.pet.onCarry(({ carrying, vx }) => {
      if (carrying) {
        if (!dragging.current) {
          movementId.current++
          busy.current = false
        }
        armCarryTimeout()
        dragging.current = true
        asleep.current = false
        lean = lean * 0.75 + Math.max(-40, Math.min(40, -vx * 3)) * 0.25
        setTilt(lean)
        setPose('drag')
      } else {
        if (carryTimer.current) clearTimeout(carryTimer.current)
        carryTimer.current = null
        dragging.current = false
        lean = 0
        setTilt(0)
        play('thud')
        void act('drop', 560)
      }
    })
    const settle = setTimeout(() => setPose(current => current === 'enter' ? 'idle' : current), 900)
    return () => { offPrefs(); offVoice(); offHits(); offGuide(); offUndock(); offCue(); offEvents(); offCarry(); offTour(); clearTimeout(settle) }
  }, [act, armCarryTimeout, dashToTarget, onboarding, prefs?.screenGuidePointer])

  // ── Voice reactions (pure animation, zero speech cloud bubble!) ────────────
  useEffect(() => {
    speakingOrListening.current = voice.phase !== 'idle' && voice.phase !== 'error'
    if (dragging.current) return
    if (speakingOrListening.current) {
      ++actGeneration.current
      busy.current = false
    }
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

  /** Walk somewhere close, or portal there if it's far. */
  const travelTo = useCallback(async (destX: number, destY: number) => {
    const movement = movementId.current
    const sx = window.screenX
    const sy = window.screenY
    const dist = Math.hypot(destX - sx, destY - sy)
    if (dist < 8) return
    busy.current = true
    if (dist > 520) {
      setPose('teleport-out')
      play('whooshOut')
      await sleep(380)
      if (movement === movementId.current && !dragging.current) {
        kalki().pet.moveTo(destX, destY)
        setFacing(destX > sx ? 1 : -1)
        setPose('teleport-in')
        play('whooshIn')
        await sleep(520)
      }
    } else {
      setFacing(destX >= sx ? 1 : -1)
      setPose('walk')
      const dur = (dist / 85) * 1000
      const t0 = performance.now()
      let stepAt = t0
      await new Promise<void>((resolve) => {
        const frame = (now: number) => {
          if (movement !== movementId.current || dragging.current) return resolve()
          const k = Math.min(1, (now - t0) / dur)
          kalki().pet.moveTo(Math.round(sx + (destX - sx) * k), Math.round(sy + (destY - sy) * k))
          if (now - stepAt > 500) { stepAt = now; play('step') }
          if (k >= 1) resolve()
          else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      })
    }
    if (movement !== movementId.current) return
    busy.current = false
    if (movement === movementId.current && !dragging.current) kalki().pet.savePosition()
  }, [])

  /** You've been away: yawn, wander to the nearest bottom corner and power down there. */
  const napInCorner = useCallback(async () => {
    const where = await kalki().pet.position()
    if (!where) { setPose('sleep'); return }
    const { area } = where
    const left = window.screenX + PET_W / 2 < area.x + area.width / 2
    const destX = left ? area.x + 8 : area.x + area.width - PET_W - 8
    const destY = area.y + area.height - PET_H + 18
    busy.current = true
    setPose('yawn')
    await sleep(1800)
    busy.current = false
    if (!asleep.current || dragging.current) return
    await travelTo(destX, destY)
    if (asleep.current && !dragging.current) {
      setFacing(left ? 1 : -1)
      setPose('sleep')
    }
  }, [travelTo])

  // ── Music & movies: dance for as long as something is actually playing ──────
  useEffect(() => {
    if (paused) { setMediaMood(null); return }
    let alive = true
    const check = () => {
      void kalki().get<{ status?: string; source?: string }>('/api/media/now_json').then((r) => {
        if (!alive || !r.ok) return
        setMediaMood(mediaMoodOf(r.data?.status, r.data?.source))
      }).catch(() => {})
    }
    check()
    // Changes arrive as pushed 'music' events; this is only a safety net.
    const id = setInterval(check, 60_000)
    return () => { alive = false; clearInterval(id) }
  }, [paused])

  useEffect(() => {
    if (mediaMood !== 'music' || busy.current || dragging.current || voiceActive || onboarding) return
    if (asleep.current) {
      asleep.current = false
      void act('wake', 900).then(() => act('dance', 6000))
      return
    }
    void act('dance', 6000)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaMood])

  // ── Naps ──────────────────────────────────────────────────────────────────
  useEffect(() => kalki().onIdle((seconds) => {
    if (onboarding || voiceActive || dragging.current || paused) return
    if (seconds >= SLEEP_AFTER_S && !asleep.current && !busy.current && mediaMood !== 'music') {
      asleep.current = true
      void napInCorner()
    } else if (seconds < 5 && asleep.current) {
      asleep.current = false
      void act('wake', 1300)
    }
  }), [onboarding, voiceActive, act, mediaMood, napInCorner, paused])

  // ── Spontaneous Habits: Teleport, Chair, Window Perch, Walk ───────────────
  const walk = useCallback(async () => {
    const movement = movementId.current
    const where = await kalki().pet.position()
    if (movement !== movementId.current || dragging.current) return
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
        if (movement !== movementId.current || dragging.current) return resolve()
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
    if (movement !== movementId.current) return
    busy.current = false
    if (movement === movementId.current && !dragging.current) { setPose('idle'); kalki().pet.savePosition() }
  }, [])

  const teleportOpposite = useCallback(async () => {
    const movement = movementId.current
    const where = await kalki().pet.position()
    if (movement !== movementId.current || dragging.current) return
    if (!where) return
    const { area } = where
    const mid = area.x + area.width / 2
    const goLeft = window.screenX + PET_W / 2 > mid
    const destX = goLeft ? area.x + 26 : area.x + area.width - PET_W - 26
    const destY = area.y + area.height - PET_H + 18
    busy.current = true
    setPose('teleport-out')
    play('whooshOut')
    await sleep(380)
    if (movement !== movementId.current || dragging.current) return
    kalki().pet.moveTo(destX, destY)
    setFacing(goLeft ? 1 : -1)
    setPose('teleport-in')
    play('whooshIn')
    await sleep(520)
    if (movement !== movementId.current) return
    busy.current = false
    if (movement === movementId.current && !dragging.current) { setPose('idle'); kalki().pet.savePosition() }
  }, [])

  const perchOnActiveWindow = useCallback(async (ms: number) => {
    const movement = movementId.current
    const fg = await kalki().pet.foregroundRect?.()
    if (movement !== movementId.current || dragging.current) return
    if (!fg || !fg.ok || fg.width < 360 || fg.height < 220) {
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
    if (movement !== movementId.current || dragging.current) return
    kalki().pet.moveTo(perchX, perchY)
    setFacing(perchX > area.x + area.width / 2 ? -1 : 1)
    setPose('perch')
    play('whooshIn')
    await sleep(ms)
    if (movement !== movementId.current || dragging.current) return
    // Drop back neatly if still perching
    setPose('teleport-out')
    await sleep(300)
    if (movement === movementId.current && !dragging.current) {
      kalki().pet.moveTo(oldX, oldY)
      setPose('teleport-in')
      await sleep(420)
      if (movement === movementId.current && !dragging.current) setPose('idle')
    }
    busy.current = false
  }, [act])

  const autonomy = prefs?.companionAutonomy ?? 'calm'

  useEffect(() => {
    if (autonomy === 'off' || paused) return
    let stop = false
    const minGap = autonomy === 'lively' ? 5500 : 12_000
    const maxGap = autonomy === 'lively' ? 11_000 : 24_000
    const loop = async () => {
      while (!stop) {
        await sleep(mediaMood ? rand(600, 1600) : rand(minGap, maxGap))
        if (stop || paused || busy.current || asleep.current || dragging.current || hidingRef.current || voiceActive || onboarding) continue
        if (mediaMood === 'music') {
          const moves: Pose[] = ['dance', 'head-bob', 'air-guitar']
          await act(moves[Math.floor(Math.random() * moves.length)], 6000)
          continue
        }
        if (mediaMood === 'movie') {
          await act('watch-movie', 8000)
          continue
        }
        const now = Date.now()
        const options = HABITS.filter((h) => now - (lastHabit.current.get(h.kind) ?? 0) >= h.cooldownMs)
        const total = options.reduce((n, h) => n + h.weight, 0)
        let pick = Math.random() * total
        const habit = options.find((h) => (pick -= h.weight) <= 0) ?? options[0]
        lastHabit.current.set(habit.kind, now)
        if (habit.kind === 'walk') await walk()
        else if (habit.kind === 'teleport') {
          if (autonomy === 'lively' || Math.random() < 0.5) await teleportOpposite()
          else await act('look-left', 2200)
        }
        else if (habit.kind === 'perch') {
          if (autonomy === 'lively') await perchOnActiveWindow(habit.ms)
          else await act('sit-chair', 5000)
        }
        else await act(habit.kind, habit.ms)
      }
    }
    void loop()
    return () => { stop = true }
  }, [autonomy, paused, voiceActive, onboarding, mediaMood, walk, teleportOpposite, perchOnActiveWindow, act])

  // ── Click, poke, drag ─────────────────────────────────────────────────────
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button === 2) { kalki().pet.menu(); return }
    if (e.button !== 0 || !e.isPrimary) return
    // A fresh primary down supersedes a missed pointerup or stale native carry.
    releaseGesture.current?.()
    if (carryTimer.current) clearTimeout(carryTimer.current)
    carryTimer.current = null
    dragging.current = false
    const gesture = ++movementId.current
    busy.current = false
    const pointer = e.pointerId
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

    const cleanup = () => {
      releaseGesture.current = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancelDrag)
      el.removeEventListener('lostpointercapture', cancelPointer)
      try {
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      } catch { /* ignore */ }
    }

    const move = (ev: PointerEvent) => {
      if (finished || ev.pointerId !== pointer) return
      if (ev.pointerType === 'mouse' && !(ev.buttons & 1)) { cancelDrag(); return }
      if (!moved && Math.hypot(ev.screenX - start.x, ev.screenY - start.y) < DRAG_PX) return
      if (!moved) {
        moved = true
        if (tapTimer.current) {
          clearTimeout(tapTimer.current)
          tapTimer.current = null
        }
        dragging.current = true
        asleep.current = false
        setTipNote('')
        // Hand off drag directly to main-process cursor tracker so crossing out of the transparent window never stalls
        if (nativeCarry.current && e.pointerType === 'mouse' && kalki().pet.startDrag) {
          finished = true
          cleanup()
          armCarryTimeout()
          kalki().pet.startDrag?.(offX, offY)
          return
        }
        lockOverlayHit(true)
        setPose('drag')
      }
      const now = performance.now()
      const vx = (ev.screenX - lastX) / Math.max(1, now - lastT) * 16
      lastX = ev.screenX
      lastT = now
      lean = lean * 0.75 + Math.max(-40, Math.min(40, -vx * 3)) * 0.25
      setTilt(lean)
      kalki().pet.moveTo(Math.round(ev.screenX - offX), Math.round(ev.screenY - offY))
    }

    const cancelPointer = (ev: PointerEvent) => {
      if (ev.pointerId === pointer) cancelDrag()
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

    const up = async (ev: PointerEvent) => {
      if (finished || ev.pointerId !== pointer) return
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
      const where = await kalki().pet.position().catch(() => null)
      if (gesture !== movementId.current) return
      if (where && overDock({ x: ev.screenX, y: ev.screenY }, where.dock, where.right)) {
        play('whooshIn')
        kalki().pet.dock()
        setPose('idle')
        return
      }
      play('thud')
      kalki().pet.savePosition()
      void act('drop', 560)
    }

    releaseGesture.current = cancelDrag
    // Reserve pointer input before the cursor can leave the small, moving sprite.
    lockOverlayHit(true)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancelDrag)
    el.addEventListener('lostpointercapture', cancelPointer)
  }

  useEffect(() => {
    const offRage = kalki().pet.onRageState?.((rs) => {
      const prev = lastRagePhase.current
      lastRagePhase.current = rs.phase
      setOsLocked(rs.phase === 'locked')
      if (rs.phase === 'countdown' && prev !== 'countdown') {
        setPose('rage')
        if (prefs?.rageLockSound !== false) play('glitchBeat')
      } else if (rs.phase === 'locking') {
        setPose('rage')
      } else if (rs.phase === 'cancelled' && prev !== 'cancelled') {
        void act('smirk', 1100)
        setTipNote('Standing down.')
        if (tipTimer.current) clearTimeout(tipTimer.current)
        tipTimer.current = setTimeout(() => setTipNote(''), 1600)
      } else if ((rs.phase === 'error' || rs.phase === 'unconfirmed') && prev !== rs.phase) {
        void act('annoyed', 1800)
        if (rs.lastOutcome) {
          setTipNote(rs.lastOutcome)
          if (tipTimer.current) clearTimeout(tipTimer.current)
          tipTimer.current = setTimeout(() => setTipNote(''), 3000)
        }
      } else if (rs.phase === 'idle' && (prev === 'countdown' || prev === 'locking' || prev === 'locked')) {
        setPose((p) => (p === 'rage' ? 'idle' : p))
      }
    })
    return () => { offRage?.() }
  }, [act, prefs?.rageLockSound])

  const handleHit = async () => {
    if (onboarding || hidingRef.current) return
    if (asleep.current) {
      asleep.current = false
      void act('wake', 900)
    }
    const armed = Boolean(prefs?.rageLockEnabled && prefs?.rageLockConsentAt)
    const res = await kalki().pet.rageTap?.()
    if (!res) {
      play('poke')
      void act('annoyed', 1200)
      return
    }
    if (res.stage === 'ignored') return

    const apiAction = res.stage === 'rage' && !res.blocked ? 'rage' : 'hit'
    if (res.stage === 'rage' && !res.blocked) {
      play('rage')
      setPose('rage')
    } else if (res.stage === 'warning') {
      play(prefs?.rageLockSound !== false ? 'rageWarn' : 'angry')
      void act('rage', 2000)
    } else if (res.stage === 'annoyed') {
      play('angry')
      void act('annoyed', 1500)
    } else {
      play('poke')
      void act('annoyed', 1100)
    }

    const reply = await kalki().post<{ text?: string }>('/api/pet/react', {
      hits: res.count,
      threshold: res.threshold,
      armed,
      action: apiAction,
    })
    const fallbackLine =
      res.stage === 'rage' && !res.blocked
        ? (prefs?.rageLockAction === 'sleep' ? 'That is it. Lock and nap time in three seconds.' : 'That is it. Locking Windows in three seconds.')
        : res.stage === 'warning'
          ? (armed ? 'Two more pokes and I lock your desktop.' : 'Seriously, mind the antenna.')
          : 'Hey! Hands off the antenna!'
    void speakPetLine(reply.ok && reply.data?.text ? reply.data.text : fallbackLine)
  }

  const onClick = () => {
    if (tapTimer.current) clearTimeout(tapTimer.current)
    // Delay single-tap counting by 220ms so double-clicking to talk never increments rage taps.
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null
      void handleHit()
    }, 220)
  }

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
        <div data-hit className="mb-1 max-w-[230px] rounded-full border border-line bg-panel/95 px-3 py-1 text-center text-[11.5px] font-medium text-fil shadow-lg">
          {tipNote}
        </div>
      )}
      {visibleNow && (
        <div data-hit onPointerDown={onPointerDown} onDoubleClick={() => { if (tapTimer.current) { clearTimeout(tapTimer.current); tapTimer.current = null } if (!onboarding) kalki().voice.toggle() }} onContextMenu={(e) => e.preventDefault()}
          onKeyDown={e => {
            if (onboarding || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return
            e.preventDefault()
            kalki().voice.toggle()
          }}
          className="relative cursor-grab touch-none rounded-full p-1 focus-visible:outline-2 focus-visible:outline-fil active:cursor-grabbing" aria-label={`${pet.name}, your KALKI companion. Click to poke, double-click to talk, drag to move or dock in notch, right-click for menu.`} role="button" tabIndex={0}>
          {voiceActive && <span aria-hidden="true" className="pointer-events-none absolute inset-x-[20%] bottom-1 h-3 rounded-[100%] bg-fil/35 blur-md motion-safe:animate-pulse" />}
          {compStyle === 'orb'
            ? <div className="pb-2"><Orb phase={orbPhase} level={voice.level} tilt={tilt} facing={facing} size={116} /></div>
            : compStyle === 'futuristic'
              ? <FuturisticCompanion pose={pose} mouth={mouth} tilt={tilt} facing={facing} size={136} accentColor={prefs?.companionAccentColor || '#38bdf8'} />
              : <Bolt pose={cinemaQuiet && !voiceActive && !dragging.current ? 'watch-movie' : pose} mouth={mouth} tilt={tilt} facing={facing} size={176} paused={paused}
                  eyeColor={compStyle === 'custom' ? prefs?.companionAccentColor || '#62f3ff' : undefined} species={pet.species} outfit={pet.outfit} />}
        </div>
      )}
    </div>
  )
}
