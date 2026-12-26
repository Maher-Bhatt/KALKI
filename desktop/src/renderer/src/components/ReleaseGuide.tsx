import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft, ArrowRight, ArrowUpRight, AudioLines, Bot, Check, CheckCircle2, Languages, MessageCircle,
  MonitorPlay, Music2, Palette, PanelTop, ShieldCheck, Sparkles, Ticket,
} from 'lucide-react'
import { kalki, type Prefs, type UpdateState } from '@/lib/bridge'
import { needsShortcut, releaseContent, sameKey, type Highlight } from '@/lib/releaseGuide'
import { uiText } from '@/lib/uiText'
import { ReleasePreview } from './ReleasePreview'
import './release-guide.css'

const icons = {
  themes: Palette, bolt: Bot, voice: AudioLines, language: Languages, persona: MessageCircle,
  notch: PanelTop, copilot: MonitorPlay, account: Ticket, privacy: ShieldCheck, music: Music2,
}
type Target = 'talkKey' | 'copilotKey'

export function ReleaseGuide({ update, prefs, visited, onTry, onFinish }: {
  update: UpdateState
  prefs: Prefs
  visited: readonly number[]
  onTry: (feature: Highlight, index: number) => void
  onFinish: (tour: boolean) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const capturing = useRef(false)
  const active = useRef(false)
  const [target, setTarget] = useState<Target | null>(null)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const busy = closing || target !== null
  const { cards, notes } = releaseContent(update.currentVersion, update.whatsNew)
  const [index, setIndex] = useState(visited.at(-1) ?? 0)
  const feature = cards[index]
  const missing = needsShortcut(prefs)
  const choose = (i: number) => {
    if (!busy && i >= 0 && i < cards.length) {
      setIndex(i)
      dialog.current?.querySelector<HTMLElement>('.release-content')?.scrollTo(0, 0)
    }
  }
  useEffect(() => {
    dialog.current?.querySelector('[aria-current="step"]')?.scrollIntoView({block: 'nearest', inline: 'nearest'})
  }, [index])
  const [reduce, setReduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const root = dialog.current!
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const motion = () => setReduce(media.matches)
    media.addEventListener('change', motion)
    active.current = true
    root.showModal()
    root.querySelector('h1')?.focus()
    return () => {
      active.current = false
      media.removeEventListener('change', motion)
      if (capturing.current) void kalki().prefs.cancelCapture()
      root.close()
    }
  }, [])

  const assign = async (field: Target) => {
    if (busy || capturing.current) return
    capturing.current = true
    setTarget(field)
    setError('')
    try {
      const k = kalki()
      const key = await k.prefs.captureKey()
      if (!active.current) return
      if (!key) { setError('No key or side mouse button pressed.'); return }
      const latest = await k.prefs.get()
      if (!active.current) return
      if (sameKey(key, latest[field === 'talkKey' ? 'copilotKey' : 'talkKey'])) {
        setError('Choose a different key for each shortcut.')
        return
      }
      const saved = await k.prefs.set({ [field]: key })
      if (!sameKey(saved[field], key)) throw new Error('Save failed')
      void k.account.sync().catch(() => undefined)
    } catch {
      setError('Could not save. Please try again.')
    } finally {
      capturing.current = false
      if (active.current) setTarget(null)
    }
  }

  const finish = async (tour = false) => {
    if (busy) return
    setClosing(true)
    try { await onFinish(tour) }
    catch {
      setClosing(false)
      setError('Could not save. Please try again.')
    }
  }

  return (
    <dialog ref={dialog} data-calm={reduce || prefs.lowEndMode}
      onKeyDown={event => {
        if (event.target instanceof HTMLSelectElement || event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          choose(index + (event.key === 'ArrowLeft' ? -1 : 1))
        }
      }} className="release-guide" aria-labelledby="release-title"
      onCancel={e => { e.preventDefault(); if (target) void kalki().prefs.cancelCapture(); else void finish() }}>
      <header className="drag flex shrink-0 items-center gap-2 pl-6 font-mono text-xs tracking-widest text-t2">
        <Sparkles size={15} className="text-fil" /> KALKI · {update.currentVersion}
      </header>
      <div className="release-content min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-8">
        <div className="mx-auto max-w-[1080px]">
          <div className="release-intro mb-5 flex items-center justify-between gap-3">
            <h1 tabIndex={-1} id="release-title" className="font-semibold tracking-tight text-text">
              {uiText('What’s new in KALKI')} <span className="text-fil">{update.currentVersion}</span>
            </h1>
            {feature && <span className="shrink-0 text-sm font-medium tabular-nums text-t2">{index + 1} / {cards.length}</span>}
          </div>
          {feature && <div className="release-stage">
            <nav aria-label={uiText('Explore the update')} className="release-list">
              {cards.map((card, i) => {
                const Icon = icons[card.icon]
                return <button type="button" className="release-card" key={card.icon} disabled={busy}
                  aria-current={i === index ? 'step' : undefined} onClick={() => choose(i)}>
                  <Icon size={17}/><span className="flex-1">{uiText(card.title)}</span>
                  {visited.includes(i) && <Check size={15}/>}
                </button>
              })}
            </nav>
            <div className="release-detail">
              <div className="rg-preview" key={feature.icon} data-kind={feature.icon}>
                <ReleasePreview prefs={prefs} kind={feature.icon} calm={Boolean(prefs.lowEndMode || reduce)}/>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-[175px] flex-1" aria-live="polite" aria-atomic="true">
                  <h2 className="m-0 text-xl font-semibold text-text">{uiText(feature.title)}</h2>
                  <p className="mt-1 text-sm text-mut">{uiText(feature.hint)}</p>
                </div>
                <button type="button" className="release-secondary" disabled={busy} onClick={() => onTry(feature, index)}>
                  {uiText('Try it')} <ArrowUpRight size={16}/>
                </button>
              </div>
            </div>
          </div>}
          <div className="release-shortcuts">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-text">
              {uiText('Shortcuts')}
              {!missing && prefs.hotkeyAvailable !== false && <CheckCircle2 size={17} className="text-fil"/>}
            </h2>
            {prefs.hotkeyAvailable === false
              ? <p className="text-sm text-t2">{uiText('Global shortcuts are unavailable. Use the Talk and Live buttons instead.')}</p>
              : <div className="grid gap-3 md:grid-cols-2">
                {(['talkKey', 'copilotKey'] as const).map(field => {
                  const key = prefs[field]
                  const listening = field === target
                  const name = uiText(field === 'talkKey' ? 'Talk button' : 'Live Copilot shortcut')
                  const label = uiText(listening ? 'Cancel' : key ? 'Change' : 'Assign key')
                  return <div key={field} className="flex flex-wrap items-center gap-2">
                    <span className="mr-auto text-sm font-medium">{name}</span>
                    {key && !listening && <kbd className="rounded-lg border border-line bg-inset px-2 py-1.5 text-xs">{key.label}</kbd>}
                    <button disabled={busy && !listening} type="button" aria-label={name + ' · ' + label}
                      className={key || listening ? 'release-secondary' : 'release-primary'}
                      onClick={() => listening ? void kalki().prefs.cancelCapture() : void assign(field)}>{label}</button>
                  </div>
                })}
              </div>}
            <div role="status" className="text-sm text-fil">
              {target ? uiText('Press a key or a side mouse button.') : error ? uiText(error)
                : sameKey(prefs.talkKey, prefs.copilotKey) && prefs.hotkeyAvailable !== false ? uiText('Choose a different key for each shortcut.') : null}
            </div>
          </div>
          {notes && <details className="my-4 text-sm text-t2" open={!cards.length}>
            <summary className="cursor-pointer py-2 font-medium">{uiText('Release notes')}</summary>
            <p className="whitespace-pre-line break-words">{notes}</p>
          </details>}
          {!feature && !notes && <p className="my-6 text-t2">{uiText('Check your shortcuts, then try the app tour.')}</p>}
        </div>
      </div>
      <footer className="shrink-0 border-t border-line bg-panel px-5 py-3 sm:px-8">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-2">
          <button type="button" className="release-secondary" disabled={busy} onClick={() => void finish(true)}>{uiText('Start app tour')}</button>
          <div className="flex flex-wrap items-center gap-2">
            {index < cards.length - 1 && <button type="button" disabled={busy} className="px-3 text-sm text-t2" onClick={() => void finish()}>{uiText('Skip')}</button>}
            {index > 0 && <button type="button" disabled={busy} className="release-secondary" onClick={() => choose(index - 1)}>
              <ChevronLeft size={15}/>{uiText('Back')}</button>}
            <button type="button" disabled={busy} className="release-primary"
              onClick={() => index < cards.length - 1 ? choose(index + 1) : void finish()}>
              {uiText(index < cards.length - 1 ? 'Next' : missing ? 'Skip shortcuts for now' : 'Done')} <ArrowRight size={16}/>
            </button>
          </div>
        </div>
      </footer>
    </dialog>
  )
}
