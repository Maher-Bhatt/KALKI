/**
 * Plan & Billing View:
 * - Shows actual signed-in subscription tier, local API mode, and daily usage counters
 * - Clean Free vs Pro feature breakdown without fake checkout forms
 */
import { useEffect, useState } from 'react'
import { Check, CreditCard, ExternalLink, Sparkles } from 'lucide-react'
import { kalki, type AccountState } from '@/lib/bridge'
import { useStore } from '@/state/store'

interface PlanStatus {
  plan?: string
  limits?: { dailyMessages?: number; dailyVoiceTurns?: number; voicesUnlocked?: number }
  billingConfigured?: boolean
  usage?: Record<string, number>
}

export function PlanPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [planData, setPlanData] = useState<PlanStatus | null>(null)
  const [planError, setPlanError] = useState('')

  useEffect(() => {
    void kalki().account.get().then(setAccount)
    const off = kalki().account.onChange(setAccount)
    return off
  }, [])

  useEffect(() => {
    if (!ready) return
    void kalki().get<PlanStatus & { error?: string }>('/api/plan/status').then((r) => {
      if (r.ok && r.data) {
        setPlanData(r.data)
        setPlanError('')
      } else {
        setPlanError(r.data?.error || 'Could not load current plan quota details.')
      }
    })
  }, [ready])

  const user = account.phase === 'signedIn' ? account.user : null
  const currentPlan = user?.profile?.plan || planData?.plan || 'free'

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[880px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Plan & Subscription</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Your active tier, cloud AI quota status, and voice capabilities.</p>
          </div>
          <button
            type="button"
            onClick={() => void kalki().openExternal?.('https://getkalki.xyz')}
            className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text"
          >
            <ExternalLink size={12} /> Manage on KALKI Web
          </button>
        </header>

        {planError && (
          <p role="alert" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-2.5 text-[12.5px] text-t2">
            {planError}
          </p>
        )}

        <div className="glass-card flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-fil/15 text-fil"><CreditCard size={20} /></span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[16px] font-semibold text-text capitalize">KALKI {currentPlan}</span>
                <span className="rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10px] uppercase text-ok">Active</span>
              </div>
              <p className="m-0 text-[12.5px] text-mut">
                {user ? `Signed in as ${user.email || user.name}` : 'Using local KALKI profile · sign in to sync across PCs'}
              </p>
            </div>
          </div>
          <div className="text-right font-mono text-[12px] text-t2">
            <div>Today AI messages: {planData?.usage?.messagesToday ?? 0} / {planData?.limits?.dailyMessages ?? 60}</div>
            <div className="text-mut">Voices unlocked: {planData?.limits?.voicesUnlocked ?? 1}</div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className={`glass-card flex flex-col justify-between p-5 ${currentPlan === 'free' ? 'border-fil/45' : ''}`}>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-[18px] font-semibold text-text">Free Plan</span>
                {currentPlan === 'free' && <span className="rounded bg-overlay px-2 py-0.5 font-mono text-[10px] text-text">Current</span>}
              </div>
              <p className="m-0 text-[12.5px] text-mut">Full desktop ecosystem, BYO API keys, local Ollama models, Notch & Companion.</p>
              <ul className="m-0 space-y-2 p-0 list-none text-[13px] text-t2">
                {['Andrew Neural HD Voice', 'All 12 customizable Notch tiles', 'Creative Designs Studio & Productivity Analytics', 'Unlimited local BYO API / Ollama inference'].map((item) => (
                  <li key={item} className="flex items-center gap-2"><Check size={14} className="text-ok" /> {item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className={`glass-card flex flex-col justify-between p-5 ${currentPlan === 'pro' ? 'border-fil/60' : ''}`}>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-display text-[18px] font-semibold text-text">
                  <Sparkles size={16} className="text-fil" /> KALKI Pro
                </span>
                {currentPlan === 'pro' && <span className="rounded bg-fil/20 px-2 py-0.5 font-mono text-[10px] text-fil">Active</span>}
              </div>
              <p className="m-0 text-[12.5px] text-mut">Higher managed KALKI Cloud quota, multi-voice neural library & priority sync.</p>
              <ul className="m-0 space-y-2 p-0 list-none text-[13px] text-t2">
                {['Expanded managed Cloud AI & Voice quota', 'All 7 Expressive Neural HD Voices (Ava, Aria, Brian, Emma...)', 'Cross-PC conversation & routine cloud sync', 'Priority closed-beta feature releases'].map((item) => (
                  <li key={item} className="flex items-center gap-2"><Check size={14} className="text-fil" /> {item}</li>
                ))}
              </ul>
            </div>
            {currentPlan !== 'pro' && (
              <button
                type="button"
                onClick={() => void kalki().openExternal?.('https://getkalki.xyz/upgrade')}
                className="kl-btn-press mt-5 w-full rounded-xl bg-fil py-2 text-[13px] font-semibold text-on-fil hover:opacity-90"
              >
                Upgrade to KALKI Pro on Web
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
