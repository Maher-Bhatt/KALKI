import { useEffect, useRef, useState } from 'react'
import { AudioLines, CheckCircle2, Monitor, Music2, Pause, Play, Volume2 } from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import { usePlan } from '@/lib/plan'
import { uiText } from '@/lib/uiText'
import type { Highlight } from '@/lib/releaseGuide'
import { LAST_LIGHT_ID } from '../../../shared/theme'
import { Bolt } from '@/pet/Bolt'
import { speak, type Playback } from '@/audio/speech'
import { PixelLandscape } from './scenes/PixelLandscape'
import { getObCopy, LANGUAGES } from './onboarding/onboardingCopy'
import type { NowPlaying } from './music/musicShared'

function VoiceSample({ prefs, calm }: { prefs: Prefs; calm: boolean }) {
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  const playback = useRef<Playback | null>(null)
  const seq = useRef(0)
  useEffect(() => () => { seq.current++; playback.current?.stop() }, [])
  const toggle = async () => {
    const run = ++seq.current
    if (playing) {
      playback.current?.stop()
      setPlaying(false)
      return
    }
    setPlaying(true)
    setError(false)
    try {
      const sample = await speak(getObCopy(prefs.uiLanguage ?? 'en-IN').personaSample.buddy, () => {}, {
        volume: prefs.speechVolume, texture: prefs.voiceTexture, outputDeviceId: prefs.outputDeviceId,
      })
      if (seq.current !== run) { sample?.stop(); return }
      if (!sample) setError(true)
      playback.current = sample
      await sample?.done
    } catch { if (seq.current === run) setError(true) }
    finally { if (seq.current === run) setPlaying(false) }
  }
  return <>
    <Bolt pose={playing ? 'speak' : 'listen'} size={132} paused={calm}/>
    <button type="button" className="release-secondary" disabled={prefs.speechMuted} onClick={() => void toggle()}>
      <Volume2 size={16}/>{uiText(prefs.speechMuted ? 'Voice muted' : playing ? 'Stop voice' : 'Preview voice')}
    </button>
    {error && <span role="status">{uiText('Voice unavailable')}</span>}
  </>
}

function MediaSample({ calm }: { calm: boolean }) {
  const [track, setTrack] = useState<NowPlaying | null>(null)
  const [dance, setDance] = useState(true)
  useEffect(() => {
    let active = true
    let timer: number | undefined
    const read = async () => {
      const result = await kalki().get<NowPlaying>('/api/media/now_json').catch(() => null)
      if (!active) return
      setTrack(result?.ok && result.data?.title ? result.data : null)
      timer = window.setTimeout(read, 4000)
    }
    void read()
    return () => { active = false; window.clearTimeout(timer) }
  }, [])
  return <>
    <Bolt pose={dance ? 'dance' : 'idle'} size={128} paused={calm}/>
    {track && <span className="max-w-full truncate"><Music2 className="mr-2 inline" size={16}/>{track.title} · {track.artist}</span>}
    <button type="button" className="release-secondary" onClick={() => setDance(!dance)}>
      {dance ? <Pause size={16}/> : <Play size={16}/>}{uiText(dance ? 'Pause dance' : 'Dance')}
    </button>
  </>
}

// Each preview is mounted only while visible. It never starts Live, changes the
// selected theme, alters account settings or takes over media playback.
export function ReleasePreview({ kind, prefs, calm }: { kind: Highlight['icon']; prefs: Prefs; calm: boolean }) {
  const [selected, select] = useState(0)
  const [notch, setNotch] = useState(false)
  const [language, setLanguage] = useState(prefs.uiLanguage ?? 'en-IN')
  const { label, account } = usePlan()
  const openedNotch = useRef(false)
  useEffect(() => () => {
    if (openedNotch.current) kalki().notch.preview({ open: false })
  }, [])
  const picker = (choices: string[]) => <div className="rg-switch">
    {choices.map((name, i) => <button type="button" aria-pressed={selected === i} key={name} onClick={() => select(i)}>{uiText(name)}</button>)}
  </div>
  const copy = getObCopy(language)
  switch (kind) {
    case 'themes':
      return <>
        {selected === 1 && <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
          <PixelLandscape edition={LAST_LIGHT_ID} compact={calm}/>
        </svg>}
        <div className="rg-window" data-dark={selected === 1} aria-hidden="true">
          <div><i/><i/><i/></div>
          <div><AudioLines size={22}/> KALKI <span className="ml-auto">{prefs.talkKey?.label}</span></div>
          <div><Bolt pose="wave" size={78} paused={calm}/><span>{selected ? 'Last Light' : 'Glacier Glass'}</span></div>
        </div>
        {picker(['Glacier Glass', 'Last Light'])}
      </>
    case 'bolt':
      return <><Bolt pose={(['wave', 'air-guitar', 'check-watch'] as const)[selected]} size={150} paused={calm}/>
        {picker(['Wave', 'Guitar', 'Watch'])}</>
    case 'language':
      return <><p className="text-xl font-semibold" lang={language}>{copy.lines('', '', '').name}</p>
        <select aria-label={uiText('App language and voice')} className="min-h-11 rounded-xl border border-line bg-panel px-4"
          value={language} onChange={e => setLanguage(e.target.value)}>
          {LANGUAGES.map(({code, label}) => <option key={code} value={code}>{label}</option>)}
        </select></>
    case 'persona':
      return <><Bolt pose={(['happy', 'smirk', 'idle'] as const)[selected]} size={104} paused={calm}/>
        <p className="text-sm">{copy.personaSample[(['buddy', 'savage', 'calm'] as const)[selected]]}</p>
        {picker(['Buddy', 'Savage', 'Calm'])}</>
    case 'voice': return <VoiceSample prefs={prefs} calm={calm}/>
    case 'notch':
      return <>
        <div className="flex items-center gap-6 rounded-3xl bg-black px-6 py-3 text-white">
          <AudioLines size={22}/><Bolt pose="head-bob" size={72} paused={calm}/><Music2 size={22}/>
        </div>
        <button type="button" className="release-secondary" disabled={prefs.notchMode === 'off'} onClick={() => {
          openedNotch.current = !notch
          kalki().notch.preview({open: !notch, tab: 'grid'})
          setNotch(!notch)
        }}>{uiText(prefs.notchMode === 'off' ? 'Notch disabled' : notch ? 'Close preview' : 'Preview notch')}</button>
      </>
    case 'copilot':
      return <>
        <div className="flex items-center gap-5 rounded-2xl bg-panel px-6 py-3">
          <Monitor size={48} className="text-fil"/>
          <Bolt pose={selected ? 'point' : 'listen'} size={96} paused={calm}/>
          <kbd className="rounded-lg border border-line bg-inset px-3 py-2">{prefs.copilotKey?.label || uiText('Not set')}</kbd>
        </div>
        <button type="button" aria-pressed={Boolean(selected)} className="release-secondary" onClick={() => select(selected ? 0 : 1)}>
          {selected ? <Pause size={16}/> : <Play size={16}/>}
          {uiText(selected ? 'Close preview' : 'Try it')} · Live Copilot
        </button>
        <span className="text-sm">{uiText('Microphone and screen sharing stay off in this preview.')}</span>
      </>
    case 'music': return <MediaSample calm={calm}/>
    case 'privacy':
      return <>{[['Sync chats and memories', prefs.cloudSync], ['Usage telemetry', prefs.usageTelemetry]].map(([name, enabled]) =>
        <div key={String(name)} className="flex w-full max-w-sm justify-between gap-2 rounded-xl bg-panel p-4 text-sm">
          {uiText(String(name))}<b>{uiText(enabled ? 'On' : 'Off')}</b>
        </div>)}</>
    case 'account':
      return <><CheckCircle2 size={42} /><strong className="text-2xl">KALKI {label}</strong>
        {account.phase === 'signedIn' && account.user.billing?.provider === 'trial' && account.user.billing.until > Date.now() &&
          <span>{uiText('Trial ends')} {new Date(account.user.billing.until).toLocaleDateString(language)}</span>}</>
  }
}
