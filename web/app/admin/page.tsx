import Link from "next/link";
import { Suspense } from "react";
import { loadAdminMetrics, type AdminMetrics } from "@/lib/adminMetrics";
import { longDate, money } from "@/lib/account";
import { PlanBadge } from "./PlanBadge";
import { AdminGate } from "./AdminGate";
import { BarChart } from "./BarChart";
import { LineChart, SERIES, ShareBar } from "./Charts";

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminGate>{async () => <Overview m={await loadAdminMetrics()} />}</AdminGate>
    </Suspense>
  );
}

function Loading() {
  return <div className="grid gap-4 sm:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/[0.03]" />)}</div>;
}

const rupees = (n: number) => money(n, "INR");

function Overview({ m }: { m: AdminMetrics }) {
  const t = m.totals;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold text-white">Overview</h1>
        <p className="text-xs text-neutral-500">Updated {new Date(m.generatedAt).toLocaleString("en-IN")} · reload the page for fresh numbers</p>
      </div>

      {m.problems.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm text-amber-100">
          {m.problems.map((p) => <p key={p}>{p}</p>)}
        </div>
      )}

      <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Users" value={t.users} note={`${t.newUsers7} new this week · ${t.newUsers30} in 30 days`} />
        <Tile label="Active users" value={t.active7} note={`${t.active1} today · ${t.active30} in 30 days (used KALKI Cloud)`} suffix="this week" />
        <Tile label="Paying customers" value={t.paid} note={`${t.pro} Pro · ${t.ultra} Ultra · ${t.conversionPct}% of users`} />
        <Tile label="Monthly recurring revenue" value={rupees(m.mrr.INR)} note={m.mrr.USD ? `plus ${money(m.mrr.USD, "USD")}` : "Renewing plans; yearly counted as 1/12"} />
        <Tile label="Revenue, last 30 days" value={rupees(m.revenue.INR.last30)} note={m.revenue.USD.last30 ? `plus ${money(m.revenue.USD.last30, "USD")}` : "Paid invoices"} />
        <Tile label="Revenue, all time" value={rupees(m.revenue.INR.allTime)} note={m.revenue.USD.allTime ? `plus ${money(m.revenue.USD.allTime, "USD")}` : "Paid invoices"} />
        <Tile label="Cancelling" value={t.cancelling} note="Cancelled, plan still on until the period ends" />
        <Tile label="Lapsed" value={t.lapsed} note="Paid before, now on Free" />
      </section>

      <section aria-label="Growth" className="grid gap-4 lg:grid-cols-2">
        <LineChart title="Total accounts (30 days)" points={m.usersTotalByDay} />
        <ShareBar title="Accounts by plan" parts={[
          { label: "Pro", value: m.planMix.pro, color: SERIES.blue },
          { label: "Ultra", value: m.planMix.ultra, color: SERIES.orange },
          { label: "Free", value: m.planMix.free, color: SERIES.rest },
        ]} />
      </section>

      <section aria-label="Charts" className="grid gap-4 lg:grid-cols-2">
        <BarChart title="Sign-ups per day (30 days)" points={m.signupsByDay} />
        <BarChart title="Active users per day (30 days)" points={m.activeByDay} />
        <BarChart title="Cloud messages per day (30 days)" points={m.messagesByDay} />
        <BarChart title="Voice turns per day (30 days)" points={m.voiceByDay} />
        <BarChart title="Revenue per month, rupees (12 months)" points={m.revenueByMonthINR} valueKind="inr" labelKind="month" />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Newest users" href="/admin/users" link="All users">
          <ul className="divide-y divide-white/[0.05]">
            {m.users.slice(0, 8).map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate text-neutral-200">{u.name || u.email || u.id}</span>
                  <span className="block truncate text-xs text-neutral-500">{u.email}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-neutral-500">
                  <PlanBadge plan={u.plan} />
                  <span className="mt-1 block">{longDate(u.createdAt)}</span>
                </span>
              </li>
            ))}
            {!m.users.length && <li className="py-3 text-sm text-neutral-500">No users yet.</li>}
          </ul>
        </Panel>
        <Panel title="Latest payments" href="/admin/payments" link="All payments">
          <ul className="divide-y divide-white/[0.05]">
            {m.payments.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate text-neutral-200">{p.email || p.subscriptionId}</span>
                  <span className="block text-xs text-neutral-500">{p.paidAt ? longDate(p.paidAt) : p.status}</span>
                </span>
                <Link href={`/admin/payments/${p.id}`} className="shrink-0 tabular-nums text-orange-300 hover:underline">{money(p.amount, p.currency)}</Link>
              </li>
            ))}
            {!m.payments.length && <li className="py-3 text-sm text-neutral-500">No payments yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Tile({ label, value, note, suffix }: { label: string; value: number | string; note: string; suffix?: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-white">
        {typeof value === "number" ? value.toLocaleString("en-IN") : value}
        {suffix && <span className="ml-1.5 text-sm font-normal text-neutral-500">{suffix}</span>}
      </p>
      <p className="mt-1.5 text-xs text-neutral-500">{note}</p>
    </div>
  );
}

function Panel({ title, href, link, children }: { title: string; href: string; link: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-medium text-neutral-200">{title}</h2>
        <Link href={href} className="text-xs text-orange-300 hover:underline">{link} →</Link>
      </div>
      {children}
    </section>
  );
}
