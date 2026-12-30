import { useEffect, useState, type FormEvent } from 'react'
import { BrandMark } from '@/components/BrandMark'
import { IDLE_VOICE, kalki, type TalkKey, type Prefs } from '@/lib/bridge'
import { UiohookKey } from '../../../../main/uiohookKeys'
import { useStore } from '@/state/store'

type Step = 'key' | 'command' | 'question'
const PRESETS: TalkKey[] = [
  { kind: 'key', code: UiohookKey.AltRight, label: 'Right Alt' },
  { kind: 'mouse', code: 5, label: 'Mouse 5' },
]
const STEPS: Step[] = ['key', 'command', 'question']
const buttonClass = 'rounded-lg bg-fil px-4 py-2 text-sm font-medium text-on-fil disabled:opacity-50'
const linkClass = 'text-sm text-mut underline-offset-4 hover:text-text hover:underline'

export function QuickSetup({ prefs, openFullSetup }: { prefs: Prefs; openFullSetup: () => void }) {
  const [step, setStep] = useState<Step>('key')
  const [voice, setVoice] = useState(IDLE_VOICE)
  const [capturing, setCapturing] = useState(false)
  const [keyError, setKeyError] = useState('')
  const [question, setQuestion] = useState('')
  const [settingsError, setSettingsError] = useState(false)
  const [savingConsent, setSavingConsent] = useState(false)
  const [consentError, setConsentError] = useState('')
  const [restarting, setRestarting] = useState(false)
  const [restartError, setRestartError] = useState(false)
  const phase = useStore((state) => state.sidecar.phase)
  const ready = phase === 'ready'

  async function openSettings(page: 'privacy-microphone' | 'sound') {
    try {
      setSettingsError(!(await kalki().openWindowsSettings?.(page)))
    } catch {
      setSettingsError(true)
    }
  }

  async function shareCounts(enabled: boolean) {
    setSavingConsent(true)
    setConsentError('')
    try {
      const saved = await kalki().prefs.set({ usageTelemetry: enabled })
      if (saved.usageTelemetry !== enabled) setConsentError('Could not change sharing. Try again in Privacy settings.')
    } catch {
      setConsentError('Could not change sharing. Try again in Privacy settings.')
    } finally {
      setSavingConsent(false)
    }
  }

  async function restartEngine() {
    setRestarting(true)
    setRestartError(false)
    try {
      const result = await kalki().sidecarRestart?.()
      setRestartError(!result || result.phase === 'failed' || result.phase === 'stopped')
    } catch {
      setRestartError(true)
    } finally {
      setRestarting(false)
    }
  }

  useEffect(() => {
    if (step === 'command') return kalki().voice.onState(setVoice)
  }, [step])

  async function capture(preset?: TalkKey) {
    setCapturing(true)
    setKeyError('')
    try {
      const key = preset ?? await kalki().prefs.captureKey()
      if (key) await kalki().prefs.set({ talkKey: key })
      else setKeyError('No key captured. Try again or keep your current key.')
    } catch {
      setKeyError('Could not save the talk key. Try again.')
    } finally {
      setCapturing(false)
    }
  }

  function finish(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const text = event ? question.trim() : ''
    if (event && (!ready || !text)) return
    kalki().pet.onboarded()
    // The regular chat IPC handles signed-out local turns and resumes a cloud turn after sign-in.
    if (text) void useStore.getState().send(text)
  }

  return (
    <main className="flex h-full flex-col bg-void text-text">
      <header className="drag flex h-12 shrink-0 items-center gap-3 px-6 pr-[154px]">
        <BrandMark size={20} />
        <span className="text-sm text-mut">Setup · Step {STEPS.indexOf(step) + 1} of {STEPS.length}</span>
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-8">
        <section className="surface-soft w-full max-w-lg rounded-2xl p-7">
          {step === 'key' && <>
            <h1 className="text-2xl font-semibold">Pick your talk key</h1>
            <p className="mt-2 text-sm text-mut">
              {prefs.hotkeyAvailable === false
                ? 'A global talk key is unavailable on this PC. You can continue and use typed commands.'
                : prefs.talkKey ? `Hold ${prefs.talkKey.label} while you speak. Release it when you’re done.`
                  : 'Choose a keyboard key or a side mouse button to hold while you speak.'}
            </p>
            {prefs.hotkeyAvailable !== false && prefs.hotkeyCaptureAvailable === false && <>
              <p className="mt-3 text-sm text-mut">Automatic key capture is unavailable. Choose a supported talk button.</p>
              <div className="mt-2 flex gap-2">
                {PRESETS.map(key => <button key={key.label} type="button" className={buttonClass}
                  aria-pressed={prefs.talkKey?.kind === key.kind && prefs.talkKey.code === key.code}
                  disabled={capturing || savingConsent} onClick={() => void capture(key)}>{key.label}</button>)}
              </div>
            </>}
            <label className="mt-5 flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" checked={prefs.usageTelemetry === true}
                disabled={savingConsent || capturing} aria-describedby="setup-counts"
                onChange={(event) => void shareCounts(event.target.checked)} />
              Share anonymous usage counts (optional)
            </label>
            <p id="setup-counts" className="mt-1 pl-6 text-xs leading-relaxed text-mut">
              Send setup, activity, command outcome and crash counts. These reports exclude text, audio and file paths.
              Change this anytime in Privacy settings.
            </p>
            {consentError && <p className="mt-2 text-sm text-dng" role="alert">{consentError}</p>}
            {keyError && <p className="mt-3 text-sm text-dng" role="alert">{keyError}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button className={buttonClass} type="button" disabled={capturing || savingConsent} onClick={() => setStep('command')}>Continue</button>
              {prefs.hotkeyAvailable !== false && prefs.hotkeyCaptureAvailable !== false && <button className={linkClass} type="button" disabled={capturing || savingConsent} onClick={() => void capture()}>
                {capturing ? 'Press a key or side mouse button…' : 'Capture talk key'}
              </button>}
              {capturing && prefs.hotkeyCaptureAvailable !== false && <button type="button" className={linkClass}
                onClick={() => void kalki().prefs.cancelCapture()}>Cancel capture</button>}
              <button className={linkClass} type="button" disabled={capturing || savingConsent} onClick={openFullSetup}>Full setup</button>
            </div>
          </>}
          {step !== 'key' && !ready && (
            <div className="mb-4 text-sm text-mut" role="status">
              {restarting || phase === 'starting' ? 'Starting the local engine…' : <>
                <p>{restartError ? 'The local engine still could not start.' : 'The local engine is unavailable.'} You can skip this step.</p>
                {kalki().sidecarRestart && <button className={linkClass} type="button" onClick={() => void restartEngine()}>
                  Retry local engine
                </button>}
              </>}
            </div>
          )}
          {step === 'command' && <>
            <h1 className="text-2xl font-semibold">Say “volume thirty”</h1>
            <p className="mt-2 text-sm text-mut">
              {prefs.talkKey && prefs.hotkeyAvailable !== false ? `Hold ${prefs.talkKey.label} and say the command.`
                : 'You can skip the microphone check and try typed commands in the app.'}
            </p>
            <meter className="mt-4 w-full" min={0} max={1} value={Math.max(0, Math.min(1, voice.level))} aria-label="Microphone level" />
            <div className="mt-2 min-h-12 text-sm text-mut" aria-live="polite">
              {voice.error || voice.reply || (voice.phase === 'listening' ? 'Listening…' : voice.phase === 'transcribing' ? 'Transcribing…' : '')}
            </div>
            {!voice.level && <details className="text-sm text-mut">
              <summary className="cursor-pointer">Troubleshoot the microphone</summary>
              <p className="mt-2">In Windows Settings, open Privacy &amp; security → Microphone and allow desktop apps to access it. Check your input device under System → Sound.</p>
              {kalki().openWindowsSettings && <div className="mt-2 flex flex-wrap gap-4">
                <button type="button" className={linkClass} onClick={() => void openSettings('privacy-microphone')}>Microphone permissions</button>
                <button type="button" className={linkClass} onClick={() => void openSettings('sound')}>Sound settings</button>
              </div>}
              {settingsError && <p role="alert">Could not open Settings. Follow the steps above.</p>}
            </details>}
            <div className="mt-6 flex items-center gap-4">
              <button className={buttonClass} type="button" onClick={() => setStep('question')}>{voice.reply ? 'Continue' : 'Skip voice test'}</button>
              <button className={linkClass} type="button" onClick={() => { setVoice(IDLE_VOICE); setStep('key') }}>Back</button>
            </div>
          </>}
          {step === 'question' && <>
            <h1 className="text-2xl font-semibold">Ask anything</h1>
            <p className="mt-2 text-sm text-mut">Cloud AI may ask you to sign in. You can also start with offline PC commands.</p>
            <form className="mt-4" onSubmit={finish}>
              <label className="sr-only" htmlFor="setup-question">Your question</label>
              <input id="setup-question" className="w-full rounded-lg border border-line bg-raised px-3 py-2 text-sm" value={question}
                onChange={(event) => setQuestion(event.target.value)} placeholder="What can I do with KALKI?" maxLength={1000} />
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button className={buttonClass} disabled={!ready || !question.trim()} type="submit">Ask KALKI</button>
                <button className={linkClass} type="button" onClick={() => finish()}>Skip to app</button>
                <button className={linkClass} type="button" onClick={() => { setVoice(IDLE_VOICE); setStep('command') }}>Back</button>
              </div>
            </form>
          </>}
        </section>
      </div>
    </main>
  )
}
