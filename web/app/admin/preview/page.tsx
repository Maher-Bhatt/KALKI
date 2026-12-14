import { notFound } from "next/navigation";
import type { AdminMetrics, DayPoint } from "@/lib/adminMetrics";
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
      <Overview m={sample()} />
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
  const names = ["Aarav", "Diya", "Kabir", "Meera", "Rohan", "Isha", "Vihaan", "Anaya"];
  return {
    generatedAt: NOW,
    available: { users: true, activity: true, payments: true, funnel: true, captures: true, ledger: true, ownership: true },
    totals: { users: total, newUsers7: 64, newUsers30: total - 180, active1: 41, active7: 156, active30: 288, paid: 37, pro: 29, ultra: 8, cancelling: 3, trial: 5, gifted: 2, lapsed: 4, conversionPct: Math.round((37 / total) * 1000) / 10 },
    mrr: { INR: 9_650, USD: 0 },
    revenue: { INR: { allTime: 61_240, last30: 10_420 }, USD: { allTime: 0, last30: 0 } },
    signupsByDay: signups,
    activeByDay: series(30, (i) => 30 + i * 0.8 + wave(i, 8)),
    messagesByDay: series(30, (i) => 400 + i * 14 + wave(i, 90)),
    voiceByDay: series(30, (i) => 120 + i * 5 + wave(i, 30)),
    revenueByMonthINR: series(12, (i) => (i < 4 ? 0 : 1_200 + (i - 4) * 1_150 + wave(i, 300)), true),
    usersTotalByDay: usersTotal,
    paymentsByMonth: series(12, (i) => (i < 4 ? 0 : 4 + (i - 4) * 4), true),
    planMix: { free: total - 37, pro: 29, ultra: 8 },
    activityBuckets: [],
    paymentOutcomes: [],
    funnel: {
      desktopTotals: { app_installed: 91, first_launch: 83, first_command_success: 41, daily_active: 246 },
      totals: { landing_view: 312, download_click: 148, store_click: 64, pricing_view: 194, upgrade_start: 43 },
      byDay: series(30, (i) => 12 + i * 0.6 + wave(i, 4)),
    },
    indexNowConfigured: true,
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
      refunded: 0,
      revenue: { INR: { allTime: 129, last30: 129 }, USD: { allTime: 0, last30: 0 } },
    },
    problems: [],
  };
}
