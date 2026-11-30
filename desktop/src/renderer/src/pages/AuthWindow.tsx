/**
 * The only thing a signed-out KALKI shows: a small sign-in window. Each button opens the
 * user's browser straight at that provider; when they finish, the browser hands the app a
 * one-time code and this window closes into the app.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Mail, Minus, X } from 'lucide-react'
import { kalki, type AccountState, type Provider } from '@/lib/bridge'
import { Mascot } from '@/pet/Mascot'
import { play } from '@/audio/sfx'
import '@/pet/pet.css'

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
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="#f5f5f5" aria-hidden="true">
      <path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.8 9.7.5.1.7-.2.7-.5v-1.8c-2.8.6-3.4-1.4-3.4-1.4-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 2.9.9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.1 10.1 0 0 0 22 12.2C22 6.6 17.5 2 12 2z" />
    </svg>
  )
}

function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="#5865F2" aria-hidden="true">
      <path d="M19.3 5.3A17 17 0 0 0 15 4l-.5 1a15.6 15.6 0 0 0-5 0L9 4a17 17 0 0 0-4.3 1.3C2 9.4 1.3 13.4 1.6 17.4A17.2 17.2 0 0 0 6.8 20l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 10.8 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.8a17.1 17.1 0 0 0 5.2-2.6c.4-4.6-.7-8.6-3.1-12.1zM8.7 14.9c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm6.6 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z" />
    </svg>
  )
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[16px]" aria-hidden="true">
      <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
      <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
      <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
      <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
    </svg>
  )
}

const OPTIONS: Array<[Provider, string, () => ReactNode]> = [
  ['oauth_google', 'Google', GoogleMark],
  ['oauth_github', 'GitHub', GitHubMark],
  ['oauth_discord', 'Discord', DiscordMark],
  ['oauth_microsoft', 'Microsoft', MicrosoftMark],
]

export function AuthWindow() {
  const [state, setState] = useState<AccountState>({ phase: 'checking' })

  useEffect(() => {
    kalki().account.get().then(setState)
    return kalki().account.onChange(setState)
  }, [])

  const signIn = (provider?: Provider) => {
    play('tick')
    void kalki().account.signIn(provider)
  }

  const waiting = state.phase === 'waiting'
  const label = waiting && state.provider ? OPTIONS.find(([p]) => p === state.provider)?.[1] : undefined

  return (
    <div className="auth-shell flex h-full flex-col select-none">
      <div className="drag flex h-10 shrink-0 items-center justify-end gap-1 px-2">
        <button type="button" aria-label="Minimise" onClick={() => kalki().authWindow.minimize()}
          className="no-drag grid size-8 place-items-center rounded-lg text-white/45 hover:bg-white/8 hover:text-white"><Minus size={15} /></button>
        <button type="button" aria-label="Close KALKI" onClick={() => kalki().authWindow.close()}
          className="no-drag grid size-8 place-items-center rounded-lg text-white/45 hover:bg-[#e06a5f]/80 hover:text-white"><X size={15} /></button>
      </div>

      <div className="flex flex-1 flex-col px-8 pb-8">
        <div className="flex flex-col items-center text-center">
          <Mascot pose={waiting ? 'think' : 'wave'} size={96} />
          <h1 className="m-0 mt-3 font-display text-[22px] font-semibold text-white">
            {waiting ? 'Finish in your browser' : 'Sign in to KALKI'}
          </h1>
          <p className="m-0 mt-1.5 text-[13px] leading-5 text-white/55">
            {waiting
              ? `We opened ${label ?? 'the KALKI sign-in page'} in your browser. Come back here when you're done.`
              : 'Pick the account you want to sign in with.'}
          </p>
        </div>

        {state.phase === 'signedOut' && state.error && (
          <p role="alert" className="m-0 mt-4 rounded-xl bg-[#e06a5f]/12 px-3.5 py-2.5 text-center text-[12.5px] text-[#f6a59c]">{state.error}</p>
        )}

        {waiting ? (
          <div className="mt-6 flex flex-col gap-2.5">
            <button type="button" onClick={() => signIn(state.provider)} className="auth-option justify-center">Open it again</button>
            <button type="button" onClick={() => void kalki().account.cancel()} className="rounded-xl py-2.5 text-[13px] text-white/55 hover:text-white">Cancel</button>
          </div>
        ) : state.phase === 'checking' ? (
          <p className="mt-8 text-center text-[13px] text-white/45">Checking your account…</p>
        ) : (
          <div className="mt-6 flex flex-col gap-2.5">
            {OPTIONS.map(([provider, name, Mark]) => (
              <button key={provider} type="button" onClick={() => signIn(provider)} className="auth-option">
                <span className="grid w-6 place-items-center"><Mark /></span>
                <span className="flex-1 text-center">Continue with {name}</span>
                <span className="w-6" />
              </button>
            ))}
            <div className="my-1 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-white/30">
              <span className="h-px flex-1 bg-white/8" />or<span className="h-px flex-1 bg-white/8" />
            </div>
            <button type="button" onClick={() => signIn()} className="auth-option">
              <span className="grid w-6 place-items-center text-white/70"><Mail size={16} /></span>
              <span className="flex-1 text-center">Continue with email</span>
              <span className="w-6" />
            </button>
          </div>
        )}

        <p className="m-0 mt-auto pt-6 text-center text-[11.5px] leading-5 text-white/35">
          Sign-in happens in your browser. KALKI never sees your password.
        </p>
      </div>
    </div>
  )
}
