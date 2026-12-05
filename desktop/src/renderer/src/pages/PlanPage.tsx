/**
 * Your plan: which one you're on, today's cloud usage, renewal, and the three plans side by side.
 * Payment happens on getkalki.xyz in the browser (never inside the app); the account site is the
 * only thing that can change the plan, so this page only reads it.
 */
import { useEffect, useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import { kalki, type AccountState } from '@/lib/bridge'
import { useStore } from '@/state/store'

type Plan = 'free' | 'pro' | 'ultra'

interface PlanStatus {
  plan?: Plan
  signedIn?: boolean
  limits?: { dailyMessages?: number; dailyVoiceTurns?: number }
  usage?: { messagesToday?: number; voiceToday?: number; resetsAt?: string }
  billing?: { plan: Plan; period: 'monthly' | 'yearly'; status: string; until: number } | null
}

const UPGRADE_URL = 'https://getkalki.xyz/upgrade'

const PLANS: Array<{ id: Plan; name: string; price: string; note: string; features: string[] }> = [
  {
    id: 'free', name: 'Free', price: '₹0', note: 'forever',
    features: ['Notch, Bolt, music, timers, screen time', 'Offline voice commands', '40 AI messages and 20 voice turns a day'],
  },
  {
    id: 'pro', name: 'Pro', price: '₹299', note: 'a month · $6.99 outside India',
    features: ['400 AI messages and 200 voice turns a day', 'Screen understanding and research mode', 'Chats and memories synced across PCs', 'Premium voices'],
  },
  {
    id: 'ultra', name: 'Ultra', price: '₹799', note: 'a month · $24.99 outside India',
    features: ['1,500 AI messages and 800 voice turns a day', 'The most capable models first', 'Everything in Pro', 'New features first'],
  },
]

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0
  return (
    <div className="min-w-[180px] flex-1">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="text-mut">{label}</span>
        <span className="font-mono tabular-nums text-t2">{used.toLocaleString()} / {limit.toLocaleString()}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-overlay" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
        <div className={`h-full rounded-full transition-[width] duration-500 ${pct >= 90 ? 'bg-warn' : 'bg-fil'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function PlanPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [data, setData] = useState<PlanStatus | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void kalki().account.get().then(setAccount)
    return kalki().account.onChange(setAccount)
  }, [])

  useEffect(() => {
    if (!ready) return
    void kalki().get<PlanStatus & { error?: string }>('/api/plan/status').then((r) => {
      if (r.ok && r.data) { setData(r.data); setError('') } else setError(r.data?.error || "Couldn't load your plan.")
    })
  }, [ready])

  const user = account.phase === 'signedIn' ? account.user : null
  const plan: Plan = data?.plan || (user?.profile?.plan as Plan | undefined) || 'free'
  const current = PLANS.find((p) => p.id === plan) ?? PLANS[0]
  const billing = data?.billing
  const open = () => void kalki().openExternal?.(UPGRADE_URL)

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[880px] space-y-5">
        <header>
          <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Plan</h1>
          <p className="m-0 mt-1 text-[13px] text-mut">Everything on your PC is free. Plans set how much cloud AI and voice you get each day.</p>
        </header>

        {error && <p role="alert" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-2.5 text-[12.5px] text-t2">{error}</p>}

        <section className="glass-card space-y-4 p-5" aria-label="Your plan">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[17px] font-semibold text-text">KALKI {current.name}</span>
                {billing?.status === 'cancelled' && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] text-warn">Ends {date(billing.until)}</span>}
                {billing?.status === 'pending' && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] text-warn">Payment retrying</span>}
              </div>
              <p className="m-0 mt-0.5 text-[12.5px] text-mut">
                {!user ? 'Sign in to use KALKI Cloud and keep your plan on every PC.'
                  : billing && billing.status !== 'cancelled' ? `Renews ${date(billing.until)} · ${billing.period === 'yearly' ? 'yearly' : 'monthly'}`
                  : `Signed in as ${user.email || user.name}`}
              </p>
            </div>
            <button type="button" onClick={open}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-raised px-3.5 py-1.5 text-[12.5px] font-medium text-t2 hover:bg-overlay hover:text-text">
              {plan === 'free' ? 'See plans' : 'Manage or cancel'} <ExternalLink size={12} />
            </button>
          </div>
          {user && (
            <div className="flex flex-wrap gap-5">
              <Meter label="AI messages today" used={data?.usage?.messagesToday ?? 0} limit={data?.limits?.dailyMessages ?? 40} />
              <Meter label="Voice turns today" used={data?.usage?.voiceToday ?? 0} limit={data?.limits?.dailyVoiceTurns ?? 20} />
            </div>
          )}
        </section>

        <div className="grid gap-3 md:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = p.id === plan
            return (
              <section key={p.id} aria-label={`${p.name} plan`}
                className={`glass-card flex flex-col p-5 ${isCurrent ? 'border-fil/60' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-[16px] font-semibold text-text">{p.name}</span>
                  {isCurrent && <span className="rounded-full bg-fil/15 px-2 py-0.5 text-[11px] text-fil">Your plan</span>}
                </div>
                <p className="m-0 mt-2 flex items-baseline gap-1">
                  <span className="text-[22px] font-semibold tabular-nums text-text">{p.price}</span>
                  <span className="text-[12px] text-mut">{p.note}</span>
                </p>
                <ul className="m-0 mt-3 flex-1 list-none space-y-2 p-0 text-[12.5px] text-t2">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-fil" />{f}</li>
                  ))}
                </ul>
                {!isCurrent && p.id !== 'free' && (
                  <button type="button" onClick={open}
                    className={`kl-btn-press mt-4 w-full rounded-xl py-2 text-[13px] font-semibold hover:opacity-90 ${p.id === 'pro' ? 'bg-fil text-on-fil' : 'bg-raised text-text'}`}>
                    Get {p.name}
                  </button>
                )}
              </section>
            )
          })}
        </div>
        <p className="m-0 text-center text-[11.5px] text-mut">Yearly plans get two months free. You pay on getkalki.xyz; KALKI picks up the new plan within a minute.</p>
      </div>
    </div>
  )
}
