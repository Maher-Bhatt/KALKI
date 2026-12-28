/**
 * Full-window onboarding inside KALKI's main shell, coordinated live with the
 * floating Pet and top Notch windows.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRightLeft, Mic, Sparkles, Users, Volume2, VolumeX } from 'lucide-react'
import { kalki, IDLE_VOICE, type AccountState, type FoundersStats, type Prefs, type TalkKey, type VoiceState } from '@/lib/bridge'
import { LAST_LIGHT_ID, setupAppearance, type SetupLook } from '../../../shared/theme'
import { uiText } from '@/lib/uiText'
import { Bolt } from '@/pet/Bolt'
import { TrialWelcome } from '@/components/onboarding/TrialWelcome'
import { BrandMark } from '@/components/BrandMark'
import { speak, type Playback } from '@/audio/speech'
import { openMicStream } from '@/audio/microphone'
import { discardVoiceAnswer, startMicCapture, stopMicCaptureAndTranscribe, setVoiceLanguageHint } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'
import { OnboardingAboutSteps } from '@/components/onboarding/OnboardingAboutSteps'
import { OnboardingSetupSteps } from '@/components/onboarding/OnboardingSetupSteps'
import {
  ABOUT_STAGES, extractSpokenName, flushQueuedSettings, getObCopy, LANGUAGES,
  matchSpokenLanguage, MEET_STAGES, PERSONAS, saveSettings, SOURCES, type Stage, WORK_MODES,
} from '@/components/onboarding/onboardingData'

export function OnboardingPage({ prefs, onReady }: { prefs: Prefs; onReady?: () => void }) {
  const sidecar = useStore((s) => s.sidecar)
  const ready = sidecar.phase === 'ready'

  const [stage, setStage] = useState<Stage>('name')
  const [name, setName] = useState('')
  const [lang, setLang] = useState(prefs.uiLanguage || 'en-IN')
  const [celebrate, setCelebrate] = useState(false)
  const [reduce, setReduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const paused = prefs.lowEndMode || reduce
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduce(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const [foundVia, setFoundVia] = useState('')
  const [workMode, setWorkMode] = useState('')
  const [persona, setPersona] = useState<'buddy' | 'savage' | 'calm'>('buddy')
  const [welcomeBack, setWelcomeBack] = useState(prefs.welcomeBack === true)
  const [talkKey, setTalkKey] = useState<TalkKey | null>(prefs.talkKey)
  const [copilotKey, setCopilotKey] = useState<TalkKey | null>(prefs.copilotKey ?? null)
  const [capturingTarget, setCapturingTarget] = useState<'talk' | 'copilot' | null>(null)
  const capturing = capturingTarget === 'talk'
  const capturingCopilot = capturingTarget === 'copilot'
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [liveFounders, setLiveFounders] = useState<FoundersStats | null>(null)
  const [notchFeature, setNotchFeature] = useState<'glance' | 'controls' | 'chat' | 'pull'>('glance')
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [muted, setMuted] = useState(prefs.speechMuted === true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (ready) void flushQueuedSettings()
  }, [ready])
  const [voiceAnsPhase, setVoiceAnsPhase] = useState<'idle' | 'listening' | 'transcribing'>('idle')
  const [voiceAnsHeard, setVoiceAnsHeard] = useState('')
  const [voiceAnsLevel, setVoiceAnsLevel] = useState(0)

  // Live microphone preview meter on "talk" step
  const [micReady, setMicReady] = useState<'idle' | 'ok' | 'denied' | 'missing' | 'busy' | 'quiet'>('idle')
  const [micAttempt, setMicAttempt] = useState(0)
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const [micLevel, setMicLevel] = useState(0)

  const playback = useRef<Playback | null>(null)
  const accountLoaded = useRef('')
  const answerEpoch = useRef(0)
  const answering = useRef(false)
  const accountId = account.phase === 'signedIn' ? account.user.id : ''
  useEffect(() => {
    setVoiceAnsPhase('idle')
    setVoiceAnsLevel(0)
    return () => {
      answerEpoch.current++
      if (answering.current) discardVoiceAnswer()
      answering.current = false
    }
  }, [stage, accountId])
  useEffect(() => {
    if (voiceAnsPhase !== 'listening') return
    const timer = setTimeout(() => {
      answering.current = false
      discardVoiceAnswer()
      setVoiceAnsPhase('idle')
      setError('Recording stopped after one minute. Please try again.')
    }, 60_000)
    return () => clearTimeout(timer)
  }, [voiceAnsPhase])
  const sawVoiceTurn = useRef(false)

  useEffect(() => {
    onReady?.()
  }, [onReady])

  useEffect(() => {
    setTalkKey(prefs.talkKey)
  }, [prefs.talkKey])

  useEffect(() => {
    setCopilotKey(prefs.copilotKey ?? null)
  }, [prefs.copilotKey])

  useEffect(() => {
    let initial = true
    const applyAccount = (a: AccountState) => {
      setAccount(a)
      if (a.phase === 'signedIn' && accountLoaded.current !== a.user.id) {
        const switched = Boolean(accountLoaded.current)
        accountLoaded.current = a.user.id
        const profile = a.user.profile
        if (switched) {
          playback.current?.stop()
          setStage('name')
          setCelebrate(false)
          setLang(profile.language || 'en-IN')
          setVoiceAnsHeard('')
          setError('')
        }
        setName((prev) => (!switched && prev) || profile.name || a.user.firstName || '')
        setPersona(profile.persona || 'buddy')
        setFoundVia(profile.foundVia || '')
        setWorkMode(profile.workMode || '')
      }
    }
    const offAcct = kalki().account.onChange(a => { initial = false; applyAccount(a) })
    void kalki().account.get().then(a => { if (initial) applyAccount(a) })
    void kalki().founders?.stats?.().then((s) => { if (s) setLiveFounders(s) }).catch(() => undefined)
    const offVoice = kalki().voice.onState(setVoice)
    return () => { initial = false; offAcct(); offVoice() }
  }, [])

  // Request and monitor live microphone waveform during Talk step only (avoid holding mic open during Try step)
  useEffect(() => {
    if (stage !== 'talk') {
      setMicLevel(0)
      return
    }
    let stopped = false
    let stream: MediaStream | null = null
    setMicReady('idle')
    setMicLevel(0)
    let ctx: AudioContext | null = null
    let raf = 0

    const startMeter = async () => {
      try {
        stream = await openMicStream(prefs.inputDeviceId || '', undefined, () => !stopped)
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        ctx = new AudioContext()
        if (ctx.state === 'suspended') await ctx.resume()
        if (stopped) return
        void navigator.mediaDevices.enumerateDevices().then(list => {
          if (!stopped) setInputs(list.filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default'))
        }).catch(() => undefined)
        stream.getAudioTracks()[0]?.addEventListener('ended', () => {
          if (!stopped) setMicAttempt(v => v + 1)
        })
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        src.connect(analyser)
        const buf = new Uint8Array(analyser.fftSize)
        let heard = false
        let quiet = false
        const started = performance.now()
        const tick = () => {
          if (stopped) return
          analyser.getByteTimeDomainData(buf)
          let sum = 0
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128
            sum += v * v
          }
          const rms = Math.sqrt(sum / buf.length)
          if (!heard && rms > 0.004) {
            heard = true
            setMicReady('ok')
          } else if (!heard && !quiet && performance.now() - started > 3500) {
            quiet = true
            setMicReady('quiet')
          }
          setMicLevel(Math.min(1, rms * 5.5))
          raf = requestAnimationFrame(tick)
        }
        tick()
      } catch (err) {
        if (!stopped) {
          const domName = err instanceof DOMException ? err.name : ''
          stream?.getTracks().forEach(t => t.stop())
          void ctx?.close().catch(() => undefined)
          setMicReady(domName === 'NotAllowedError' || domName === 'SecurityError' ? 'denied'
            : domName === 'NotFoundError' || domName === 'OverconstrainedError' ? 'missing' : 'busy')
        }
      }
    }
    void startMeter()
    const retry = () => setMicAttempt(v => v + 1)
    window.addEventListener('focus', retry)
    navigator.mediaDevices?.addEventListener('devicechange', retry)
    return () => {
      stopped = true
      window.removeEventListener('focus', retry)
      navigator.mediaDevices?.removeEventListener('devicechange', retry)
      if (raf) cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close()
    }
  }, [stage, micAttempt, prefs.inputDeviceId])

  // Auto-advance Try stage after a real voice turn completes
  useEffect(() => {
    if (stage !== 'try' || celebrate) {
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
  }, [stage, voice.phase, voice.reply, celebrate, ready, account])

  const firstName = name.trim().split(/\s+/)[0] || 'there'
  const copy = useMemo(() => getObCopy(lang), [lang])

  const lineForStage = useMemo<Record<Stage, string>>(
    () => copy.lines(firstName, talkKey?.label ?? 'your talk button', copilotKey?.label ?? 'F8'),
    [copy, firstName, talkKey, copilotKey],
  )

  // Cue Pet pose and speak step prompt cleanly when stage or selected language changes
  useEffect(() => {
    if (celebrate) return
    const poseMap: Record<Stage, string> = {
      name: 'wave',
      lang: 'look-left',
      source: 'idle',
      focus: 'happy',
      look: 'look-right',
      personality: 'happy',
      talk: 'listen',
      copilot: 'speak',
      notch: 'look-right',
      try: 'speak',
    }
    kalki().pet.cue({ pose: poseMap[stage] })
    if (stage === 'notch') {
      kalki().notch.preview({ open: prefs.notchMode === 'always', tab: 'grid' })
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
  }, [stage, ready, muted, lang, celebrate])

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

  const choosePersona = async (id: 'buddy' | 'savage' | 'calm', cuePose: string) => {
    play('tick')
    setPersona(id)
    kalki().pet.cue({ pose: cuePose })
    await saveSettings({ PERSONA: id, ROAST_MODE: id === 'savage' })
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

  const captureTalkKey = async () => {
    setCapturingTarget('talk')
    setError('')
    const captured = await kalki().prefs.captureKey()
    setCapturingTarget(null)
    if (captured) {
      if (copilotKey && copilotKey.kind === captured.kind && copilotKey.code === captured.code) {
        setError(`"${captured.label}" is already your Live Copilot shortcut. Pick another button.`)
        return
      }
      play('pop')
      setTalkKey(captured)
      await kalki().prefs.set({ talkKey: captured })
    } else {
      setError('No key or side mouse button pressed.')
    }
  }

  const captureCopilotKey = async () => {
    setCapturingTarget('copilot')
    setError('')
    const captured = await kalki().prefs.captureKey()
    setCapturingTarget(null)
    if (captured) {
      if (talkKey && talkKey.kind === captured.kind && talkKey.code === captured.code) {
        setError(`"${captured.label}" is already your Talk button. Pick another shortcut.`)
        return
      }
      play('pop')
      setCopilotKey(captured)
      await kalki().prefs.set({ copilotKey: captured })
    } else {
      setError('No key or side mouse button pressed.')
    }
  }

  const setNotchMode = async (mode: 'always' | 'hover' | 'off') => {
    play('tick')
    await kalki().prefs.set({ notchMode: mode })
    if (mode !== 'always') {
      kalki().notch.preview({ open: false })
    } else {
      kalki().notch.preview({ open: true, tab: 'grid' })
    }
  }

  const chooseLook = async (mode: SetupLook) => {
    play('tick')
    await kalki().prefs.set(setupAppearance(mode))
  }

  const finish = async () => {
    if (!ready || account.phase !== 'signedIn' || !(await flushQueuedSettings())) {
      setError('Waiting for your settings to save. Try again shortly.')
      return
    }
    playback.current?.stop()
    kalki().notch.preview({ open: false })
    play('done')
    if (onTrial && !celebrate) setCelebrate(true)
    else kalki().pet.onboarded()
  }

  const toggleVoiceAnswer = async () => {
    if (voiceAnsPhase === 'transcribing') return
    const epoch = answerEpoch.current
    if (voiceAnsPhase === 'idle') {
      if (answering.current) return
      answering.current = true
      playback.current?.stop()
      setError('')
      setVoiceAnsHeard('')
      const started = await startMicCapture((lvl) => setVoiceAnsLevel(lvl))
      if (epoch !== answerEpoch.current) return
      answering.current = started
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
    if (epoch !== answerEpoch.current) return
    answering.current = false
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
      if (document.querySelector('dialog[open]')) return
      const mode = /last\s*light|लास्ट लाइट|ラストライト/.test(low) ? 'last-light'
        : /glacier|glass|ग्लेशियर|ग्लास|グレイシャー/.test(low) ? 'glacier-glass'
        : /system|windows|sistema|système|सिस्टम|システム/.test(low) ? 'system'
        : /light|bright|claro|clair|hell|licht|लाइट|ライト/.test(low) ? 'light'
        : /dark|oscuro|sombre|dunkel|donker|डार्क|ダーク/.test(low) ? 'dark' : null
      if (!mode) return
      await chooseLook(mode)
      setStage('personality')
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

  const acctUser = account.phase === 'signedIn' ? account.user : null
  const billing = acctUser?.billing ?? null
  const onTrial = Boolean(billing && billing.provider === 'trial' && billing.plan === 'ultra' && acctUser?.profile.plan === 'ultra' && billing.until > Date.now())
  const trialDaysText = onTrial && billing
    ? `${Math.max(1, Math.ceil((billing.until - Date.now()) / 86_400_000))}d`
    : '3d'
  const founderMember = acctUser?.founderMember ?? null
  const founders = liveFounders ?? acctUser?.foundersStats ?? null
  const showWelcomeOffer = stage === 'try'
  if (celebrate && onTrial && billing) {
    return <TrialWelcome until={billing.until} paused={paused} finish={() => kalki().pet.onboarded()} />
  }

  const phaseIndex = ABOUT_STAGES.includes(stage) ? 0 : MEET_STAGES.includes(stage) ? 1 : 2
  const stageMeta = ABOUT_STAGES.includes(stage)
    ? uiText('About you') + ' · ' + (ABOUT_STAGES.indexOf(stage) + 1) + ' / ' + ABOUT_STAGES.length
    : MEET_STAGES.includes(stage)
      ? uiText('Meet KALKI') + ' · ' + (MEET_STAGES.indexOf(stage) + 1) + ' / ' + MEET_STAGES.length
      : uiText('All set') + ' · ' + uiText('Try voice')

  const breadcrumbs = [
    name.trim() && stage !== 'name' ? name.trim() : '',
    stage !== 'name' && stage !== 'lang' ? (LANGUAGES.find((l) => l.code === lang)?.label ?? lang) : '',
    stage === 'focus' && foundVia ? (SOURCES.includes(foundVia) ? uiText(foundVia) : foundVia) : '',
  ].filter(Boolean)

  return (
    <div data-calm={paused} data-afterglow={prefs.customThemeId === LAST_LIGHT_ID || undefined} className="flex h-full flex-col bg-void text-text select-none">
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
      <main key={stage} className="ob-stage flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 pb-8">
        {stage === 'name' && (
          <div className="ob-halo mb-5" aria-hidden="true">
            <i/><i/><i/><i/>
            <Bolt pose="wave" paused={paused} size={146}/>
          </div>
        )}
        {stage !== 'name' && error && <p role="alert" className="mb-3 text-sm text-dng">{uiText(error)}</p>}
        {sidecar.phase === 'failed' && (
          <button type="button" className="mb-3 rounded-xl border border-fil px-4 text-sm text-fil" onClick={() => void kalki().sidecarRestart?.()}>
            Retry loading settings
          </button>
        )}
        {breadcrumbs.length > 0 && (
          <div className="mb-6 flex flex-wrap justify-center gap-2 text-[12px] text-mut">
            {breadcrumbs.map((crumb, i) => (
              <span key={crumb} className="inline-flex items-center gap-2">
                {i > 0 && <span className="text-faint">·</span>}
                <span>{crumb}</span>
              </span>
            ))}
          </div>
        )}


        {showWelcomeOffer && (
          <div className="mb-5 w-full max-w-[780px] rounded-2xl border border-fil/30 bg-fil/[0.06] px-4 py-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                {billing?.provider === 'trial' && <div className="flex items-center gap-1.5 text-[12px] font-medium text-fil">
                  <Sparkles size={13} className="shrink-0" aria-hidden="true" />
                  <span>{onTrial ? copy.welcomeTrialActive(trialDaysText) : copy.welcomeTrialEnded}</span>
                </div>}
                <div className="flex items-center gap-1.5 text-[12px] text-t2">
                  <Users size={13} className="shrink-0 text-fil" aria-hidden="true" />
                  <span>
                    {founderMember
                      ? copy.welcomeFoundersMine(founderMember.memberNumber)
                      : founders?.available
                        ? copy.welcomeFoundersLive(founders.remaining, founders.total)
                        : copy.welcomeFoundersFallback}
                  </span>
                </div>
              </div>
              {!founderMember && (
                <button
                  type="button"
                  onClick={() => {
                    play('tick')
                    void kalki().openExternal?.('https://www.getkalki.xyz/upgrade')
                  }}
                  className="kl-btn-press shrink-0 rounded-lg border border-fil/45 bg-fil/15 px-3 py-1.5 text-[12px] font-medium text-fil hover:bg-fil/25"
                >
                  {copy.welcomeClaimBtn} ↗
                </button>
              )}
            </div>
          </div>
        )}

        <OnboardingAboutSteps paused={paused} accountId={account.phase === 'signedIn' ? account.user.id : ''}
          stage={stage} setStage={setStage} name={name} setName={setName} saving={saving}
          error={error} saveAboutSettings={saveAboutSettings} lang={lang} setLang={setLang}
          foundVia={foundVia} setFoundVia={setFoundVia} workMode={workMode} setWorkMode={setWorkMode}
          firstName={firstName} copy={copy} prefs={prefs} chooseLook={chooseLook}
        />

        <OnboardingSetupSteps
          stage={stage} setStage={setStage} copy={copy} persona={persona} choosePersona={choosePersona}
          welcomeBack={welcomeBack} setWelcomeBack={setWelcomeBack} micLevel={micLevel} micReady={micReady} inputs={inputs} retryMic={() => setMicAttempt(v => v + 1)}
          prefs={prefs} talkKey={talkKey} copilotKey={copilotKey} capturing={capturing} capturingCopilot={capturingCopilot}
          captureTalkKey={captureTalkKey} captureCopilotKey={captureCopilotKey} error={error}
          setNotchMode={setNotchMode} notchFeature={notchFeature} setNotchFeature={setNotchFeature}
          voice={voice} finish={finish}
        />

        {/* Conversational voice answer bar for setup questions */}
        {stage !== 'talk' && stage !== 'copilot' && stage !== 'try' && ready && (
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
      {stage === 'name' && acctUser?.email && (
        <footer className="no-drag flex shrink-0 flex-wrap items-center justify-center gap-x-3 border-t border-line py-2 text-[13px]">
          <span className="max-w-[52vw] truncate text-t2" dir="auto">{acctUser.email}</span>
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 font-medium text-fil hover:bg-raised"
            onClick={() => { playback.current?.stop(); void kalki().account.signOut() }}>
            <ArrowRightLeft size={15}/>Switch account
          </button>
        </footer>
      )}
    </div>
  )
}
