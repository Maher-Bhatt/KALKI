import { maskContact } from "@/lib/adminPolicy";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminMetrics } from "@/lib/adminMetrics";
import { longDate, money } from "@/lib/account";
import { PlanBadge } from "./PlanBadge";
import { BarChart } from "./BarChart";
import { LineChart, ShareBar } from "./Charts";
import { SERIES } from "./series";
import { CountUp, Ring, Sparkline } from "./fx";
import { Activity } from "./Activity";
import "./overview.css";
import "./capacity.css";
import { Capacity } from "./Capacity";
import type { ComputeSource } from "@/lib/computeBudget";
import { IndexNowButton } from "./IndexNowButton";

/** The admin overview: four hero numbers, the conversion ring, then the charts and latest rows. */
export function Overview({ m, compute }: { m: AdminMetrics; compute: ComputeSource }) {
  const t = m.totals;
  const show = m.available;
  const complete = show.payments && show.captures && show.ledger && show.ownership;
  const store = m.marketplaceTotals.revenue;
  const plansUSD = m.revenue.USD.last30 - store.USD.last30;
  const vals = (p: { value: number }[]) => p.map((x) => x.value);
  return (
    <div className="ko-report">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1>Overview</h1>
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-neutral-500">
            Updated {new Date(m.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
          </p>
          <IndexNowButton configured={m.indexNowConfigured} />
        </div>
      </div>

      {m.problems.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm text-amber-100">
          {m.problems.map((p) => <p key={p}>{p}</p>)}
        </div>
      )}

      <details className="ko-sources">
        <summary>{Object.values(show).filter(Boolean).length} of 7 sources available · View coverage</summary>
        <div>
          {([["users","Accounts"],["activity","Cloud usage"],["payments","Invoices"],["ledger","Orders"],["ownership","Ownership"],["captures","Captures"],["funnel","Website and desktop"]] as const).map(([key,label]) =>
            <span key={key}>{label} · {show[key] ? "Available" : "Unavailable"}</span>
          )}
        </div>
        <p>Up to 5,000 accounts, 500 invoices, 200 captures and 400 store orders before reconciliation. Daily charts use UTC. The update time uses IST.</p>
      </details>

      <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {show.users && <Hero i={0} label="Accounts" value={t.users} note={`${t.newUsers7} new in 7 days · ${t.newUsers30} in 30 days`} spark={vals(m.usersTotalByDay)} accent={SERIES.gold} />}
        {show.activity && <Hero i={1} label="Cloud active · 7 days" value={t.active7} note={`${t.active1} today · ${t.active30} in 30 days (used KALKI Cloud)`} spark={vals(m.activeByDay)} accent={SERIES.sage} />}
        {show.users && <Hero i={2} label="Paying customers" value={t.paid} note={`${t.pro} Pro · ${t.ultra} Ultra · ${t.trial} trial`} accent={SERIES.violet} />}
        {show.users && show.payments && (
          <Hero
            i={3}
            label="Est. monthly recurring"
            value={m.unknownCurrency && !m.mrr.INR && !m.mrr.USD ? null : (m.mrr.INR > 0 || !m.mrr.USD ? m.mrr.INR : m.mrr.USD)}
            kind={m.mrr.INR === 0 && m.mrr.USD > 0 ? "usd" : "inr"}
            note={`${m.mrr.INR > 0 && m.mrr.USD ? money(m.mrr.USD, "USD") + " also · " : ""}${m.unknownCurrency ? m.unknownCurrency + " unmatched" : "Renewing plans at list prices"}`}
            accent={SERIES.coral}
            glow
          />
        )}
      </section>

      <Capacity source={compute} now={m.generatedAt} />
      <Activity cloud={show.activity ? m.usage : null} events={show.funnel ? m.funnel.daily : null} signups={show.users ? m.signupsByDay : null} />
      <div className="ko-sectionTitle">
        <h2>Plans and revenue</h2>
        <Link href="/admin/payments#orders">Review store orders →</Link>
      </div>
      <section aria-label="More numbers" className="grid gap-3 lg:grid-cols-[1.2fr_2fr]">
        {show.users && <div className="kl-panel rounded-2xl p-5">
          <Ring pct={t.conversionPct} label="Paying share" note={`${t.paid.toLocaleString("en-IN")} of ${t.users.toLocaleString("en-IN")} accounts pay for Pro or Ultra. Free trials and gifts are not counted.`} />
        </div>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {complete && <Mini label="Loaded revenue, 30 days" value={m.revenue.INR.last30} kind="inr" note={m.revenue.USD.last30 ? `plus ${money(m.revenue.USD.last30, "USD")}` : "Plans and store orders"} />}
          {complete && <Mini label="Revenue in loaded records" value={m.revenue.INR.allTime} kind="inr" note={m.revenue.USD.allTime ? `plus ${money(m.revenue.USD.allTime, "USD")}` : `${m.marketplaceTotals.paidOrders} Marketplace paid`} />}
          {complete && <Mini label="Plans, 30 days" value={m.revenue.INR.last30 - store.INR.last30} kind="inr" note={plansUSD ? `plus ${money(plansUSD, "USD")}` : "Paid subscription invoices"} />}
          {complete && <Mini label="Store, 30 days" value={store.INR.last30} kind="inr" note={store.USD.last30 ? `plus ${money(store.USD.last30, "USD")}` : "Paid marketplace orders"} />}
        </div>
      </section>

      {show.users && <section aria-label="Growth" className="grid gap-4 lg:grid-cols-2">
        <LineChart title="Total accounts (30 days)" points={m.usersTotalByDay} color="#f0a24f" />
        <ShareBar title="Accounts by plan" parts={[
          { label: "Pro", value: m.planMix.pro, color: SERIES.gold },
          { label: "Ultra", value: m.planMix.ultra, color: SERIES.violet },
          { label: "Free", value: m.planMix.free, color: SERIES.rest },
        ]} />
      </section>}

      <div className="ko-breakdowns">
        {show.users && <article className="ko-card"><h3>Account access</h3>
          <Stats rows={[["Renewing", t.paid - t.cancelling], ["Cancelling", t.cancelling], ["On trial", t.trial], ["Gifted", t.gifted], ["Lapsed", t.lapsed]]} />
          <Link className="inline-block pt-3 text-sm text-amber-100 underline" href="/admin/email?audience=lapsed">Ask lapsed members for feedback →</Link>
        </article>}
        {show.payments && <article className="ko-card"><h3>Subscription invoices</h3>
          <Stats rows={m.paymentOutcomes.map(o => [o.label, o.value])} />
          <p>Outcomes in loaded invoices</p>
        </article>}
        {show.ledger && show.ownership && <article className="ko-card"><h3>Store orders</h3>
          <Stats rows={[["Paid", m.marketplaceTotals.paidOrders], ["Free claims", m.marketplaceTotals.freeClaims],
            ["Pending", m.marketplaceTotals.pending], ["Cancelled", m.marketplaceTotals.cancelled], ["Refunded", m.marketplaceTotals.refunded]]} />
          <p>{complete ? "Loaded orders after reconciliation" : "Partial payment coverage"}</p>
        </article>}
      </div>
      <details className="ko-archive">
      <summary>Daily charts and 12-month revenue history</summary>
      <section aria-label="Charts" className="grid gap-4 lg:grid-cols-2">
        {show.users && <BarChart title="Sign-ups per day (30 days)" points={m.signupsByDay} />}
        {show.activity && <BarChart title="Active users per day (30 days)" points={m.activeByDay} color={SERIES.sage} />}
        {show.activity && <BarChart title="Cloud messages per day (30 days)" points={m.messagesByDay} color={SERIES.violet} />}
        {show.activity && <BarChart title="Voice turns per day (30 days)" points={m.voiceByDay} color={SERIES.coral} />}
        {complete && <BarChart title="Payments per month (12 months)" points={m.paymentsByMonth} color={SERIES.sage} labelKind="month" />}
        {complete && <BarChart title="Revenue per month, rupees (12 months)" points={m.revenueByMonthINR} valueKind="inr" labelKind="month" />}
        {show.funnel && <BarChart title="Site funnel actions per day (30 days)" points={m.funnel.byDay} color={SERIES.gold} />}
      </section>

      {show.funnel && <section aria-label="Site conversion funnel" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label="Landing views (30d)" value={m.funnel.totals.landing_view} note="Feature & search landing pages" />
        <Mini label="Download clicks (30d)" value={m.funnel.totals.download_click} note="Direct installer clicks on /download" />
        <Mini label="Store clicks (30d)" value={m.funnel.totals.store_click} note="Microsoft Store CTA clicks" />
        <Mini label="Checkout starts (30d)" value={m.funnel.totals.upgrade_start} note={`${m.funnel.totals.pricing_view.toLocaleString("en-IN")} pricing page views`} />
      </section>}
      {show.funnel && <section aria-label="Opt-in desktop activation" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label="Desktop installs (30d)" value={m.funnel.desktopTotals.app_installed ?? 0} note="Packaged app observed after opt-in" />
        <Mini label="First launches (30d)" value={m.funnel.desktopTotals.first_launch ?? 0} note="Opt-in desktop launches" />
        <Mini label="First commands (30d)" value={m.funnel.desktopTotals.first_command_success ?? 0} note="Opt-in successful local commands" />
        <Mini label="Active desktop days (30d)" value={m.funnel.desktopTotals.daily_active ?? 0} note="Sum of anonymous daily counts" />
      </section>}
      {show.funnel && <section aria-label="Opt-in desktop retention" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([1, 7, 30] as const).map((day) => {
          const { started, returned } = m.funnel.retention[day];
          const rate = started && returned <= started ? `${((returned / started) * 100).toFixed(1)}%` : "—";
          return <Mini key={day} label={`Day ${day} retention`} value={rate}
            note={`${returned.toLocaleString("en-IN")} returns / ${started.toLocaleString("en-IN")} eligible opt-ins`} />;
        })}
        <Mini label="Weekly active desktops" value={m.funnel.lastCompleteWeekActive ?? "—"} note="Opt-in installs · last complete UTC week" />
      </section>}
      </details>
      <h2>Recent activity</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {show.users && <Panel title="Newest users" href="/admin/users" link="All users">
          <ul className="divide-y divide-white/[0.05]">
            {m.users.slice(0, 8).map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={u.name && !u.name.includes("@") ? u.name : "Member"} />
                  <span className="min-w-0">
                    <span className="block truncate text-neutral-200">{u.name && !u.name.includes("@") ? u.name : "Member"}</span>
                    <span className="block truncate text-xs text-neutral-500">{maskContact(u.email)}</span>
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-neutral-500">
                  <PlanBadge plan={u.plan} />
                  <span className="mt-1 block">{longDate(u.createdAt)}</span>
                </span>
              </li>
            ))}
            {!m.users.length && <li className="py-3 text-sm text-neutral-500">No users yet.</li>}
          </ul>
        </Panel>}
        {(show.payments || m.marketplaceOrders.length > 0) && <Panel title="Latest payments" href="/admin/payments" link="All payments">
          <ul className="divide-y divide-white/[0.05]">
            {[
              ...m.marketplaceOrders
                .filter((o) => o.amount > 0 || o.status !== "paid")
                .map((o) => ({
                  key: o.providerOrderId || o.id,
                  href: `/admin/payments/${encodeURIComponent(o.providerOrderId || o.id)}`,
                  title: `${o.itemName} (${o.kind}) · ${maskContact(o.email)}`,
                  sub: o.paidAt ? longDate(o.paidAt) : `${longDate(o.createdAt)} · ${o.status}`,
                  status: o.status,
                  amount: o.amount,
                  currency: o.currency,
                  ts: o.paidAt ?? o.createdAt,
                })),
              ...m.payments.map((p) => ({
                key: p.id,
                href: `/admin/payments/${encodeURIComponent(p.id)}`,
                title: `Subscription · ${maskContact(p.email)}`,
                sub: p.paidAt ? longDate(p.paidAt) : p.status,
                status: p.status,
                amount: p.amount,
                currency: p.currency,
                ts: p.paidAt ?? 0,
              })),
            ]
              .sort((a, b) => b.ts - a.ts)
              .slice(0, 8)
              .map((row) => (
                <li key={row.key} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className={`size-2 shrink-0 rounded-full ${row.status === "paid" ? "bg-sage shadow-[0_0_8px_#8fcf9f]" : row.status === "failed" || row.status === "refunded" ? "bg-red-400" : "bg-neutral-500"}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-neutral-200">{row.title}</span>
                      <span className="block text-xs text-neutral-500">{row.sub}</span>
                    </span>
                  </span>
                  {row.status === "paid" ? (
                    <Link href={row.href} className="shrink-0 font-medium tabular-nums text-sun-soft hover:underline">{row.currency === "XXX" ? "Unknown currency" : money(row.amount, row.currency)}</Link>
                  ) : (
                    <span className="shrink-0 font-medium tabular-nums text-neutral-400">{row.currency === "XXX" ? "Unknown currency" : money(row.amount, row.currency)}</span>
                  )}
                </li>
              ))}
            {complete && !m.payments.length && !m.marketplaceOrders.length && <li className="py-3 text-sm text-neutral-500">No payments yet.</li>}
          </ul>
        </Panel>}
      </div>
    </div>
  );
}

function Stats({ rows }: { rows: [string, number][] }) {
  return <dl className="ko-values">{rows.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value.toLocaleString("en-IN")}</dd></div>
  )}</dl>;
}

function Hero({ i, label, value, note, kind = "number", spark, accent, glow = false }: { i: number; label: string; value: number | null; note: string; kind?: "number" | "inr" | "usd"; spark?: number[]; accent: string; glow?: boolean }) {
  return (
    <div className={`ko-hero group relative overflow-hidden ${glow ? "ko-highlight" : ""}`} style={{ animationDelay: `${i * 90}ms`, ["--accent" as string]: accent }}>
      <span className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-[var(--accent)] opacity-[0.12] blur-3xl transition-opacity duration-500 group-hover:opacity-25" aria-hidden="true" />
      <span className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent opacity-70" aria-hidden="true" />
      <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-neutral-400"><span className="size-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />{label}</p>
      <p className="ko-big">{value === null ? "—" : <CountUp value={value} kind={kind} />}</p>
      <p className="ko-note">{note}</p>
      {spark && <div className="mt-3"><Sparkline points={spark} color={accent} /></div>}
    </div>
  );
}

function Mini({ label, value, note, kind = "number" }: { label: string; value: number | string; note: string; kind?: "number" | "inr" }) {
  return (
    <div className="kl-panel rounded-2xl p-4">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{typeof value === "number" ? <CountUp value={value} kind={kind} /> : value}</p>
      <p className="mt-1 text-[11.5px] leading-snug text-neutral-500">{note}</p>
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  const letter = (name.trim()[0] || "?").toUpperCase();
  return <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sun/35 to-dusk/30 text-xs font-semibold text-white ring-1 ring-white/10" aria-hidden="true">{letter}</span>;
}

function Panel({ title, href, link, children }: { title: string; href: string; link: string; children: ReactNode }) {
  return (
    <section className="kl-panel rounded-2xl p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-200">{title}</h2>
        <Link href={href} className="text-xs text-sun-soft hover:underline">{link} →</Link>
      </div>
      {children}
    </section>
  );
}
