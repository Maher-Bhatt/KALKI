import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Gift } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { uiText } from '@/lib/uiText'
import { Bolt } from '@/pet/Bolt'
import './onboarding.css'

type State = 'none' | 'available' | 'claimed' | 'unavailable' | 'saving' | 'done'
export function WelcomeGift({ accountId, enroll = false, paused = false }: {
  accountId: string; enroll?: boolean; paused?: boolean
}) {
  const [state, update] = useState<State>('none')
  const [open, show] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const locked = useRef(false)
  const request = useCallback(async (action: 'enroll' | 'status' | 'claim') => {
    try {
      return await kalki().marketplace?.welcomeGift(accountId, action) ?? 'none'
    } catch { return 'unavailable' as const }
  }, [accountId])
  useEffect(() => {
    let active = true
    void request(enroll ? 'enroll' : 'status').then(result => {
      if (!active) return
      update(result)
      if (result === 'available' && enroll) show(true)
    })
    return () => { active = false }
  }, [request, enroll])

  useEffect(() => {
    const element = dialog.current
    if (open) element?.showModal()
    return () => element?.close()
  }, [open])
  if (state === 'none' || state === 'claimed') return null
  const claim = async () => {
    if (locked.current) return
    locked.current = true
    update('saving')
    const result = await request('claim')
    update(result === 'claimed' ? 'done' : result)
    locked.current = false
  }
  const done = state === 'done'
  const saving = state === 'saving'
  if (state === 'unavailable' && !open) return (
    <button type="button" className="mt-3 text-sm text-fil" onClick={async () => {
      const result = await request(enroll ? 'enroll' : 'status')
      update(result)
      show(result === 'available')
    }}>{uiText('Retry gift check')}</button>
  )
  return <>
    <button type="button" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-fil" onClick={() => show(true)}>
      {done ? <Check size={16}/> : <Gift size={16}/>}
      {uiText(done ? 'Gift unlocked' : 'Welcome gift')}
    </button>
    {open && <dialog className="ob-gift" ref={dialog} aria-labelledby="gift-title" data-calm={paused}
      onCancel={e => { e.preventDefault(); if (!saving) show(false) }}>
      <div className="ob-arrive">
        <div className="ob-halo" aria-hidden="true"><i/><i/><i/><i/>
          <Bolt species="kuro" pose={done ? 'happy' : 'wave'} size={158} paused={paused}/>
        </div>
        <p className="font-mono text-xs uppercase tracking-[.16em] text-fil">KALKI · 2.5.0</p>
        <h2 className="my-3 text-3xl font-semibold tracking-tight" id="gift-title">{uiText(done ? 'Gift unlocked' : 'Congratulations!')}</h2>
        <p className="text-[15px] text-t2">{uiText(done ? 'Find your rewards in Themes and Pets.' : 'You’re one of the first 50 new members.')}</p>
        <div className="my-5 grid grid-cols-2 gap-3 text-left text-sm">
          <div><span className="ob-gold"/>{uiText('Free theme')}<b>Cyberpunk Gold Edition</b></div>
          <div><span className="ob-kuro"/>{uiText('Free pet')}<b>Kuro Cyber Shiba</b></div>
        </div>
        <p role="status" className="mb-4 text-sm text-mut">{uiText(state === 'unavailable' ? 'Could not confirm your gift. Try again.' : 'Yours to keep, even after your trial.')}</p>
        <button className="ob-next disabled:opacity-60" type="button" disabled={saving} onClick={() => done ? show(false) : void claim()}>
          {done ? <Check size={18}/> : <Gift size={18}/>}{uiText(done ? 'Continue' : saving ? 'Saving…' : 'Claim both for free')}
        </button>
        {!done && <button type="button" disabled={saving} className="mx-auto mt-2 block px-4 py-3 text-sm text-mut" onClick={() => show(false)}>{uiText('Later in Themes')}</button>}
      </div>
    </dialog>}
  </>
}
