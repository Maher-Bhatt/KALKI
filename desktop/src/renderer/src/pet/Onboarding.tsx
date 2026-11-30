/**
 * First run, led by the pet in its speech bubble: it introduces itself out loud, learns
 * your name, how you want it to talk, and your talk button, then has you try it once.
 * No API keys are asked for: speech-to-text and KALKI's voice work without them.
 */
import { useEffect, useRef, useState } from 'react'
import { kalki, type Prefs, type TalkKey, type VoiceState } from '@/lib/bridge'
import { speak, type Playback } from '@/audio/speech'
import { play } from '@/audio/sfx'
import type { Pose } from './Mascot'

type Step = 'hello' | 'name' | 'persona' | 'key' | 'try' | 'done'

const PERSONAS: Array<[string, string, string]> = [
  ['buddy', 'Buddy', 'Warm and on your side'],
  ['savage', 'Savage', 'Blunt, witty, swears'],
  ['calm', 'Calm', 'Low-key and brief'],
]

function Button({ children, onClick, primary = false, disabled = false }: {
  children: React.ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean
}) {
  return (
    <button type="button" disabled={disabled} onClick={() => { play('tick'); onClick() }}
      className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-40 ${
        primary ? 'bg-[#efe3cf] text-[#141210] hover:bg-white' : 'bg-white/8 text-[#d4d4d4] hover:bg-white/14'}`}>
      {children}
    </button>
  )
}

export function Onboarding({ prefs, voice, setPose, setMouth }: {
  prefs: Prefs
  voice: VoiceState
  setPose: (p: Pose) => void
  setMouth: (m: number) => void
}) {
  const [step, setStep] = useState<Step>('hello')
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const [key, setKey] = useState<TalkKey | null>(prefs.talkKey)
  const [capturing, setCapturing] = useState(false)
  const [ready, setReady] = useState(false)
  const playback = useRef<Playback | null>(null)
  const sawTurn = useRef(false)

  // Signed in with Google or similar? Start with that first name; they can change it.
  useEffect(() => {
    kalki().account.get().then((a) => {
      if (a.phase === 'signedIn' && a.user.firstName) setName((n) => n || a.user.firstName)
    })
  }, [])

  // Wait for KALKI's service before talking.
  useEffect(() => {
    let stop = false
    const check = async () => {
      while (!stop) {
        const s = await kalki().sidecar()
        if (s.phase === 'ready') { setReady(true); return }
        await new Promise((r) => setTimeout(r, 500))
      }
    }
    void check()
    return () => { stop = true }
  }, [])

  const line = (text: string) => {
    if (!ready) return
    playback.current?.stop()
    setPose('speak')
    void speak(text, setMouth).then(async (p) => {
      playback.current = p
      if (p) await p.done
      setMouth(0)
      setPose('idle')
    })
  }

  const firstName = name.trim().split(/\s+/)[0] || 'friend'

  const lines: Record<Step, string> = {
    hello: "Hi! I'm Kalki. I live right here on your desktop, and I can help with pretty much anything.",
    name: 'First things first. What should I call you?',
    persona: `Nice to meet you, ${firstName}! How should I talk to you?`,
    key: 'Pick your talk button. Hold it, say what you need, let go. Works from any app, even mid-game.',
    try: `Let's try it. Hold ${key?.label ?? 'your talk button'} and ask me what time it is.`,
    done: `All set, ${firstName}! Drag me anywhere, even into the notch up top. Right-click me any time.`,
  }

  useEffect(() => {
    if (step === 'hello') setPose('wave')
    if (step === 'persona') setPose('happy')
    line(lines[step])
    return () => playback.current?.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, ready])

  // The "try it" step finishes when a real voice turn completes.
  useEffect(() => {
    if (step !== 'try') return
    if (voice.phase === 'speaking') sawTurn.current = true
    if (sawTurn.current && voice.phase === 'idle') setStep('done')
  }, [voice.phase, step])

  const focusField = (want: boolean) => kalki().overlay.focus(want)

  const saveName = async () => {
    const clean = name.trim().slice(0, 60)
    if (!clean) return
    setSaving(true)
    setProblem('')
    const r = await kalki().post('/api/settings/save', { OWNER_NAME: clean })
    setSaving(false)
    if (!r.ok) { setProblem("I couldn't save that. Is KALKI's service running?"); return }
    focusField(false)
    play('pop')
    setStep('persona')
  }

  const pickPersona = async (id: string) => {
    await kalki().post('/api/settings/save', { PERSONA: id, ROAST_MODE: id === 'savage' })
    setStep('key')
  }

  const capture = async () => {
    setCapturing(true)
    setProblem('')
    const k = await kalki().prefs.captureKey()
    setCapturing(false)
    if (k) { setKey(k); play('pop') } else setProblem('Nothing was pressed. Try again?')
  }

  const useKey = async () => {
    if (!key) return
    await kalki().prefs.set({ talkKey: key })
    setStep('try')
  }

  const finish = () => {
    playback.current?.stop()
    play('done')
    kalki().pet.onboarded()
  }

  const text = <p className="m-0 mb-2.5">{lines[step]}</p>

  switch (step) {
    case 'hello':
      return <div>{text}<div className="flex justify-end"><Button primary onClick={() => setStep('name')}>Hi Kalki!</Button></div></div>
    case 'name':
      return (
        <div>
          {text}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void saveName() }}>
            <label htmlFor="ob-name" className="sr-only">Your name</label>
            <input id="ob-name" value={name} maxLength={60} autoComplete="given-name" placeholder="Your name"
              onChange={(e) => setName(e.target.value)} onFocus={() => focusField(true)} onMouseDown={() => focusField(true)}
              className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/40 px-2.5 py-1.5 text-[13px] text-white outline-none focus:border-[#efe3cf]/60" />
            <Button primary disabled={!name.trim() || saving} onClick={() => void saveName()}>{saving ? '…' : 'That\'s me'}</Button>
          </form>
          {problem && <p role="alert" className="m-0 mt-2 text-[12px] text-[#f19a90]">{problem}</p>}
        </div>
      )
    case 'persona':
      return (
        <div>
          {text}
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Personality">
            {PERSONAS.map(([id, label, hint]) => (
              <button key={id} type="button" role="radio" aria-checked="false" onClick={() => { play('tick'); void pickPersona(id) }}
                className="flex items-baseline justify-between rounded-lg bg-white/6 px-3 py-2 text-left hover:bg-white/12">
                <span className="text-[13px] font-medium text-white">{label}</span>
                <span className="text-[11.5px] text-[#a3a3a3]">{hint}</span>
              </button>
            ))}
          </div>
        </div>
      )
    case 'key':
      if (prefs.hotkeyAvailable === false) {
        return <div><p className="m-0 mb-2.5">I can't watch for a talk button on this PC. You can still click me to talk.</p>
          <div className="flex justify-end"><Button primary onClick={() => setStep('done')}>Okay</Button></div></div>
      }
      return (
        <div>
          {text}
          <div className="mb-2.5 rounded-lg border border-dashed border-white/15 px-3 py-2 text-center text-[13px] text-white">
            {capturing ? 'Press a key or mouse side button…' : key ? key.label : 'No button yet'}
          </div>
          {problem && <p role="alert" className="m-0 mb-2 text-[12px] text-[#f19a90]">{problem}</p>}
          <div className="flex justify-end gap-2">
            <Button onClick={() => void capture()} disabled={capturing}>{key ? 'Choose another' : 'Choose'}</Button>
            <Button primary disabled={!key || capturing} onClick={() => void useKey()}>{key ? `Use ${key.label}` : 'Use it'}</Button>
          </div>
        </div>
      )
    case 'try':
      return (
        <div>
          {text}
          {voice.phase === 'error' && <p role="alert" className="m-0 mb-2 text-[12px] text-[#f19a90]">{voice.error}</p>}
          {voice.heard && <p className="m-0 mb-2 text-[12px] text-[#a3a3a3]">Heard: “{voice.heard}”</p>}
          <div className="flex justify-end"><Button onClick={() => setStep('done')}>Skip</Button></div>
        </div>
      )
    case 'done':
      return <div>{text}<div className="flex justify-end"><Button primary onClick={finish}>Got it</Button></div></div>
  }
}
