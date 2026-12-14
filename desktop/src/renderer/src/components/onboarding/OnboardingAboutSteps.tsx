/**
 * Onboarding Phase 1 steps: name, language, discovery source, work focus, and appearance look.
 */
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { play } from '@/audio/sfx'
import { setVoiceLanguageHint } from '@/audio/voiceEngine'
import type { Prefs } from '@/lib/bridge'
import { LANGUAGES, LOOKS, type ObCopy, SOURCES, type Stage, WORK_MODES } from './onboardingData'

export function OnboardingAboutSteps(p: {
  stage: Stage
  setStage: (s: Stage) => void
  name: string
  setName: (v: string) => void
  saving: boolean
  error: string
  saveAboutSettings: (overrides?: { name?: string; lang?: string; source?: string; workMode?: string }) => Promise<boolean>
  lang: string
  setLang: (l: string) => void
  foundVia: string
  setFoundVia: (v: string) => void
  workMode: string
  setWorkMode: (v: string) => void
  firstName: string
  copy: ObCopy
  prefs: Prefs
  chooseLook: (id: 'dark' | 'light' | 'system') => Promise<void>
}) {
  const {
    stage, setStage, name, setName, saving, error, saveAboutSettings, lang, setLang,
    foundVia, setFoundVia, workMode, setWorkMode, firstName, copy, prefs, chooseLook,
  } = p

  return (
    <>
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
                    setVoiceLanguageHint(l.code)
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

      {stage === 'source' && (
        <div className="w-full max-w-[600px] text-center">
          <h1 className="mb-6 text-[28px] font-semibold tracking-tight text-text">{copy.sourceTitle}</h1>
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
            <button type="button" onClick={() => setStage('lang')} className="hover:text-text">{copy.back}</button>
            <button type="button" onClick={() => setStage('focus')} className="hover:text-text">{copy.skip}</button>
          </div>
        </div>
      )}

      {stage === 'focus' && (
        <div className="w-full max-w-[620px]">
          <h1 className="mb-2 text-[28px] font-semibold tracking-tight text-text">
            {copy.focusGreet(firstName)}
          </h1>
          <p className="mb-5 text-[14.5px] text-mut">{copy.focusSub}</p>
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
              {copy.back}
            </button>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setStage('look')} className="px-3 py-1.5 text-[13px] text-mut hover:text-text">
                {copy.skip}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  play('pop')
                  void saveAboutSettings().then((ok) => { if (ok) setStage('look') })
                }}
                className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90 disabled:opacity-40"
              >
                {copy.cont}
              </button>
            </div>
          </div>
        </div>
      )}

      {stage === 'look' && (
        <div className="w-full max-w-[620px] text-center">
          <h1 className="mb-2 text-[28px] font-semibold tracking-tight text-text">How should KALKI look?</h1>
          <p className="mb-6 text-[14.5px] text-mut">You can change this, the accent colour and more any time in Settings → Theme &amp; Motion.</p>
          <div className="grid grid-cols-3 gap-3">
            {LOOKS.map((l) => {
              const selected = (prefs.theme ?? 'dark') === l.id
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void chooseLook(l.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    selected ? 'border-fil/75 bg-fil/10' : 'border-line bg-raised/60 hover:border-lst hover:bg-overlay'
                  }`}
                >
                  <span className="mb-2.5 block h-16 rounded-lg ring-1 ring-black/10" style={{ background: l.preview }} aria-hidden="true" />
                  <span className="block text-[13.5px] font-medium text-text">{l.label}</span>
                  <span className="block text-[12px] text-mut">{l.hint}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-8 flex items-center justify-between">
            <button type="button" onClick={() => setStage('focus')} className="text-[13px] text-mut hover:text-text">
              {copy.back}
            </button>
            <button
              type="button"
              onClick={() => { play('pop'); setStage('personality') }}
              className="rounded-lg bg-fil px-4 py-2 text-[13px] font-medium text-on-fil hover:opacity-90"
            >
              {copy.cont}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
