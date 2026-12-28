import { uiText } from '@/lib/uiText'
/**
 * Onboarding Phase 2 (personality, talk button, notch) & Phase 3 (live voice try-out).
 */
import { ArrowUp, Check, Keyboard, LayoutGrid, MessageSquare, Mic, MicOff, Monitor, Mouse, Radio, Sparkles } from 'lucide-react'
import { play } from '@/audio/sfx'
import { kalki, type Prefs, type TalkKey, type VoiceState } from '@/lib/bridge'
import { DotMatrix, MEET_STAGES, type ObCopy, PERSONAS, saveSettings, type Stage } from './onboardingData'

export function OnboardingSetupSteps(p: {
  stage: Stage
  setStage: (s: Stage) => void
  copy: ObCopy
  persona: 'buddy' | 'savage' | 'calm'
  choosePersona: (id: 'buddy' | 'savage' | 'calm', cue: string) => Promise<void>
  welcomeBack: boolean
  setWelcomeBack: (v: boolean) => void
  micLevel: number
  micReady: 'idle' | 'ok' | 'denied' | 'missing' | 'busy' | 'quiet'
  inputs: MediaDeviceInfo[]
  retryMic: () => void
  prefs: Prefs
  talkKey: TalkKey | null
  copilotKey: TalkKey | null
  capturing: boolean
  capturingCopilot: boolean
  captureTalkKey: () => Promise<void>
  captureCopilotKey: () => Promise<void>
  error: string
  setNotchMode: (mode: 'always' | 'hover' | 'off') => Promise<void>
  notchFeature: 'glance' | 'controls' | 'chat' | 'pull'
  setNotchFeature: (f: 'glance' | 'controls' | 'chat' | 'pull') => void
  voice: VoiceState
  finish: () => void
}) {
  const {
    stage, setStage, copy, persona, choosePersona, welcomeBack, setWelcomeBack,
    micLevel, micReady, inputs, retryMic, prefs, talkKey, copilotKey, capturing, capturingCopilot, captureTalkKey, captureCopilotKey, error,
    setNotchMode, notchFeature, setNotchFeature, voice, finish,
  } = p

  return (
    <>
      {MEET_STAGES.includes(stage) && (
        <div className="w-full max-w-[780px]">
          <div className="mb-6 flex flex-wrap items-center gap-2">
            {[
              { key: 'personality' as Stage, n: 1, label: copy.stepLabels.personality },
              { key: 'talk' as Stage, n: 2, label: copy.stepLabels.talk },
              { key: 'copilot' as Stage, n: 3, label: copy.stepLabels.copilot },
              { key: 'notch' as Stage, n: 4, label: copy.stepLabels.notch },
            ].map((t) => {
              const active = stage === t.key
              const done = MEET_STAGES.indexOf(stage) > MEET_STAGES.indexOf(t.key)
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStage(t.key)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] transition ${
                    active ? 'border-fil/50 bg-fil/12 text-text' : done ? 'border-line bg-raised/60 text-t2' : 'border-subtle text-mut hover:text-t2'
                  }`}
                >
                  <span className={`grid size-4 place-items-center rounded-full text-[10px] font-semibold ${
                    done || active ? 'bg-fil text-on-fil' : 'bg-line text-mut'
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
              <h1 className="mb-6 text-[26px] font-semibold tracking-tight text-text">{copy.personalityTitle}</h1>
              <div className="grid grid-cols-3 gap-3.5">
                {PERSONAS.map((item) => {
                  const Icon = item.icon
                  const selected = persona === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void choosePersona(item.id, item.cue)}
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
                      <span className="text-[15px] font-semibold text-text">{item.label}</span>
                      <span className="mt-1.5 text-[12.5px] leading-relaxed text-mut">{uiText(item.desc)}</span>
                    </button>
                  )
                })}
              </div>
              <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-raised/40 px-4 py-3 text-left">
                <input
                  type="checkbox"
                  checked={welcomeBack}
                  onChange={(e) => {
                    const on = e.target.checked
                    setWelcomeBack(on)
                    void saveSettings({ WELCOME_BACK_GREETING: on })
                  }}
                  className="size-4 accent-[var(--color-fil)]"
                />
                <span className="text-[13px] text-text">
                  Say something when I reopen KALKI
                  <span className="block text-[12px] text-mut">Off by default. In Savage mode it&apos;s a roast.</span>
                </span>
              </label>
              <div className="mt-8 flex items-center justify-between">
                <div className="flex items-center gap-4 text-[12.5px] text-mut">
                  <button type="button" onClick={() => setStage('look')} className="hover:text-text">{copy.back}</button>
                  <span>You can change these later in Settings.</span>
                </div>
                <button type="button" onClick={() => { play('pop'); setStage('talk') }}
                  className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90">
                  {copy.cont}
                </button>
              </div>
            </>
          )}

          {stage === 'talk' && (
            <>
              <h1 className="mb-1.5 text-[26px] font-semibold tracking-tight text-text">{copy.talkTitle}</h1>
              <p className="mb-5 text-[13.5px] text-mut">{copy.talkSub}</p>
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
                    ) : micReady !== 'idle' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-dng/15 px-3 py-1 text-[12px] text-dng">
                        <MicOff size={13} /> {micReady === 'missing' ? 'No microphone detected' : micReady === 'busy' ? 'Microphone unavailable' : micReady === 'quiet' ? 'No sound yet' : 'Microphone access blocked'}
                      </span>
                    ) : (
                      <span className="text-[12px] text-mut">Say a few words to test your mic…</span>
                    )}
                  </div>
                  {inputs.length > 0 && <select aria-label="Microphone input" className="mt-2 w-full rounded-lg bg-black/25 p-2 text-xs text-text"
                    value={inputs.some(d => d.deviceId === prefs.inputDeviceId) ? prefs.inputDeviceId : ''}
                    onChange={e => void kalki().prefs.set({ inputDeviceId: e.target.value })}>
                    <option value="">System default microphone</option>
                    {inputs.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Microphone ' + (i + 1)}</option>)}
                  </select>}
                  {micReady !== 'ok' && micReady !== 'idle' && <div role="status" className="mt-2 text-xs text-text">
                    <p>{micReady === 'denied' ? (kalki().platform === 'win32'
                      ? 'Enable Microphone access, Let apps access your microphone and Let desktop apps access your microphone. Return here to retest.'
                      : 'Allow KALKI to use the microphone in system privacy settings, then return here.')
                      : micReady === 'busy' ? 'Close other recording apps and retry.' : 'Connect or unmute a microphone, then speak into it.'}</p>
                    {(kalki().platform === 'win32' || (kalki().platform === 'darwin' && micReady === 'denied')) &&
                      <button type="button" className="mr-4 py-2 underline" onClick={() => void kalki().openWindowsSettings?.(micReady === 'denied' ? 'privacy-microphone' : 'sound')}>Open microphone settings</button>}
                    <button type="button" className="py-2 underline" onClick={retryMic}>Test again</button>
                  </div>}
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
                    <button type="button" disabled={capturing} onClick={() => void captureTalkKey()}
                      className="surface-pill rounded-lg px-3.5 py-2 text-[12.5px] font-medium text-text disabled:opacity-50">
                      {capturing ? 'Listening…' : talkKey ? 'Change button' : 'Capture button'}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between">
                <button type="button" onClick={() => setStage('personality')} className="text-[12.5px] text-mut hover:text-text">{copy.back}</button>
                <button type="button" onClick={() => { play('pop'); setStage('copilot') }}
                  className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90">
                  {copy.cont}
                </button>
              </div>
            </>
          )}

          {stage === 'copilot' && (
            <>
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-fil/35 bg-fil/12 px-3 py-1 text-[11px] font-medium text-fil">
                <Monitor size={12} aria-hidden="true" />
                <span>{copy.copilotBadge}</span>
              </div>
              <h1 className="mb-1.5 text-[26px] font-semibold tracking-tight text-text">{copy.copilotTitle}</h1>
              <p className="mb-5 text-[13.5px] text-mut">{copy.copilotSub}</p>
              <div className="space-y-3.5">
                <div className="surface-soft flex items-center justify-between gap-4 rounded-2xl px-5 py-4">
                  <div className="flex items-center gap-3.5">
                    <span className="surface-soft grid size-11 shrink-0 place-items-center rounded-xl text-fil">
                      <Radio size={20} />
                    </span>
                    <div>
                      <div className="text-[14px] font-medium text-text">
                        {prefs.hotkeyAvailable === false
                          ? 'Global shortcuts unavailable on this PC'
                          : `${copy.copilotShortcutLabel}: ${copilotKey ? copilotKey.label : 'Not set'}`}
                      </div>
                      <div className="text-[12px] text-mut">
                        {capturingCopilot
                          ? 'Press any key or Mouse 4 / Mouse 5 now…'
                          : error || copy.copilotHint}
                      </div>
                    </div>
                  </div>
                  {prefs.hotkeyAvailable !== false && (
                    <button
                      type="button"
                      disabled={capturingCopilot || capturing}
                      onClick={() => void captureCopilotKey()}
                      className="surface-pill shrink-0 rounded-lg px-3.5 py-2 text-[12.5px] font-medium text-text disabled:opacity-50"
                    >
                      {capturingCopilot ? 'Listening…' : copilotKey ? copy.copilotChangeBtn : copy.copilotCaptureBtn}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between">
                <button type="button" onClick={() => setStage('talk')} className="text-[12.5px] text-mut hover:text-text">{copy.back}</button>
                <button type="button" onClick={() => { play('pop'); setStage('notch') }}
                  className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90">
                  {copy.cont}
                </button>
              </div>
            </>
          )}

          {stage === 'notch' && (
            <>
              <h1 className="mb-5 text-[26px] font-semibold tracking-tight text-text">{copy.notchTitle}</h1>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: 'always' as const, label: 'Always there', hint: 'Small live pill at top centre' },
                  { id: 'hover' as const, label: 'Pops up on hover', hint: 'Hidden until cursor hits top edge' },
                  { id: 'off' as const, label: 'No thanks', hint: 'Turn it on anytime in Settings' },
                ].map((m) => {
                  const selected = prefs.notchMode === m.id
                  return (
                    <button key={m.id} type="button" onClick={() => void setNotchMode(m.id)}
                      className={`relative flex flex-col items-center justify-center rounded-2xl border px-4 py-5 text-center transition ${
                        selected ? 'border-fil/70 bg-fil/[0.08]' : 'border-line bg-raised/50 hover:border-lst hover:bg-overlay'
                      }`}>
                      <span className={`absolute top-3 right-3 grid size-4 place-items-center rounded-full border ${
                        selected ? 'border-fil bg-fil text-on-fil' : 'border-lst'
                      }`}>
                        {selected && <Check size={10} />}
                      </span>
                      <span className="text-[14px] font-medium text-text">{uiText(m.label)}</span>
                      <span className="mt-1 text-[11.5px] text-mut">{uiText(m.hint)}</span>
                    </button>
                  )
                })}
              </div>

              <div className="surface-soft mt-4 rounded-2xl p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-text">
                    <span className="size-2 rounded-full bg-fil" /> What the notch does
                  </span>
                  <button type="button" onClick={() => { play('tick'); kalki().notch.preview({ open: true, tab: 'grid' }) }}
                    className="inline-flex items-center gap-1 rounded-full border border-fil/35 bg-fil/10 px-3 py-1 text-[11.5px] font-medium text-fil hover:bg-fil/20">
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
                      <button key={item.id} type="button" onClick={() => { play('tick'); setNotchFeature(item.id); item.action() }}
                        className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-center text-[11.5px] transition ${
                          active ? 'border-fil/65 bg-fil/10 text-text' : 'border-subtle bg-raised/40 text-t2 hover:border-lst hover:text-text'
                        }`}>
                        <Icon size={16} className="text-fil" />
                        <span className="leading-snug">{uiText(item.title)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-7 flex items-center justify-between">
                <button type="button" onClick={() => setStage('copilot')} className="text-[12.5px] text-mut hover:text-text">{copy.back}</button>
                <button type="button" onClick={() => { play('pop'); kalki().notch.preview({ open: false }); setStage('try') }}
                  className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90">
                  {copy.cont}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {stage === 'try' && (
        <div className="w-full max-w-[560px] text-center">
          <div className="mx-auto mb-3 flex items-center justify-center gap-1.5" aria-hidden="true">
            {[0.3, 0.7, 1, 0.5].map((scale, i) => (
              <span key={i} className="w-1 rounded-full bg-fil transition-all duration-100"
                style={{ height: 6 + Math.round((voice.phase === 'listening' ? voice.level : micLevel) * 20 * scale) }} />
            ))}
          </div>
          <h1 className="mb-6 text-[28px] font-semibold leading-snug tracking-tight text-text">{copy.trySample}</h1>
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
            onPointerCancel={() => { if (voice.phase === 'listening') kalki().voice.toggle() }}
            onBlur={() => { if (voice.phase === 'listening') kalki().voice.toggle() }}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13px] font-medium transition ${
              voice.phase === 'listening' ? 'border-fil bg-fil text-on-fil' : 'surface-pill border-line text-text'
            }`}
          >
            <Mic size={14} />
            {voice.phase === 'listening' ? 'Listening… release when done'
              : voice.phase === 'thinking' || voice.phase === 'transcribing' ? 'Thinking…'
                : voice.phase === 'speaking' ? 'Answering…'
                  : <>Hold here or <kbd className="surface-soft rounded px-1.5 py-0.5 font-mono text-[11px]">{talkKey?.label ?? 'click'}</kbd> and say it</>}
          </button>

          {voice.heard && <p className="mt-4 text-[13px] text-t2">Heard: “{voice.heard}”</p>}
          {voice.reply && <p className="mt-2 text-[13px] text-fil">{voice.reply}</p>}
          {voice.phase === 'error' && voice.error && <p className="mt-3 text-[12.5px] text-dng">{voice.error}</p>}

          <div className="mx-auto mt-6 max-w-[460px] rounded-xl border border-line bg-inset/80 px-4 py-3 text-left text-[12px] leading-5 text-mut">
            <strong className="text-text">KALKI Cloud</strong> · <span>Chat and voice share your plan’s daily limits. You choose when to share your screen.</span>
          </div>

          <div className="mt-10 flex items-center justify-between">
            <button type="button" onClick={() => setStage('notch')} className="text-[12.5px] text-mut hover:text-text">{copy.back}</button>
            <button type="button" onClick={finish} className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90">
              {copy.finish}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
