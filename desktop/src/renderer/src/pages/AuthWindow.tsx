/**
 * The account window opens on demand. Each button opens the
 * user's browser straight at that provider; when they finish, the browser hands the app a
 * one-time code and this window closes into the app.
 */
import { applyTheme } from '@/lib/theme'
import { useEffect, useState, type ReactNode } from 'react'
import { Mail, Minus, Sparkles, Users, X } from 'lucide-react'
import { kalki, type AccountState, type FoundersStats, type Provider } from '@/lib/bridge'
import { BrandMark } from '@/components/BrandMark'
import { Bolt } from '@/pet/Bolt'
import { play } from '@/audio/sfx'
import '@/pet/pet.css'
import '@/components/onboarding/onboarding.css'

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.3 12 2.3 6.7 2.3 2.4 6.6 2.4 12s4.3 9.7 9.6 9.7c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
      <path fill="#FBBC05" d="M2.4 12c0 1.6.4 3.1 1.1 4.4l3.4-2.6c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8L3.5 7.6C2.8 8.9 2.4 10.4 2.4 12z" />
      <path fill="#34A853" d="M12 21.7c2.6 0 4.8-.9 6.4-2.4l-3.1-2.4c-.8.6-1.9 1-3.3 1-2.5 0-4.6-1.7-5.3-4l-3.4 2.6c1.6 3.1 4.8 5.2 8.7 5.2z" />
      <path fill="#4285F4" d="M21.2 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.2 2.9l3.1 2.4c1.8-1.7 2.8-4.2 2.8-7.6z" />
    </svg>
  )
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.8 9.7.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.4-3.4-1.4-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 2.9.9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.1 10.1 0 0 0 22 12.2C22 6.6 17.5 2 12 2z" />
    </svg>
  )
}

const OPTIONS: Array<[Provider, string, () => ReactNode]> = [
  ['oauth_google', 'Google', GoogleMark],
  ['oauth_github', 'GitHub', GitHubMark],
]

export function AuthWindow() {
  const [state, setState] = useState<AccountState>({ phase: 'checking' })
  const [calm, setCalm] = useState(true)
  const [founders, setFounders] = useState<FoundersStats | null>(null)

  useEffect(() => {
    // The sign-in window is shown signed out, so it always uses the default (Free) surfaces.
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let low = true
    const syncMotion = () => setCalm(low || motion.matches)
    const onPrefs = (p: { theme?: string; accent?: string; lowEndMode?: boolean }) => {
      applyTheme(p)
      low = !!p.lowEndMode
      syncMotion()
    }
    motion.addEventListener('change', syncMotion)
    void kalki().prefs.get().then(onPrefs)
    const offPrefs = kalki().prefs.onChange(onPrefs)
    let initial = true
    const offAcct = kalki().account.onChange(next => { initial = false; setState(next) })
    void kalki().account.get().then(next => { if (initial) setState(next) })
    const back = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void kalki().account.cancel()
    }
    window.addEventListener('keydown', back)
    void kalki().founders?.stats?.().then((s) => { if (s) setFounders(s) }).catch(() => undefined)
    return () => {
      initial = false
      window.removeEventListener('keydown', back)
      motion.removeEventListener('change', syncMotion)
      offPrefs()
      offAcct()
    }
  }, [])

  const signIn = (provider?: Provider) => {
    play('tick')
    void kalki().account.signIn(provider)
  }

  const waiting = state.phase === 'waiting'
  const label = waiting && state.provider ? OPTIONS.find(([p]) => p === state.provider)?.[1] : undefined

  return (
    <div data-calm={calm} className="auth-shell flex h-full flex-col select-none text-text">
      <div className="drag flex h-10 shrink-0 items-center justify-between gap-1 px-3">
        <div className="flex items-center gap-2">
          <BrandMark size={18} />
          <span className="font-mono text-[11px] font-semibold tracking-[0.2em] text-t2">KALKI</span>
        </div>
        <div className="no-drag flex items-center gap-1">
          <button type="button" aria-label="Minimise" onClick={() => kalki().authWindow.minimize()}
            className="grid size-8 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-text"><Minus size={15} /></button>
          <button type="button" aria-label="Close sign-in" onClick={() => kalki().authWindow.close()}
            className="grid size-8 place-items-center rounded-lg text-mut hover:bg-[#e06a5f]/85 hover:text-white"><X size={15} /></button>
        </div>
      </div>

      <div className="ob-arrive flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pb-4">
        <div className="flex flex-col items-center text-center">
          <div className="auth-orbit" aria-hidden="true">
            <i/><i/><i/><i/>
            <Bolt pose={waiting ? 'think' : state.phase === 'checking' ? 'idle' : 'wave'} size={130} paused={calm} />
          </div>
          <h1 className="m-0 mt-1 font-display text-[26px] font-semibold text-text">
            {waiting ? 'Finish in your browser' : 'Sign in to KALKI'}
          </h1>
          <p className="m-0 mt-1 text-[12.5px] leading-5 text-mut">
            {waiting
              ? `We opened ${label ?? 'the KALKI sign-in page'} in your browser. Come back here when you're done.`
              : 'Meet Bolt, your desktop companion.'}
          </p>
          {!waiting && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-fil/35 bg-fil/12 px-2.5 py-0.5 text-[11px] font-medium text-fil">
                <Sparkles size={11} aria-hidden="true" /> 3-day Ultra trial for eligible accounts
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-raised/80 px-2.5 py-0.5 text-[11px] text-t2">
                <Users size={11} className="text-fil" aria-hidden="true" />
                {founders?.available
                  ? founders.remaining > 0
                    ? `Founders 1-on-1 · ${founders.remaining}/${founders.total} left`
                    : 'Founders Circle · Full'
                  : 'First 100 paid · Founder meet'}
              </span>
            </div>
          )}
        </div>

        {state.phase === 'signedOut' && state.error && (
          <p role="alert" className="m-0 mt-4 rounded-xl bg-dng/12 px-3.5 py-2.5 text-center text-[12.5px] text-dng">{state.error}</p>
        )}

        {waiting ? (
          <div className="mt-6 flex flex-col gap-2.5">
            <button type="button" onClick={() => signIn(state.provider)} className="auth-option justify-center">Open it again</button>
            <button type="button" onClick={() => void kalki().account.cancel()} className="rounded-xl py-2.5 text-[13px] text-mut hover:text-text">Back to sign-in options</button>
          </div>
        ) : state.phase === 'checking' ? (
          <p className="mt-8 text-center text-[13px] text-mut">Checking your account…</p>
        ) : (
          <div className="mt-6 flex flex-col gap-2.5">
            {OPTIONS.map(([provider, name, Mark]) => (
              <button key={provider} type="button" onClick={() => signIn(provider)} className="auth-option">
                <span className="grid w-6 place-items-center"><Mark /></span>
                <span className="flex-1 text-center">Continue with {name}</span>
                <span className="w-6" />
              </button>
            ))}
            <div className="my-1 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-faint">
              <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
            </div>
            <button type="button" onClick={() => signIn()} className="auth-option">
              <span className="grid w-6 place-items-center text-t2"><Mail size={16} /></span>
              <span className="flex-1 text-center">Continue with email</span>
              <span className="w-6" />
            </button>
          </div>
        )}

        <p className="m-0 mt-auto pt-4 text-center text-[11.5px] leading-5 text-mut">
          Sign-in happens in your browser. KALKI never sees your password.
        </p>
      </div>
    </div>
  )
}
