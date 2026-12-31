/**
 * Your plan: which one you're on, today's cloud usage, renewal, and the three plans side by side.
 * Payment happens on getkalki.xyz in the browser (never inside the app); the account site is the
 * only thing that can change the plan, so this page only reads it.
 */
import { CalendarClock, Check, CreditCard, ExternalLink, Receipt } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { hasPlan, refreshPlanStatus, usePlan, type Plan, type PlanBillingDetails } from '@/lib/plan'
import { useEffect } from 'react'

const UPGRADE_URL = 'https://getkalki.xyz/upgrade'
const BILLING_HISTORY_URL = 'https://getkalki.xyz/account/billing#history'

const PLANS: Array<{ id: Plan; name: string; price: string; note: string; features: string[] }> = [
  {
    id: 'free', name: 'Free', price: '₹0', note: 'Free plan',
    features: ['Notch, Bolt, music, timers, screen time, Shield', 'Hosted English voice + offline commands + all 7 neural voices', '30 AI messages and 15 voice turns a day', 'Campfire and all 15 colour palettes'],
  },
  {
    id: 'pro', name: 'Pro', price: '₹299', note: 'a month · $6.99 outside India',
    features: ['Vision and Live Copilot', '250 AI messages and 100 voice turns a day', '600,000 AI tokens a day', '5 live scenes, including Pookie Pink', 'Everything in Free'],
  },
  {
    id: 'ultra', name: 'Ultra', price: '₹799', note: 'a month · $24.99 outside India',
    features: ['800 AI messages and 350 voice turns a day', '2 million AI tokens a day', 'All 12 illustrated scenes', 'All 71 Marketplace live themes unlocked free (plus 35% off pets & bundles)', 'Everything in Pro'],
  },
]

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function formatMoney(amount: number, currency = 'INR'): string {
  const cur = /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : 'INR'
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency: cur,
    minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
  }).format(safe)
}

function formatMonthsPaid(billing: PlanBillingDetails): { headline: string; sub: string } {
  const cycles = Math.max(0, Number(billing.paidCycles ?? 0))
  const months = Math.max(0, Number(billing.monthsPaid ?? (billing.period === 'yearly' ? cycles * 12 : cycles)))
  if (months <= 0) {
    return { headline: 'Active cycle', sub: billing.period === 'yearly' ? 'Yearly billing' : 'Monthly billing' }
  }
  const headline = months === 1 ? '1 month paid' : `${months} months paid`
  const sub = billing.period === 'yearly'
    ? `${cycles} yearly ${cycles === 1 ? 'payment' : 'payments'} so far`
    : `${cycles} monthly ${cycles === 1 ? 'payment' : 'payments'} so far`
  return { headline, sub }
}

function DetailCell({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-inset/60 px-3.5 py-2.5">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-mut">{label}</div>
      <div className="mt-1 text-[13.5px] font-semibold tabular-nums text-text">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-mut">{sub}</div>}
    </div>
  )
}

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
  const { plan, account, status: data, error } = usePlan()
  useEffect(() => { void refreshPlanStatus(true) }, [])

  const user = account.phase === 'signedIn' ? account.user : null
  const current = PLANS.find((p) => p.id === plan) ?? PLANS[0]
  const billing = data?.billing
  const open = () => void kalki().openExternal?.(UPGRADE_URL)
  const openReceipts = () => void kalki().openExternal?.(BILLING_HISTORY_URL)
  const defaultTokens = plan === 'ultra' ? 2_000_000 : plan === 'pro' ? 600_000 : 60_000
  const monthsInfo = billing ? formatMonthsPaid(billing) : null
  const payments = billing?.payments ?? []
  const currency = billing?.currency || 'INR'
  const trialEnded = billing?.provider === 'trial' && plan !== 'ultra'
  const isTrial = billing?.provider === 'trial' && !trialEnded
  const isGift = billing?.provider === 'manual'

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[880px] space-y-5">
        <header>
          <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Plan & Subscription</h1>
          <p className="m-0 mt-1 text-[13px] text-mut">Ultra includes all marketplace themes while active. Free and separately purchased themes stay available when Ultra ends.</p>
        </header>

        {error && <p role="alert" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-2.5 text-[12.5px] text-t2">{error}</p>}

        <section className="glass-card space-y-4 p-5" aria-label="Your plan">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-semibold text-text">KALKI {current.name}</span>
                {isTrial && <span className="rounded-full bg-fil/20 px-2.5 py-0.5 text-[11px] font-medium text-fil">3-day trial · ends {date(billing.until)}</span>}
                {plan !== 'free' && !isTrial && billing?.status === 'active' && <span className="rounded-full bg-ok/15 px-2.5 py-0.5 text-[11px] font-medium text-ok">Active</span>}
                {plan !== 'free' && !isTrial && billing?.status === 'cancelled' && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-[11px] text-warn">Ends {date(billing.until)}</span>}
                {billing?.status === 'pending' && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-[11px] text-warn">Payment retrying</span>}
                {billing?.status === 'halted' && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-[11px] text-warn">Paused</span>}
              </div>
              <p className="m-0 mt-0.5 text-[12.5px] text-mut">
                {!user ? 'Sign in to claim your 3-day Ultra trial and sync your plan on every PC.'
                  : trialEnded ? 'Your trial has ended. You can continue on Free.'
                  : billing && isTrial ? `Free 3-day Ultra trial · active until ${date(billing.until)}. Choose Pro or Ultra anytime.`
                  : billing && plan === 'free' ? 'Paid access has ended. You can continue on Free.'
                  : billing && isGift ? `Gift from KALKI · active until ${date(billing.until)}`
                  : billing?.status === 'active' ? `Renews ${date(billing.until)} · ${billing.period === 'yearly' ? 'yearly' : 'monthly'}${billing.planAmount ? ` · ${formatMoney(billing.planAmount, billing?.currency || 'INR')}` : ''}`
                  : billing && billing.status === 'cancelled' ? `Cancelled · stays active until ${date(billing.until)}`
                  : `Signed in as ${user.email || user.name}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {billing && (
                <button type="button" onClick={openReceipts}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-full border border-line bg-inset px-3.5 py-1.5 text-[12.5px] font-medium text-t2 hover:border-lst hover:text-text">
                  <Receipt size={13} /> Receipts
                </button>
              )}
              <button type="button" onClick={open}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-raised px-3.5 py-1.5 text-[12.5px] font-medium text-t2 hover:bg-overlay hover:text-text">
                {plan === 'free' || isTrial ? 'See plans' : 'Manage or cancel'} <ExternalLink size={12} />
              </button>
            </div>
          </div>

          {user && billing && billing.provider !== 'trial' && (
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3 lg:grid-cols-6">
              <DetailCell
                label="Time paid"
                value={monthsInfo?.headline ?? '—'}
                sub={monthsInfo?.sub}
              />
              <DetailCell
                label="Total paid"
                value={typeof billing.totalPaid === 'number' ? formatMoney(billing.totalPaid, currency) : '—'}
                sub={billing.planAmount ? `${formatMoney(billing.planAmount, currency)} / ${billing.period === 'yearly' ? 'yr' : 'mo'}` : undefined}
              />
              <DetailCell
                label="Started on"
                value={billing.startedAt ? shortDate(billing.startedAt) : 'Verified'}
                sub={billing.provider === 'manual' ? 'Gift, no charge' : 'Razorpay billing'}
              />
              <DetailCell
                label="Current period"
                value={billing.currentPeriodStart ? `${shortDate(billing.currentPeriodStart)}` : 'Active cycle'}
                sub={`Through ${shortDate(billing.until)}`}
              />
              <DetailCell
                label={billing.status === 'cancelled' ? 'Plan ends on' : 'Next billing'}
                value={shortDate(billing.until)}
                sub={billing.status === 'cancelled' ? 'Auto-renew off' : 'Auto-renews'}
              />
              <DetailCell
                label="Subscription ID"
                value={billing.subscriptionId ? `${billing.subscriptionId.slice(0, 12)}…` : (billing.provider === 'manual' ? 'Account grant' : '—')}
                sub={billing.provider === 'razorpay' ? 'Verified live' : 'Synced'}
              />
            </div>
          )}

          {user?.founderMember && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-fil/40 bg-fil/10 px-4 py-3">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-fil">
                  Founders Circle · Member #{user.founderMember.memberNumber} / 100
                </div>
                <p className="m-0 mt-0.5 text-[12.5px] text-t2">
                  You unlocked a 1-on-1 online meet with founder Maher Bhatt ({user.founderMember.meetStatus}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => void kalki().openExternal?.(user.founderMember?.meetUrl || user.founderMember?.bookingUrl || 'https://getkalki.xyz/account')}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-fil px-3.5 py-1.5 text-[12px] font-semibold text-on-fil hover:opacity-90"
              >
                Founder Meet <ExternalLink size={12} />
              </button>
            </div>
          )}

          {user && data?.planSource !== 'cloud' && <p className="text-sm text-muted" role="status">
            {data || error ? "Usage is unavailable. Reconnect or refresh to check today's limits." : "Checking today's usage…"}
          </p>}
          {user && data?.planSource === 'cloud' && (
            <div className="flex flex-wrap gap-5 pt-1">
              <Meter label="AI messages today" used={data?.usage?.messagesToday ?? 0} limit={data?.limits?.dailyMessages ?? 30} />
              <Meter label="Voice turns today" used={data?.usage?.voiceToday ?? 0} limit={data?.limits?.dailyVoiceTurns ?? 15} />
              <Meter label="AI tokens today" used={data?.usage?.tokensToday ?? 0} limit={data?.limits?.dailyTokens ?? defaultTokens} />
            </div>
          )}
        </section>

        {user && payments.length > 0 && (
          <section className="glass-card space-y-3 p-5" aria-label="Payment history">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CreditCard size={15} className="text-fil" />
                <h2 className="m-0 text-[14px] font-semibold text-text">Payment history</h2>
              </div>
              <button type="button" onClick={openReceipts}
                className="inline-flex items-center gap-1 text-[12px] text-mut hover:text-text">
                Full receipts on web <ExternalLink size={11} />
              </button>
            </div>
            <div className="divide-y divide-line/60">
              {payments.map((row) => (
                <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]">
                  <div className="flex items-center gap-2.5">
                    <CalendarClock size={14} className="shrink-0 text-mut" />
                    <div>
                      <div className="font-medium text-t2">
                        {row.paidAt ? date(row.paidAt) : row.periodStart ? date(row.periodStart) : 'Subscription charge'}
                      </div>
                      <div className="text-[11px] text-mut">
                        {row.periodStart && row.periodEnd
                          ? `Period: ${shortDate(row.periodStart)} – ${shortDate(row.periodEnd)}`
                          : row.id}
                        {row.paymentId ? ` · ${row.paymentId}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium capitalize ${row.status === 'paid' ? 'bg-ok/15 text-ok' : row.status === 'failed' ? 'bg-warn/15 text-warn' : 'bg-overlay text-mut'}`}>
                      {row.status}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-text">{formatMoney(row.amount, row.currency)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid gap-3 md:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = p.id === plan
            // Trial users can still subscribe directly to Pro or Ultra.
            const included = !isTrial && !isCurrent && hasPlan(plan, p.id)
            return (
              <section key={p.id} aria-label={`${p.name} plan`}
                className={`glass-card flex flex-col p-5 ${isCurrent ? 'border-fil/60' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-[16px] font-semibold text-text">{p.name}</span>
                  {isCurrent && <span className="rounded-full bg-fil/15 px-2 py-0.5 text-[11px] text-fil">{isTrial ? 'Active trial' : 'Your plan'}</span>}
                  {included && <span className="rounded-full bg-overlay px-2 py-0.5 text-[11px] text-mut">Included</span>}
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
                {(isTrial || (!isCurrent && !included)) && p.id !== 'free' && (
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
