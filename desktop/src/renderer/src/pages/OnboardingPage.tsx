/**
 * Full-window onboarding inside KALKI's main shell, coordinated live with the
 * floating Pet and top Notch windows.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, ArrowUp, Check, Coffee, Flame, HeartHandshake,
  Keyboard, LayoutGrid, MessageSquare, Mic, MicOff, Mouse, Sparkles, Volume2, VolumeX,
} from 'lucide-react'
import { kalki, IDLE_VOICE, type Prefs, type TalkKey, type VoiceState } from '@/lib/bridge'
import { BrandMark } from '@/components/BrandMark'
import { speak, type Playback } from '@/audio/speech'
import { startMicCapture, stopMicCaptureAndTranscribe } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

function extractSpokenName(raw: string): string {
  let s = raw.trim().replace(/[.!?,"']+$/g, '')
  s = s.replace(/^(?:hi|hello|hey|yo|my name is|call me|i'm|i am|it's|this is)\s+/i, '').trim()
  s = s.replace(/^(?:just|you can call me)\s+/i, '').trim()
  return s.slice(0, 60)
}

type Stage =
  | 'name'
  | 'lang'
  | 'source'
  | 'focus'
  | 'personality'
  | 'talk'
  | 'notch'
  | 'try'

const ABOUT_STAGES: Stage[] = ['name', 'lang', 'source', 'focus']
const MEET_STAGES: Stage[] = ['personality', 'talk', 'notch']

const LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'en-IN', label: 'English' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'es-ES', label: 'Español' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'fr-FR', label: 'Français' },
]

const SOURCES = ['YouTube', 'GitHub', 'X / Twitter', 'Discord', 'A friend', 'Somewhere else']

const WORK_MODES = [
  { id: 'dev', label: 'Coding & building' },
  { id: 'study', label: 'Studying & research' },
  { id: 'work', label: 'Work & daily tasks' },
  { id: 'all', label: 'A bit of everything' },
]

const PERSONAS: Array<{ id: 'buddy' | 'savage' | 'calm'; label: string; desc: string; icon: typeof HeartHandshake; cue: string }> = [
  { id: 'buddy', label: 'Buddy', desc: 'Warm, encouraging and on your side.', icon: HeartHandshake, cue: 'happy' },
  { id: 'savage', label: 'Savage', desc: 'Blunt, witty and completely unfiltered.', icon: Flame, cue: 'annoyed' },
  { id: 'calm', label: 'Calm', desc: 'Quiet, grounded and straight to the point.', icon: Coffee, cue: 'idle' },
]

function DotMatrix({ level }: { level: number }) {
  const cols = 18
  const rows = 5
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => p + 0.35), 75)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="flex h-24 items-center justify-center gap-2" aria-hidden="true">
      {Array.from({ length: cols }, (_, c) => {
        const distCenter = 1 - Math.abs(c - (cols - 1) / 2) / ((cols - 1) / 2)
        const wave = 0.4 + 0.6 * Math.abs(Math.sin(c * 0.65 + phase))
        const energy = Math.min(1, 0.12 + level * 1.4 * distCenter * wave)
        const activeRows = Math.max(1, Math.round(energy * rows))
        return (
          <div key={c} className="flex flex-col items-center justify-center gap-1.5">
            {Array.from({ length: rows }, (__, r) => {
              const centerDist = Math.abs(r - (rows - 1) / 2)
              const lit = centerDist <= (activeRows - 1) / 2
              return (
                <span
                  key={r}
                  className={`size-1.5 rounded-full transition-all duration-75 ${
                    lit ? 'bg-fil shadow-[0_0_8px_rgba(239,227,207,0.35)]' : 'bg-line'
                  }`}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

export function OnboardingPage({ prefs }: { prefs: Prefs }) {
  const sidecar = useStore((s) => s.sidecar)
  const ready = sidecar.phase === 'ready'

  const [stage, setStage] = useState<Stage>('name')
  const [name, setName] = useState('')
  const [lang, setLang] = useState('en-IN')
  const [foundVia, setFoundVia] = useState('')
  const [workMode, setWorkMode] = useState('')
  const [persona, setPersona] = useState<'buddy' | 'savage' | 'calm'>('buddy')
  const [talkKey, setTalkKey] = useState<TalkKey | null>(prefs.talkKey)
  const [capturing, setCapturing] = useState(false)
  const [notchFeature, setNotchFeature] = useState<'glance' | 'controls' | 'chat' | 'pull'>('glance')
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [muted, setMuted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [voiceAnsPhase, setVoiceAnsPhase] = useState<'idle' | 'listening' | 'transcribing'>('idle')
  const [voiceAnsHeard, setVoiceAnsHeard] = useState('')
  const [voiceAnsLevel, setVoiceAnsLevel] = useState(0)

  // Live microphone preview meter on "talk" step
  const [micReady, setMicReady] = useState<'idle' | 'ok' | 'denied' | 'missing'>('idle')
  const [micLevel, setMicLevel] = useState(0)

  const playback = useRef<Playback | null>(null)
  const sawVoiceTurn = useRef(false)

  useEffect(() => {
    setTalkKey(prefs.talkKey)
  }, [prefs.talkKey])

  useEffect(() => {
    kalki().account.get().then((a) => {
      if (a.phase === 'signedIn' && a.user.firstName) {
        setName((prev) => prev || a.user.firstName)
      }
    })
    return kalki().voice.onState(setVoice)
  }, [])

  // Request and monitor live microphone waveform during Talk & Try stages
  useEffect(() => {
    if (stage !== 'talk' && stage !== 'try') {
      setMicLevel(0)
      return
    }
    let stopped = false
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    let raf = 0

    const startMeter = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        ctx = new AudioContext()
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        src.connect(analyser)
        const buf = new Uint8Array(analyser.fftSize)
        setMicReady('ok')
        const tick = () => {
          if (stopped) return
          analyser.getByteTimeDomainData(buf)
          let sum = 0
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128
            sum += v * v
          }
          const rms = Math.sqrt(sum / buf.length)
          setMicLevel(Math.min(1, rms * 5.5))
          raf = requestAnimationFrame(tick)
        }
        tick()
      } catch (err) {
        if (!stopped) {
          const domName = err instanceof DOMException ? err.name : ''
          setMicReady(domName === 'NotFoundError' || domName === 'OverconstrainedError' ? 'missing' : 'denied')
        }
      }
    }
    void startMeter()
    return () => {
      stopped = true
      if (raf) cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close()
    }
  }, [stage])

  // Auto-advance Try stage after a real voice turn completes
  useEffect(() => {
    if (stage !== 'try') {
      sawVoiceTurn.current = false
      return
    }
    if (voice.phase === 'speaking' || (voice.phase === 'idle' && voice.reply)) {
      sawVoiceTurn.current = true
    }
    if (sawVoiceTurn.current && voice.phase === 'idle') {
      const id = setTimeout(() => finish(), 900)
      return () => clearTimeout(id)
    }
    return undefined
  }, [stage, voice.phase, voice.reply])

  const firstName = name.trim().split(/\s+/)[0] || 'there'

  const lineForStage = useMemo<Record<Stage, string>>(() => ({
    name: "Hi, I'm KALKI. What should I call you?",
    lang: `Nice to meet you, ${firstName}. What language should I use?`,
    source: 'How did you find out about KALKI?',
    focus: `Hey ${firstName}. What do you mostly use your PC for?`,
    personality: 'Pick how I should talk to you.',
    talk: 'Pick your talk button. Hold it anywhere, say what you need, and let go.',
    notch: 'Want quick controls tucked at the top of your screen? Look up.',
    try: `All set, ${firstName}! Try holding ${talkKey?.label ?? 'your talk button'} and asking me something.`,
  }), [firstName, talkKey])

  // Cue Pet pose and speak step prompt cleanly when stage changes
  useEffect(() => {
    const poseMap: Record<Stage, string> = {
      name: 'wave',
      lang: 'look-left',
      source: 'idle',
      focus: 'happy',
      personality: 'happy',
      talk: 'listen',
      notch: 'look-right',
      try: 'speak',
    }
    kalki().pet.cue({ pose: poseMap[stage] })
    if (stage === 'notch') {
      kalki().notch.preview({ open: prefs.notchMode !== 'off', tab: 'grid' })
    } else {
      kalki().notch.preview({ open: false })
    }

    if (!ready || muted) return
    playback.current?.stop()
    void speak(lineForStage[stage], () => {}).then((p) => {
      playback.current = p
    })
    return () => playback.current?.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, ready, muted])

  const saveAboutSettings = async (extra?: { name?: string; lang?: string; source?: string; work?: string }) => {
    const cleanName = (extra?.name ?? name).trim().slice(0, 60)
    if (!cleanName) return false
    setSaving(true)
    setError('')
    const chosenLang = extra?.lang ?? lang
    const chosenSrc = extra?.source ?? foundVia
    const chosenWork = extra?.work ?? workMode

    const r = await kalki().post('/api/settings/save', {
      OWNER_NAME: cleanName,
      STT_LANGUAGE: chosenLang,
      ...(chosenSrc ? { ONBOARDING_SOURCE: chosenSrc } : {}),
      ...(chosenWork ? { ONBOARDING_FOCUS: chosenWork } : {}),
    })
    setSaving(false)
    if (!r.ok) {
      setError("Couldn't reach KALKI's local service yet. Try again in a moment.")
      return false
    }
    return true
  }

  const choosePersona = async (id: 'buddy' | 'savage' | 'calm', cuePose: string) => {
    play('tick')
    setPersona(id)
    kalki().pet.cue({ pose: cuePose })
    await kalki().post('/api/settings/save', { PERSONA: id, ROAST_MODE: id === 'savage' })
  }

  const captureTalkKey = async () => {
    setCapturing(true)
    setError('')
    const captured = await kalki().prefs.captureKey()
    setCapturing(false)
    if (captured) {
      play('pop')
      setTalkKey(captured)
      await kalki().prefs.set({ talkKey: captured })
    } else {
      setError('No key or side mouse button pressed.')
    }
  }

  const setNotchMode = async (mode: 'always' | 'hover' | 'off') => {
    play('tick')
    await kalki().prefs.set({ notchMode: mode })
    if (mode === 'off') {
      kalki().notch.preview({ open: false })
    } else {
      kalki().notch.preview({ open: true, tab: 'grid' })
    }
  }

  const finish = () => {
    playback.current?.stop()
    kalki().notch.preview({ open: false })
    play('done')
    kalki().pet.onboarded()
  }

  const toggleVoiceAnswer = async () => {
    if (voiceAnsPhase === 'transcribing') return
    if (voiceAnsPhase === 'idle') {
      playback.current?.stop()
      setError('')
      setVoiceAnsHeard('')
      const started = await startMicCapture((lvl) => setVoiceAnsLevel(lvl))
      if (started) {
        setVoiceAnsPhase('listening')
        kalki().pet.cue({ pose: 'listen' })
      } else {
        setError('Could not start microphone capture — check microphone permission or type below.')
      }
      return
    }
    setVoiceAnsPhase('transcribing')
    setVoiceAnsLevel(0)
    const res = await stopMicCaptureAndTranscribe()
    setVoiceAnsPhase('idle')
    if (!res.ok || !res.text) {
      setError(res.error || "Didn't catch that — try again or type below.")
      return
    }
    const raw = res.text.trim()
    const low = raw.toLowerCase()
    setVoiceAnsHeard(raw)
    if (stage === 'name') {
      const parsed = extractSpokenName(raw)
      if (!parsed) return
      setName(parsed)
      const ok = await saveAboutSettings({ name: parsed })
      if (ok) { play('pop'); setStage('lang') }
    } else if (stage === 'lang') {
      const hit = LANGUAGES.find((l) => low.includes(l.label.toLowerCase().split(' ')[0]) || low.includes(l.code.toLowerCase()))
        ?? (low.includes('hindi') ? LANGUAGES[2] : low.includes('spanish') ? LANGUAGES[3] : low.includes('german') ? LANGUAGES[4] : low.includes('french') ? LANGUAGES[5] : LANGUAGES[0])
      setLang(hit.code)
      const ok = await saveAboutSettings({ lang: hit.code })
      if (ok) { play('tick'); setStage('source') }
    } else if (stage === 'source') {
      const hit = SOURCES.find((s) => low.includes(s.toLowerCase().replace(' / twitter', ''))) || raw.slice(0, 40)
      setFoundVia(hit)
      const ok = await saveAboutSettings({ source: hit })
      if (ok) { play('tick'); setStage('focus') }
    } else if (stage === 'focus') {
      const hit = WORK_MODES.find((w) => low.includes(w.id) || low.includes(w.label.split(' ')[0].toLowerCase()))
        ?? WORK_MODES[3]
      setWorkMode(hit.id)
      const ok = await saveAboutSettings({ work: hit.id })
      if (ok) { play('tick'); setStage('personality') }
    } else if (stage === 'personality') {
      const hit = low.includes('savage') || low.includes('roast') || low.includes('blunt')
        ? PERSONAS[1]
        : low.includes('calm') || low.includes('quiet') || low.includes('chill')
          ? PERSONAS[2]
          : PERSONAS[0]
      await choosePersona(hit.id, hit.cue)
      setStage('talk')
    } else if (stage === 'notch') {
      if (low.includes('off') || low.includes('no thanks') || low.includes('hide')) {
        await setNotchMode('off')
      } else if (low.includes('hover')) {
        await setNotchMode('hover')
      } else {
        await setNotchMode('always')
      }
      setStage('try')
    }
  }

  const phaseIndex = ABOUT_STAGES.includes(stage) ? 0 : MEET_STAGES.includes(stage) ? 1 : 2
  const stageMeta = ABOUT_STAGES.includes(stage)
    ? `About you · ${ABOUT_STAGES.indexOf(stage) + 1} of ${ABOUT_STAGES.length}`
    : MEET_STAGES.includes(stage)
      ? `Meet KALKI · ${MEET_STAGES.indexOf(stage) + 1} of ${MEET_STAGES.length}`
      : 'All set · Try voice'

  const breadcrumbs = [
    name.trim() && stage !== 'name' ? name.trim() : '',
    stage !== 'name' && stage !== 'lang' ? (LANGUAGES.find((l) => l.code === lang)?.label ?? lang) : '',
    stage === 'focus' && foundVia ? foundVia : '',
  ].filter(Boolean)

  return (
    <div className="flex h-full flex-col bg-void text-text select-none">
      {/* Top frameless titlebar + setup progress */}
      <header className="drag flex h-12 shrink-0 items-center justify-between px-6 pr-[154px]">
        <div className="no-drag flex items-center gap-3">
          <BrandMark size={20} />
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`h-1 rounded-full transition-all ${
                  idx === phaseIndex ? 'w-7 bg-fil' : idx < phaseIndex ? 'w-3 bg-fil/45' : 'w-3 bg-line'
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-mut">{stageMeta}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            playback.current?.stop()
            setMuted((m) => !m)
          }}
          className="no-drag surface-pill inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text"
        >
          {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          {muted ? 'Voice muted' : 'Stop voice'}
        </button>
      </header>

      {/* Main centered stage */}
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-8 pb-8">
        {breadcrumbs.length > 0 && (
          <div className="mb-6 flex items-center gap-2 text-[12px] text-mut">
            {breadcrumbs.map((crumb, i) => (
              <span key={crumb} className="inline-flex items-center gap-2">
                {i > 0 && <span className="text-faint">·</span>}
                <span>{crumb}</span>
              </span>
            ))}
          </div>
        )}

        {/* 1.1 Name */}
        {stage === 'name' && (
          <div className="w-full max-w-[520px] text-center">
            <h1 className="mb-6 text-[30px] font-semibold tracking-tight text-text">
              Hi, I&apos;m KALKI. What should I call you?
            </h1>
            <form
              className="surface-soft mx-auto flex max-w-[400px] items-center rounded-xl p-1.5 shadow-[0_0_35px_rgba(239,227,207,0.06)] focus-within:border-fil/60"
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim()) return
                play('pop')
                void saveAboutSettings().then((ok) => { if (ok) setStage('lang') })
              }}
            >
              <label htmlFor="ob-name-input" className="sr-only">Your name</label>
              <input
                id="ob-name-input"
                autoFocus
                value={name}
                maxLength={60}
                placeholder="Your first name"
                onChange={(e) => setName(e.target.value)}
                className="no-focus-ring min-w-0 flex-1 bg-transparent px-3 py-2 text-[15px] text-text outline-none shadow-none placeholder:text-faint"
              />
              <button
                type="submit"
                disabled={!name.trim() || saving}
                aria-label="Continue"
                className="grid size-9 place-items-center rounded-lg bg-fil text-on-fil transition hover:opacity-90 disabled:opacity-40"
              >
                <ArrowRight size={16} />
              </button>
            </form>
            {error && <p role="alert" className="mt-3 text-[12.5px] text-dng">{error}</p>}
          </div>
        )}

        {/* 1.2 Language */}
        {stage === 'lang' && (
          <div className="w-full max-w-[560px] text-center">
            <h1 className="mb-6 text-[28px] font-semibold tracking-tight text-text">What language should I use?</h1>
            <div className="grid grid-cols-3 gap-2.5">
              {LANGUAGES.map((l) => {
                const selected = lang === l.code
                return (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => {
                      play('tick')
                      setLang(l.code)
                      void saveAboutSettings({ lang: l.code }).then((ok) => { if (ok) setStage('source') })
                    }}
                    className={`rounded-xl border px-4 py-3 text-[13.5px] font-medium transition ${
                      selected
                        ? 'border-fil/70 bg-fil/10 text-text shadow-[0_0_24px_rgba(239,227,207,0.1)]'
                        : 'border-line bg-raised/60 text-t2 hover:border-lst hover:bg-overlay'
                    }`}
                  >
                    {l.label}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => setStage('name')}
              className="mt-6 inline-flex items-center gap-1.5 text-[12.5px] text-mut hover:text-text"
            >
              <ArrowLeft size={13} /> Back
            </button>
          </div>
        )}

        {/* 1.3 Source */}
        {stage === 'source' && (
          <div className="w-full max-w-[600px] text-center">
            <h1 className="mb-6 text-[28px] font-semibold tracking-tight text-text">How did you find KALKI?</h1>
            <div className="flex flex-wrap justify-center gap-2.5">
              {SOURCES.map((src) => {
                const selected = foundVia === src
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => {
                      play('tick')
                      setFoundVia(src)
                      void saveAboutSettings({ source: src }).then((ok) => { if (ok) setStage('focus') })
                    }}
                    className={`rounded-xl border px-5 py-2.5 text-[13.5px] font-medium transition ${
                      selected
                        ? 'border-fil/70 bg-fil/10 text-text'
                        : 'border-line bg-raised/60 text-t2 hover:border-lst hover:bg-overlay'
                    }`}
                  >
                    {src}
                  </button>
                )
              })}
            </div>
            <div className="mt-7 flex items-center justify-center gap-6 text-[12.5px] text-mut">
              <button type="button" onClick={() => setStage('lang')} className="hover:text-text">Back</button>
              <button type="button" onClick={() => setStage('focus')} className="hover:text-text">Skip</button>
            </div>
          </div>
        )}

        {/* 1.4 Work context */}
        {stage === 'focus' && (
          <div className="w-full max-w-[620px]">
            <h1 className="mb-2 text-[28px] font-semibold tracking-tight text-text">
              Yo {firstName}, I&apos;m KALKI
            </h1>
            <p className="mb-5 text-[14.5px] text-mut">What do you mostly use your PC for?</p>
            <div className="flex flex-wrap gap-2.5">
              {WORK_MODES.map((m) => {
                const selected = workMode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { play('tick'); setWorkMode(m.id) }}
                    className={`rounded-xl border px-4 py-2.5 text-[13.5px] font-medium transition ${
                      selected
                        ? 'border-fil/75 bg-fil/12 text-text'
                        : 'border-line bg-raised/60 text-t2 hover:border-lst hover:bg-overlay'
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
            <div className="mt-10 flex items-center justify-between">
              <button type="button" onClick={() => setStage('source')} className="text-[13px] text-mut hover:text-text">
                Back
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStage('personality')}
                  className="px-3 py-1.5 text-[13px] text-mut hover:text-text"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    play('pop')
                    void saveAboutSettings().then((ok) => { if (ok) setStage('personality') })
                  }}
                  className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90 disabled:opacity-40"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2.1 Personality · 2.2 Talk · 2.3 Notch */}
        {MEET_STAGES.includes(stage) && (
          <div className="w-full max-w-[780px]">
            {/* Sub-step pills */}
            <div className="mb-6 flex items-center gap-2">
              {[
                { key: 'personality' as Stage, n: 1, label: 'Personality' },
                { key: 'talk' as Stage, n: 2, label: 'Talk button' },
                { key: 'notch' as Stage, n: 3, label: 'Notch' },
              ].map((t) => {
                const active = stage === t.key
                const done = MEET_STAGES.indexOf(stage) > MEET_STAGES.indexOf(t.key)
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setStage(t.key)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] transition ${
                      active
                        ? 'border-fil/50 bg-fil/12 text-text'
                        : done
                          ? 'border-line bg-raised/60 text-t2'
                          : 'border-subtle text-mut hover:text-t2'
                    }`}
                  >
                    <span className={`grid size-4 place-items-center rounded-full text-[10px] font-semibold ${
                      done ? 'bg-fil text-on-fil' : active ? 'bg-fil text-on-fil' : 'bg-line text-mut'
                    }`}>
                      {done ? <Check size={10} /> : t.n}
                    </span>
                    {t.label}
                  </button>
                )
              })}
            </div>

            {stage === 'personality' && (
              <>
                <h1 className="mb-6 text-[26px] font-semibold tracking-tight text-text">Choose my personality</h1>
                <div className="grid grid-cols-3 gap-3.5">
                  {PERSONAS.map((p) => {
                    const Icon = p.icon
                    const selected = persona === p.id
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => void choosePersona(p.id, p.cue)}
                        className={`relative flex flex-col items-center rounded-2xl border px-5 py-7 text-center transition ${
                          selected
                            ? 'border-fil/70 bg-fil/[0.07] shadow-[0_0_30px_rgba(239,227,207,0.08)]'
                            : 'border-line bg-raised/50 hover:border-lst hover:bg-overlay'
                        }`}
                      >
                        <span className={`absolute top-3.5 right-3.5 grid size-5 place-items-center rounded-full border ${
                          selected ? 'border-fil bg-fil text-on-fil' : 'border-lst'
                        }`}>
                          {selected && <Check size={12} />}
                        </span>
                        <span className="surface-soft mb-4 grid size-11 place-items-center rounded-xl text-fil">
                          <Icon size={20} />
                        </span>
                        <span className="text-[15px] font-semibold text-text">{p.label}</span>
                        <span className="mt-1.5 text-[12.5px] leading-relaxed text-mut">{p.desc}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-8 flex items-center justify-between">
                  <div className="flex items-center gap-4 text-[12.5px] text-mut">
                    <button type="button" onClick={() => setStage('focus')} className="hover:text-text">Back</button>
                    <span>You can change these later in Settings.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { play('pop'); setStage('talk') }}
                    className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90"
                  >
                    Continue
                  </button>
                </div>
              </>
            )}

            {stage === 'talk' && (
              <>
                <h1 className="mb-1.5 text-[26px] font-semibold tracking-tight text-text">How you&apos;ll talk to me</h1>
                <p className="mb-5 text-[13.5px] text-mut">
                  Hold a button, say what you need, let go. Works from any app.
                </p>

                <div className="space-y-3.5">
                  <div className="surface-soft rounded-2xl p-5">
                    <DotMatrix level={micLevel} />
                    <div className="mt-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-[14px] font-medium text-text">Let me hear you</div>
                        <div className="text-[12px] text-mut">Speak naturally — KALKI responds fast without stealing focus.</div>
                      </div>
                      {micReady === 'ok' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-fil/12 px-3 py-1 text-[12px] font-medium text-fil">
                          <Mic size={13} /> Microphone on. I can hear you.
                        </span>
                      ) : micReady === 'denied' || micReady === 'missing' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-dng/15 px-3 py-1 text-[12px] text-dng">
                          <MicOff size={13} /> {micReady === 'missing' ? 'No microphone detected' : 'Mic access blocked in Windows'}
                        </span>
                      ) : (
                        <span className="text-[12px] text-mut">Checking microphone…</span>
                      )}
                    </div>
                  </div>

                  <div className="surface-soft flex items-center justify-between rounded-2xl px-5 py-4">
                    <div className="flex items-center gap-3.5">
                      <span className="surface-soft grid size-11 place-items-center rounded-xl text-fil">
                        {talkKey?.kind === 'mouse' ? <Mouse size={20} /> : <Keyboard size={20} />}
                      </span>
                      <div>
                        <div className="text-[14px] font-medium text-text">
                          {prefs.hotkeyAvailable === false
                            ? 'Talk hotkey unavailable on this PC'
                            : talkKey ? `Talk button: ${talkKey.label}` : 'Pick a hold-to-talk key or side mouse button'}
                        </div>
                        <div className="text-[12px] text-mut">
                          {capturing
                            ? 'Press any key or Mouse 4 / Mouse 5 now…'
                            : error || 'Recommended: Mouse 5 or F9. You can also click the pet anytime.'}
                        </div>
                      </div>
                    </div>
                    {prefs.hotkeyAvailable !== false && (
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={() => void captureTalkKey()}
                        className="surface-pill rounded-lg px-3.5 py-2 text-[12.5px] font-medium text-text disabled:opacity-50"
                      >
                        {capturing ? 'Listening…' : talkKey ? 'Change button' : 'Capture button'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-7 flex items-center justify-between">
                  <button type="button" onClick={() => setStage('personality')} className="text-[12.5px] text-mut hover:text-text">
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => { play('pop'); setStage('notch') }}
                    className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90"
                  >
                    Continue
                  </button>
                </div>
              </>
            )}

            {stage === 'notch' && (
              <>
                <h1 className="mb-5 text-[26px] font-semibold tracking-tight text-text">
                  Want quick controls at the top of your screen?
                </h1>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { id: 'always' as const, label: 'Always there', hint: 'Small live pill at top centre' },
                    { id: 'hover' as const, label: 'Pops up on hover', hint: 'Hidden until cursor hits top edge' },
                    { id: 'off' as const, label: 'No thanks', hint: 'Turn it on anytime in Settings' },
                  ].map((m) => {
                    const selected = prefs.notchMode === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => void setNotchMode(m.id)}
                        className={`relative flex flex-col items-center justify-center rounded-2xl border px-4 py-5 text-center transition ${
                          selected
                            ? 'border-fil/70 bg-fil/[0.08]'
                            : 'border-line bg-raised/50 hover:border-lst hover:bg-overlay'
                        }`}
                      >
                        <span className={`absolute top-3 right-3 grid size-4 place-items-center rounded-full border ${
                          selected ? 'border-fil bg-fil text-on-fil' : 'border-lst'
                        }`}>
                          {selected && <Check size={10} />}
                        </span>
                        <span className="text-[14px] font-medium text-text">{m.label}</span>
                        <span className="mt-1 text-[11.5px] text-mut">{m.hint}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="surface-soft mt-4 rounded-2xl p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-text">
                      <span className="size-2 rounded-full bg-fil" /> What the notch does
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        play('tick')
                        kalki().notch.preview({ open: true, tab: 'grid' })
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-fil/35 bg-fil/10 px-3 py-1 text-[11.5px] font-medium text-fil hover:bg-fil/20"
                    >
                      <ArrowUp size={12} /> Look up
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2.5">
                    {[
                      { id: 'glance' as const, icon: Sparkles, title: 'Your day & PC stats at a glance', action: () => kalki().notch.preview({ open: true, tab: 'grid' }) },
                      { id: 'controls' as const, icon: LayoutGrid, title: 'Music, mic & pending approvals', action: () => kalki().notch.preview({ open: true, tab: 'grid' }) },
                      { id: 'chat' as const, icon: MessageSquare, title: 'Quick chat right from the top bar', action: () => kalki().notch.preview({ open: true, tab: 'chat' }) },
                      { id: 'pull' as const, icon: Mic, title: 'Dock & pull me onto your screen', action: () => { kalki().pet.dock(); kalki().notch.preview({ open: true, tab: 'grid' }) } },
                    ].map((item) => {
                      const Icon = item.icon
                      const active = notchFeature === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            play('tick')
                            setNotchFeature(item.id)
                            item.action()
                          }}
                          className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-center text-[11.5px] transition ${
                            active
                              ? 'border-fil/65 bg-fil/10 text-text'
                              : 'border-subtle bg-raised/40 text-t2 hover:border-lst hover:text-text'
                          }`}
                        >
                          <Icon size={16} className="text-fil" />
                          <span className="leading-snug">{item.title}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-7 flex items-center justify-between">
                  <button type="button" onClick={() => setStage('talk')} className="text-[12.5px] text-mut hover:text-text">
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      play('pop')
                      kalki().notch.preview({ open: false })
                      setStage('try')
                    }}
                    className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90"
                  >
                    Continue
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* 3. Try voice out loud */}
        {stage === 'try' && (
          <div className="w-full max-w-[560px] text-center">
            <div className="mx-auto mb-3 flex items-center justify-center gap-1.5" aria-hidden="true">
              {[0.3, 0.7, 1, 0.5].map((scale, i) => (
                <span
                  key={i}
                  className="w-1 rounded-full bg-fil transition-all duration-100"
                  style={{ height: 6 + Math.round(micLevel * 20 * scale) }}
                />
              ))}
            </div>
            <h1 className="mb-6 text-[28px] font-semibold leading-snug tracking-tight text-text">
              “What time is it and what&apos;s on my day?”
            </h1>
            <button
              type="button"
              onPointerDown={(e) => {
                if (e.button !== 0) return
                try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* optional */ }
                if (voice.phase === 'idle' || voice.phase === 'error') kalki().voice.toggle()
              }}
              onPointerUp={(e) => {
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
                } catch { /* ignore */ }
                if (voice.phase === 'listening') kalki().voice.toggle()
              }}
              onPointerCancel={() => {
                if (voice.phase === 'listening') kalki().voice.toggle()
              }}
              onBlur={() => {
                if (voice.phase === 'listening') kalki().voice.toggle()
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13px] font-medium transition ${
                voice.phase === 'listening'
                  ? 'border-fil bg-fil text-on-fil'
                  : 'surface-pill border-line text-text'
              }`}
            >
              <Mic size={14} />
              {voice.phase === 'listening'
                ? 'Listening… release when done'
                : voice.phase === 'thinking' || voice.phase === 'transcribing'
                  ? 'Thinking…'
                  : voice.phase === 'speaking'
                    ? 'Answering…'
                    : <>Hold here or <kbd className="surface-soft rounded px-1.5 py-0.5 font-mono text-[11px]">{talkKey?.label ?? 'click'}</kbd> and say it</>}
            </button>

            {voice.heard && <p className="mt-4 text-[13px] text-t2">Heard: “{voice.heard}”</p>}
            {voice.reply && <p className="mt-2 text-[13px] text-fil">{voice.reply}</p>}
            {voice.phase === 'error' && voice.error && <p className="mt-3 text-[12.5px] text-dng">{voice.error}</p>}

            <div className="mx-auto mt-6 max-w-[460px] rounded-xl border border-line bg-inset/80 px-4 py-3 text-left text-[12px] leading-5 text-mut">
              <strong className="text-text">Closed Beta defaults:</strong> KALKI Cloud handles chat &amp; voice out of the box within daily beta quota (or add BYO keys / offline Ollama anytime in Settings). Screen awareness only reads pixels when you explicitly ask, and all memories stay encrypted locally.
            </div>

            <div className="mt-10 flex items-center justify-between">
              <button type="button" onClick={() => setStage('notch')} className="text-[12.5px] text-mut hover:text-text">
                Back
              </button>
              <button
                type="button"
                onClick={finish}
                className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90"
              >
                Finish setup
              </button>
            </div>
          </div>
        )}
        {/* Conversational voice answer bar for setup questions */}
        {stage !== 'talk' && stage !== 'try' && ready && (
          <div className="mt-8 flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={voiceAnsPhase === 'transcribing'}
              onClick={() => void toggleVoiceAnswer()}
              className={`kl-btn-press inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[12.5px] transition ${
                voiceAnsPhase === 'listening'
                  ? 'border-fil bg-fil text-on-fil'
                  : 'surface-pill border-line text-t2 hover:text-text'
              }`}
            >
              <Mic size={13} className={voiceAnsPhase === 'listening' ? 'animate-pulse' : ''} />
              {voiceAnsPhase === 'listening'
                ? 'Listening… click when done'
                : voiceAnsPhase === 'transcribing'
                  ? 'Understanding your answer…'
                  : 'Or answer by voice'}
              {voiceAnsPhase === 'listening' && (
                <span className="ml-1 inline-block h-2 rounded-full bg-on-fil/70 transition-all" style={{ width: 8 + Math.round(voiceAnsLevel * 22) }} />
              )}
            </button>
            {voiceAnsHeard && (
              <span className="text-[12px] text-mut">Heard: “{voiceAnsHeard}”</span>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
