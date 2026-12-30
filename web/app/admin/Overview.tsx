import { activationRatios } from "@/lib/funnelCore";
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
import { IndexNowButton } from "./IndexNowButton";

/** The admin overview: four hero numbers, the conversion ring, then the charts and latest rows. */
export function Overview({ m }: { m: AdminMetrics }) {
  const t = m.totals;
  const show = m.available;
  const activation = activationRatios(m.funnel);
  const percent = (value: number | null) => value === null ? "—" : `${(value * 100).toFixed(1)}%`;
  const vals = (p: { value: number }[]) => p.map((x) => x.value);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-medium tracking-tight text-white">Overview</h1>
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

      <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {show.users && <Hero i={0} label="Users" value={t.users} note={`${t.newUsers7} new this week · ${t.newUsers30} in 30 days`} spark={vals(m.usersTotalByDay)} accent={SERIES.gold} />}
        {show.activity && <Hero i={1} label="Active this week" value={t.active7} note={`${t.active1} today · ${t.active30} in 30 days (used KALKI Cloud)`} spark={vals(m.activeByDay)} accent={SERIES.sage} />}
        {show.users && <Hero i={2} label="Paying customers" value={t.paid} note={`${t.pro} Pro · ${t.ultra} Ultra`} spark={show.payments ? vals(m.paymentsByMonth) : undefined} accent={SERIES.violet} />}
        {show.users && <Hero i={3} label="Monthly recurring revenue" value={m.mrr.INR} kind="inr" note={m.mrr.USD ? `plus ${money(m.mrr.USD, "USD")}` : "Renewing plans; yearly counted as 1/12"} spark={show.payments ? vals(m.revenueByMonthINR) : undefined} accent={SERIES.coral} glow />}
      </section>

      <section aria-label="More numbers" className="grid gap-3 lg:grid-cols-[1.2fr_2fr]">
        {show.users && <div className="kl-panel rounded-2xl p-5">
          <Ring pct={t.conversionPct} label="Free to paid" note={`${t.paid.toLocaleString("en-IN")} of ${t.users.toLocaleString("en-IN")} accounts pay for Pro or Ultra. Gifted plans are not counted.`} />
        </div>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {show.payments && <Mini label="Revenue, 30 days" value={m.revenue.INR.last30} kind="inr" note={m.revenue.USD.last30 ? `plus ${money(m.revenue.USD.last30, "USD")}` : "Paid invoices"} />}
          {show.payments && <Mini label="Revenue, all time" value={m.revenue.INR.allTime} kind="inr" note={m.revenue.USD.allTime ? `plus ${money(m.revenue.USD.allTime, "USD")}` : "Paid invoices"} />}
          {show.users && <Mini label="Cancelling" value={t.cancelling} note="Plan on until the period ends" />}
          {show.users && <Mini label="Lapsed" value={t.lapsed} note="Paid before, now on Free" />}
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

      <section aria-label="Charts" className="grid gap-4 lg:grid-cols-2">
        {show.users && <BarChart title="Sign-ups per day (30 days)" points={m.signupsByDay} />}
        {show.activity && <BarChart title="Active users per day (30 days)" points={m.activeByDay} color={SERIES.sage} />}
        {show.activity && <BarChart title="Cloud messages per day (30 days)" points={m.messagesByDay} color={SERIES.violet} />}
        {show.activity && <BarChart title="Voice turns per day (30 days)" points={m.voiceByDay} color={SERIES.coral} />}
        {show.payments && <BarChart title="Revenue per month, rupees (12 months)" points={m.revenueByMonthINR} valueKind="inr" labelKind="month" />}
        {show.funnel && <BarChart title="Site funnel actions per day (30 days)" points={m.funnel.byDay} color={SERIES.gold} />}
      </section>

      {show.funnel && <section aria-label="Site conversion funnel" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label="Landing views (30d)" value={m.funnel.totals.landing_view} note="Feature & search landing pages" />
        <Mini label="Download clicks (30d)" value={m.funnel.totals.download_click} note="Direct installer clicks on /download" />
        <Mini label="Store clicks (30d)" value={m.funnel.totals.store_click} note="Microsoft Store CTA clicks" />
        <Mini label="Checkout starts (30d)" value={m.funnel.totals.upgrade_start} note={`${m.funnel.totals.pricing_view.toLocaleString("en-IN")} pricing page views`} />
      </section>}
      {show.funnel && <section aria-label="Opt-in desktop activation" className="kl-panel rounded-2xl p-5">
        <h2 className="text-base font-medium text-white">Desktop activation · 30 days</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Clicks include direct downloads and Store links. Desktop counts require consent.
          Ratios compare anonymous totals across the same period. They cannot identify individual journeys.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Mini label="Download and Store clicks" value={activation.clicks} note="Includes repeat clicks" />
          <Mini label="First launches" value={activation.launches} note={`Launches / clicks · ${percent(activation.launchPerClick)}`} />
          <Mini label="First successful commands" value={activation.commands} note={`Commands / launches · ${percent(activation.commandPerLaunch)}`} />
          <Mini label="First commands / clicks" value={percent(activation.commandPerClick)} note="Opt-in local command successes" />
          <Mini label="Desktop installs" value={m.funnel.desktopTotals.app_installed ?? 0} note="Packaged app observed after opt-in" />
          <Mini label="Talk keys set" value={m.funnel.desktopTotals.talk_key_set ?? 0} note="First recorded key setup" />
          <Mini label="First cloud answers" value={m.funnel.desktopTotals.first_cloud_answer ?? 0} note="Opt-in desktop reports" />
          <Mini label="Active desktop days" value={m.funnel.desktopTotals.daily_active ?? 0} note="Sum of anonymous daily counts" />
        </div>
        <p className="mt-3 text-xs text-neutral-400">A dash means the denominator is zero or later events outnumber earlier events.</p>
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
        {show.payments && <Panel title="Latest payments" href="/admin/payments" link="All payments">
          <ul className="divide-y divide-white/[0.05]">
            {m.payments.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-3">
                  <span className={`size-2 shrink-0 rounded-full ${p.status === "paid" ? "bg-sage shadow-[0_0_8px_#8fcf9f]" : p.status === "failed" ? "bg-red-400" : "bg-neutral-500"}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate text-neutral-200">{maskContact(p.email)}</span>
                    <span className="block text-xs text-neutral-500">{p.paidAt ? longDate(p.paidAt) : p.status}</span>
                  </span>
                </span>
                <Link href={`/admin/payments/${p.id}`} className="shrink-0 font-medium tabular-nums text-sun-soft hover:underline">{money(p.amount, p.currency)}</Link>
              </li>
            ))}
            {!m.payments.length && <li className="py-3 text-sm text-neutral-500">No payments yet.</li>}
          </ul>
        </Panel>}
      </div>
    </div>
  );
}

function Hero({ i, label, value, note, kind = "number", spark, accent, glow = false }: { i: number; label: string; value: number | string; note: string; kind?: "number" | "inr"; spark?: number[]; accent: string; glow?: boolean }) {
  return (
    <div className={`kl-panel kl-admin-in group relative overflow-hidden rounded-2xl p-5 ${glow ? "kl-glow-border" : ""}`} style={{ animationDelay: `${i * 90}ms`, ["--accent" as string]: accent }}>
      <span className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-[var(--accent)] opacity-[0.12] blur-3xl transition-opacity duration-500 group-hover:opacity-25" aria-hidden="true" />
      <span className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent opacity-70" aria-hidden="true" />
      <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-neutral-400"><span className="size-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />{label}</p>
      <p className="kl-display mt-3 text-[44px] leading-none text-white">{typeof value === "number" ? <CountUp value={value} kind={kind} /> : value}</p>
      <p className="mt-2 text-xs text-neutral-500">{note}</p>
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