import { notFound } from "next/navigation";
import type { AdminMetrics, DayPoint } from "@/lib/adminMetrics";
import { aggregateFunnelRows } from "@/lib/funnelCore";
import { usageReport } from "@/lib/adminInsights";
import { Overview } from "../Overview";

/**
 * Development only: the overview drawn with made-up sample numbers, so the console's look can be
 * checked without an admin sign-in. Production builds answer 404, and the banner says it is sample.
 */
export default function AdminPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="space-y-4">
      <p role="note" className="rounded-xl border border-dusk/30 bg-dusk/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-dusk">
        Sample data · development preview only · not real numbers
      </p>
      <Overview m={sample()} compute={{used: 16.2, started: Date.UTC(2026,11,1), asOf: NOW, ends: Date.UTC(2027,0,1), activeHours: 61, transferGB: 0.27}} />
    </div>
  );
}

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 6, 12);

function series(n: number, f: (i: number) => number, month = false): DayPoint[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(month ? Date.UTC(2026, 11 - (n - 1 - i), 1) : NOW - (n - 1 - i) * DAY).toISOString();
    return { day: month ? d.slice(0, 7) : d.slice(0, 10), value: Math.max(0, Math.round(f(i))) };
  });
}

function sample(): AdminMetrics {
  const wave = (i: number, a: number) => Math.sin(i * 0.7) * a + Math.sin(i * 0.23) * a * 0.6;
  const signups = series(30, (i) => 6 + i * 0.4 + wave(i, 3));
  let total = 180;
  const usersTotal = signups.map((p) => ({ day: p.day, value: (total += p.value) }));
  const days = signups.map(p => p.day);
  const { daily, audience } = usageReport(days, days.flatMap((day, i) =>
    Array.from({ length: Math.round(35 + i * 1.5 + wave(i, 11)) }, (_, j) => ({
      user_id: "sample_" + (j < 24 ? j : 24 + ((j + i * 15) % 235)), day,
      messages: Math.round(8 + wave(i, 3) + j % 7), voice_turns: (j + i) % 6,
      tokens: (j % 11 + 1) * 191, cost_micro_usd: 1950 + (j % 11) * 300,
    }))));
  const events = { landing_view: 29, download_click: 11, store_click: 7, pricing_view: 16, upgrade_start: 3,
    app_installed: 5, first_launch: 5, talk_key_set: 4, first_cloud_answer: 2,
    "first_command_success:voice": 3, "first_command_success:chat": 1, daily_active: 14,
    "command_failed:voice:stt_failed": 1, "command_failed:chat:turn_failed": 1, crash: 0 };
  const funnel = aggregateFunnelRows(days.flatMap((day, i) =>
    Object.entries(events).map(([event, mean]) => ({ day, event,
      count: event === "crash" ? Number(i % 11 === 0) : Math.round(mean * (1 + wave(i, .34))),
    }))), days);
  const names = ["Aarav", "Diya", "Kabir", "Meera", "Rohan", "Isha", "Vihaan", "Anaya"];
  return {
    generatedAt: NOW,
    unknownCurrency: 0,
    usage: { daily, audience },
    available: { users: true, activity: true, payments: true, funnel: true, captures: true, ledger: true, ownership: true },
    totals: { users: total, newUsers7: signups.slice(-7).reduce((sum, p) => sum + p.value, 0), newUsers30: total - 180, active1: daily[29].active, active7: audience[7].active, active30: audience[30].active, paid: 37, pro: 29, ultra: 8, cancelling: 3, trial: 5, gifted: 2, lapsed: 4, conversionPct: Math.round((37 / total) * 1000) / 10 },
    mrr: { INR: 9_650, USD: 0 },
    revenue: { INR: { allTime: 61_240, last30: 10_420 }, USD: { allTime: 0, last30: 0 } },
    signupsByDay: signups,
    activeByDay: daily.map(p => ({ day: p.day, value: p.active })),
    messagesByDay: daily.map(p => ({ day: p.day, value: p.messages })),
    voiceByDay: daily.map(p => ({ day: p.day, value: p.voice })),
    revenueByMonthINR: series(12, (i) => (i < 4 ? 0 : 1_200 + (i - 4) * 1_150 + wave(i, 300)), true),
    usersTotalByDay: usersTotal,
    paymentsByMonth: series(12, (i) => (i < 4 ? 0 : 4 + (i - 4) * 4), true),
    planMix: { free: total - 37, pro: 29, ultra: 8 },
    activityBuckets: [],
    paymentOutcomes: [{ label: "Paid", value: 5 }, { label: "Failed", value: 1 }],
    funnel: {
      ...funnel,
      retention: { 1: { started: 0, returned: 0 }, 7: { started: 0, returned: 0 }, 30: { started: 0, returned: 0 } },
      lastCompleteWeekActive: null,
    },
    indexNowConfigured: false,
    users: names.map((name, i) => ({
      id: `user_sample_${i}`, email: `${name.toLowerCase()}@example.com`, name, createdAt: NOW - i * 7 * 3_600_000, lastSignInAt: NOW, lastActiveDay: "2026-12-06",
      plan: i % 5 === 1 ? "pro" : i % 7 === 3 ? "ultra" : "free", state: "free", billing: null, messages30: 40 - i, voice30: 12,
    })),
    payments: names.slice(0, 6).map((name, i) => ({
      id: `inv_sample_${i}`, status: i === 4 ? "failed" : "paid", amount: i % 3 === 2 ? 499 : 249, currency: "INR", paidAt: i === 4 ? null : NOW - i * 20 * 3_600_000,
      periodStart: null, periodEnd: null, paymentId: "", subscriptionId: `sub_sample_${i}`, userId: `user_sample_${i}`, email: `${name.toLowerCase()}@example.com`, name,
    })),
    marketplaceOrders: [
      {
        id: "mk_sample_0",
        userId: "user_sample_0",
        skuId: "kyoto-blossom-glass",
        itemName: "Kyoto Blossom Glass",
        kind: "theme",
        provider: "razorpay",
        providerOrderId: "order_sample_0",
        providerPaymentId: "pay_sample_0",
        amount: 129,
        currency: "INR",
        status: "paid",
        createdAt: NOW - 3 * 3_600_000,
        paidAt: NOW - 3 * 3_600_000,
        email: "aarav@example.com",
        name: "Aarav",
      },
    ],
    marketplaceTotals: {
      paidOrders: 1,
      freeClaims: 3,
      pending: 0,
      cancelled: 0,
      refunded: 0,
      revenue: { INR: { allTime: 129, last30: 129 }, USD: { allTime: 0, last30: 0 } },
    },
    problems: [],
  };
}
