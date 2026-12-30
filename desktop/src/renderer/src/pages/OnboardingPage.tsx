/**
 * Full-window onboarding inside KALKI's main shell, coordinated live with the
 * floating Pet and top Notch windows.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Mic, Volume2, VolumeX } from 'lucide-react'
import { kalki, IDLE_VOICE, type Prefs, type TalkKey, type VoiceState } from '@/lib/bridge'
import { BrandMark } from '@/components/BrandMark'
import { speak, type Playback } from '@/audio/speech'
import { startMicCapture, stopMicCaptureAndTranscribe, setVoiceLanguageHint } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'
import { QuickSetup } from '@/components/onboarding/QuickSetup'
import { OnboardingAboutSteps } from '@/components/onboarding/OnboardingAboutSteps'
import { OnboardingSetupSteps } from '@/components/onboarding/OnboardingSetupSteps'
import {
  ABOUT_STAGES, extractSpokenName, flushQueuedSettings, getObCopy, LANGUAGES,
  matchSpokenLanguage, MEET_STAGES, PERSONAS, saveSettings, SOURCES, type Stage, WORK_MODES,
} from '@/components/onboarding/onboardingData'

export function OnboardingPage({ prefs }: { prefs: Prefs }) {
  const [fullSetup, setFullSetup] = useState(false)
  if (fullSetup) return <FullSetup prefs={prefs} />
  return <QuickSetup prefs={prefs} openFullSetup={() => setFullSetup(true)} />
}

function FullSetup({ prefs }: { prefs: Prefs }) {
  const sidecar = useStore((s) => s.sidecar)
  const ready = sidecar.phase === 'ready'

  const [stage, setStage] = useState<Stage>('name')
  const [name, setName] = useState('')
  const [lang, setLang] = useState('en-IN')
  const [foundVia, setFoundVia] = useState('')
  const [workMode, setWorkMode] = useState('')
  const [persona, setPersona] = useState<'buddy' | 'calm'>('buddy')
  const [welcomeBack, setWelcomeBack] = useState(false)
  const [talkKey, setTalkKey] = useState<TalkKey | null>(prefs.talkKey)
  const [capturing, setCapturing] = useState(false)
  const [notchFeature, setNotchFeature] = useState<'glance' | 'controls' | 'chat' | 'pull'>('glance')
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [muted, setMuted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (ready) void flushQueuedSettings()
  }, [ready])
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

  // Request and monitor live microphone waveform during Talk step only (avoid holding mic open during Try step)
  useEffect(() => {
    if (stage !== 'talk') {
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
  const copy = useMemo(() => getObCopy(lang), [lang])

  const lineForStage = useMemo<Record<Stage, string>>(
    () => copy.lines(firstName, talkKey?.label ?? 'your talk button'),
    [copy, firstName, talkKey],
  )

  // Cue Pet pose and speak step prompt cleanly when stage or selected language changes
  useEffect(() => {
    const poseMap: Record<Stage, string> = {
      name: 'wave',
      lang: 'look-left',
      source: 'idle',
      focus: 'happy',
      look: 'look-right',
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
    let alive = true
    playback.current?.stop()
    playback.current = null
    void speak(lineForStage[stage], () => {}, {
      muted,
      volume: prefs.speechVolume ?? 100,
      outputDeviceId: prefs.outputDeviceId || '',
      texture: prefs.voiceTexture ?? 'natural',
    }).then((p) => {
      if (!alive) {
        p?.stop()
        return
      }
      playback.current = p
    })
    return () => {
      alive = false
      playback.current?.stop()
      playback.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, ready, muted, lang])

  const saveAboutSettings = async (extra?: { name?: string; lang?: string; source?: string; work?: string }) => {
    const cleanName = (extra?.name ?? name).trim().slice(0, 60)
    if (!cleanName) return false
    setSaving(true)
    setError('')
    const chosenLang = extra?.lang ?? lang
    const chosenSrc = extra?.source ?? foundVia
    const chosenWork = extra?.work ?? workMode
    if (extra?.lang) setVoiceLanguageHint(chosenLang)

    const saved = await saveSettings({
      OWNER_NAME: cleanName,
      STT_LANGUAGE: chosenLang,
      ...(chosenSrc ? { ONBOARDING_SOURCE: chosenSrc } : {}),
      ...(chosenWork ? { ONBOARDING_FOCUS: chosenWork } : {}),
    })
    setSaving(false)
    if (!saved) {
      setError("KALKI couldn't save that. Try again.")
      return false
    }
    return true
  }

  const choosePersona = async (id: 'buddy' | 'calm', cuePose: string) => {
    play('tick')
    setPersona(id)
    kalki().pet.cue({ pose: cuePose })
    await saveSettings({ PERSONA: id, ROAST_MODE: false })
    if (ready && !muted) {
      playback.current?.stop()
      playback.current = null
      void speak(copy.personaSample[id], () => {}, {
        muted,
        volume: prefs.speechVolume ?? 100,
        outputDeviceId: prefs.outputDeviceId || '',
        texture: prefs.voiceTexture ?? 'natural',
      }).then((p) => { playback.current = p })
    }
  }

  const captureTalkKey = async (preset?: TalkKey) => {
    setCapturing(true)
    setError('')
    try {
      const captured = preset ?? await kalki().prefs.captureKey()
      if (!captured) return
      await kalki().prefs.set({ talkKey: captured })
      setTalkKey(captured)
      play('pop')
    } catch {
      setError('Could not set the talk button. Try again.')
    } finally {
      setCapturing(false)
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

  const chooseLook = async (mode: 'dark' | 'light' | 'system') => {
    play('tick')
    await kalki().prefs.set({ theme: mode })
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
    const res = await stopMicCaptureAndTranscribe({ language: stage === 'lang' ? '' : lang })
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
      const hit = matchSpokenLanguage(low)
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
      if (ok) { play('tick'); setStage('look') }
    } else if (stage === 'look') {
      const mode = low.includes('system') || low.includes('windows') ? 'system' : low.includes('light') || low.includes('bright') ? 'light' : 'dark'
      await chooseLook(mode)
      setStage('personality')
    } else if (stage === 'personality') {
      const id = /calm|quiet|chill/.test(low) ? 'calm' : 'buddy'
      const hit = PERSONAS.find((item) => item.id === id)
      if (hit) await choosePersona(id, hit.cue)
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


        <OnboardingAboutSteps
          stage={stage} setStage={setStage} name={name} setName={setName} saving={saving}
          error={error} saveAboutSettings={saveAboutSettings} lang={lang} setLang={setLang}
          foundVia={foundVia} setFoundVia={setFoundVia} workMode={workMode} setWorkMode={setWorkMode}
          firstName={firstName} copy={copy} prefs={prefs} chooseLook={chooseLook}
        />

        <OnboardingSetupSteps
          stage={stage} setStage={setStage} copy={copy} persona={persona} choosePersona={choosePersona}
          welcomeBack={welcomeBack} setWelcomeBack={setWelcomeBack} micLevel={micLevel} micReady={micReady}
          prefs={prefs} talkKey={talkKey} capturing={capturing} captureTalkKey={captureTalkKey} error={error}
          setNotchMode={setNotchMode} notchFeature={notchFeature} setNotchFeature={setNotchFeature}
          voice={voice} finish={finish}
        />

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
                ? copy.voiceListen
                : voiceAnsPhase === 'transcribing'
                  ? copy.voiceWait
                  : copy.voiceBtn}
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
