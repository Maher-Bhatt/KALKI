import "server-only";
import { accountName } from "./desktopChannel";
import { buildSubCurrencyMap, invoiceCurrency, resolveSubscriptionCurrency, usageReport, type CloudSummary, type UsageRow } from "./adminInsights";
import { clerkClient } from "@clerk/nextjs/server";
import { neon } from "@neondatabase/serverless";
import { classifyAdminUserState, isCapturedOneTimePayment, type UserState } from "@/lib/adminPolicy";
import { cleanBilling, isCurrency, PRICES, type Billing, type Currency, type Plan } from "@/lib/billing/core";
import {
  fetchPlanCurrency,
  fetchSubscription,
  listAccountInvoices,
  listAccountPayments,
  listInvoices,
  razorpayConfig,
  toPaymentRow,
  type PaymentRow,
  type RazorpayPaymentEntity,
} from "@/lib/billing/razorpay";
import { loadFunnelSummary } from "@/lib/funnel";
import { emptyFunnelSummary, type FunnelSummary } from "@/lib/funnelCore";
import { indexNowKey } from "@/lib/indexnow";
import {
  expireMarketplaceOrders,
  listAllMarketplaceOrders,
  reconcileCapturedRazorpayPayment,
  type MarketplaceOrderRecord,
} from "@/lib/marketplaceDb";

/**
 * Admin report sources. Recurring revenue and AI cost are estimates.
 *   users and sign-ins  Clerk (the account system)
 *   plans               each account's billing record (Clerk private metadata, written only by
 *                       verified Razorpay events)
 *   payments            Razorpay invoices for the live key in use
 *   activity            kalki_daily_usage in Neon (one row per user per day they used KALKI Cloud)
 * Amounts are never converted between currencies: rupees and dollars are shown separately.
 */

export type { UserState };

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  createdAt: number;
  lastSignInAt: number;
  lastActiveDay: string;
  plan: Plan;
  state: UserState;
  billing: Billing | null;
  messages30: number;
  voice30: number;
}

export interface AdminPayment extends PaymentRow {
  subscriptionId: string;
  userId: string;
  email: string;
  name: string;
}

export interface AdminMarketplaceOrder extends MarketplaceOrderRecord {
  email: string;
  name: string;
}

export interface DayPoint { day: string; value: number }

export interface AdminMetrics {
  generatedAt: number;
  usage: CloudSummary;
  unknownCurrency: number;
  totals: {
    users: number;
    newUsers7: number;
    newUsers30: number;
    active1: number;
    active7: number;
    active30: number;
    paid: number;
    pro: number;
    ultra: number;
    cancelling: number;
    trial: number;
    gifted: number;
    lapsed: number;
    conversionPct: number;
  };
  mrr: Record<Currency, number>;
  revenue: Record<Currency, { allTime: number; last30: number }>;
  signupsByDay: DayPoint[];
  activeByDay: DayPoint[];
  messagesByDay: DayPoint[];
  revenueByMonthINR: DayPoint[];
  /** Voice turns spoken to KALKI Cloud per day. */
  voiceByDay: DayPoint[];
  /** Total accounts at the end of each of the last 30 days. */
  usersTotalByDay: DayPoint[];
  /** Paid invoices per month (12 months), any currency. */
  paymentsByMonth: DayPoint[];
  /** Accounts by plan right now (cancelling counts under its plan until it ends). */
  planMix: { free: number; pro: number; ultra: number };
  /** Accounts by how many cloud messages they sent in the last 30 days. */
  activityBuckets: Array<{ label: string; value: number }>;
  /** Invoices by outcome. */
  paymentOutcomes: Array<{ label: string; value: number }>;
  users: AdminUser[];
  payments: AdminPayment[];
  marketplaceOrders: AdminMarketplaceOrder[];
  marketplaceTotals: {
    paidOrders: number;
    freeClaims: number;
    pending: number;
    cancelled: number;
    refunded: number;
    revenue: Record<Currency, { allTime: number; last30: number }>;
  };
  funnel: FunnelSummary;
  indexNowConfigured: boolean;
  available: Record<"users" | "payments" | "activity" | "funnel" | "captures" | "ledger" | "ownership", boolean>;
  problems: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (ms: number) => (Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : "1970-01-01");

function lastDays(n: number, now: number): string[] {
  return Array.from({ length: n }, (_, i) => isoDay(now - (n - 1 - i) * DAY_MS));
}

async function allClerkUsers(max = 5000) {
  const client = await clerkClient();
  const out: Awaited<ReturnType<typeof client.users.getUserList>>["data"] = [];
  while (out.length < max) {
    const page = await client.users.getUserList({ limit: Math.min(500, max - out.length), offset: out.length, orderBy: "-created_at" });
    out.push(...page.data);
    if (!page.data.length || out.length >= page.totalCount) break;
  }
  return [...new Map(out.map(user => [user.id, user])).values()];
}

async function usageSince(day: string): Promise<UsageRow[]> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Usage unavailable");
  const sql = neon(url);
  return (await sql`SELECT user_id, day, messages, voice_turns, tokens, cost_micro_usd FROM kalki_daily_usage WHERE day >= ${day}`) as UsageRow[];
}

export function stateFor(billing: Billing | null, now: number): { plan: Plan; state: UserState } {
  return classifyAdminUserState(billing, now);
}

/** Monthly recurring revenue: active, renewing subscriptions only, a yearly plan counted as 1/12. */
export function monthlyValue(billing: Billing, currency: Currency): number {
  const price = PRICES[currency][billing.plan][billing.period];
  return billing.period === "yearly" ? price / 12 : price;
}

/** The account directory needs no payment-provider requests or order reconciliation. */
export async function loadUserMetrics(now = Date.now()) {
  const days30 = lastDays(30, now);
  const problems: string[] = [];
  const available = { users: true, activity: true };
  function unavailable<T>(source: keyof typeof available, fallback: T) {
    available[source] = false;
    problems.push("Unavailable — " + source + ". Reports may be incomplete.");
    return fallback;
  }
  const [clerkUsers, usage] = await Promise.all([
    allClerkUsers().catch(() => unavailable("users", [])),
    usageSince(days30[0]).then(rows => usageReport(days30, rows)).catch(() => unavailable("activity", usageReport(days30, []))),
  ]);
  const { perUser } = usage;
  if (clerkUsers.length >= 5000) problems.push("Account report reached 5,000 records. Totals and plan mix may be partial.");
  const users: AdminUser[] = clerkUsers.map((u) => {
    const billing = cleanBilling((u.privateMetadata as Record<string, unknown>)?.kalkiBilling);
    const { plan, state } = stateFor(billing, now);
    const email = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "";
    const use = perUser.get(u.id);
    return {
      id: u.id,
      email,
      name: accountName((u.privateMetadata?.kalki as { name?: unknown } | undefined)?.name, [u.firstName, u.lastName].filter(Boolean).join(" "), u.username, email.split("@")[0]),
      createdAt: u.createdAt,
      lastSignInAt: u.lastSignInAt ?? 0,
      lastActiveDay: use?.last ?? "",
      plan,
      state,
      billing,
      messages30: use?.messages ?? 0,
      voice30: use?.voice ?? 0,
    };
  });

  const signups = new Map<string, number>();
  for (const u of users) {
    const d = isoDay(u.createdAt);
    signups.set(d, (signups.get(d) ?? 0) + 1);
  }
  const usersTotalByDay = days30.map((day) => {
    const end = Date.parse(`${day}T23:59:59.999Z`);
    return { day, value: users.filter((u) => u.createdAt <= end).length };
  });
  const buckets: Array<[string, (n: number) => boolean]> = [
    ["None", (n) => n === 0], ["1-10", (n) => n >= 1 && n <= 10], ["11-50", (n) => n > 10 && n <= 50],
    ["51-200", (n) => n > 50 && n <= 200], ["200+", (n) => n > 200],
  ];
  return {
    available, problems, users, usage, signups, usersTotalByDay,
    signupsByDay: days30.map(day => ({ day, value: signups.get(day) ?? 0 })),
    planMix: {
      free: users.filter((u) => u.plan === "free").length,
      pro: users.filter((u) => u.plan === "pro").length,
      ultra: users.filter((u) => u.plan === "ultra").length,
    },
    activityBuckets: buckets.map(([label, f]) => ({ label, value: users.filter((u) => f(u.messages30)).length })),
  };
}

export async function loadAdminMetrics(now = Date.now()): Promise<AdminMetrics> {
  const problems: string[] = [];
  const days30 = lastDays(30, now);
  const cfg = razorpayConfig();

  const available = { users: true, activity: true, payments: true, funnel: true, captures: true, ledger: true, ownership: true };
  function unavailable<K extends keyof typeof available, T>(source: K, fallback: T) {
    if (!available[source]) return fallback;
    available[source] = false;
    problems.push("Unavailable — " + source + ". Reports may be incomplete.");
    return fallback;
  }
  const [accounts, invoices, accountPayments, rawMarketplaceOrders, funnel] = await Promise.all([
    loadUserMetrics(now),
    cfg
      ? listAccountInvoices(cfg).catch(() => unavailable("payments", []))
      : unavailable("payments", []),
    cfg
      ? listAccountPayments(cfg).catch(() => unavailable("captures", [] as RazorpayPaymentEntity[]))
      : unavailable("captures", [] as RazorpayPaymentEntity[]),
    listAllMarketplaceOrders(400, source => unavailable(source, null)).catch(() => {
      unavailable("ownership", null);
      return unavailable("ledger", [] as MarketplaceOrderRecord[]);
    }),
    loadFunnelSummary(days30).catch(() => unavailable("funnel", emptyFunnelSummary(days30))),
  ]);

  const { users, signups, usersTotalByDay, planMix, activityBuckets, usage: { daily, audience } } = accounts;
  problems.push(...accounts.problems);
  Object.assign(available, accounts.available);
  if (invoices.length >= 500 || accountPayments.length >= 200 || rawMarketplaceOrders.length >= 400) {
    problems.push("Payment history reached a loading limit. Revenue covers loaded records only.");
  }

  // Payments, matched to accounts through the subscription id on their billing record.
  const byUserId = new Map(users.map((u) => [u.id, u]));
  const userIdByEmail = new Map(users.filter((u) => u.email).map((u) => [u.email.trim().toLowerCase(), u.id]));
  const bySub = new Map(users.filter((u) => u.billing?.subscriptionId).map((u) => [u.billing!.subscriptionId, u]));
  const payments: AdminPayment[] = invoices.map((inv) => {
    const owner = bySub.get(inv.subscription_id ?? "");
    return {
      ...toPaymentRow(inv),
      currency: invoiceCurrency(inv.currency),
      subscriptionId: inv.subscription_id ?? "",
      userId: owner?.id ?? "",
      email: owner?.email || inv.customer_details?.email || "",
      name: owner?.name || inv.customer_details?.name || "",
    };
  });
  const marketplaceOrders: AdminMarketplaceOrder[] = rawMarketplaceOrders.map((ord) => {
    const owner = byUserId.get(ord.userId);
    return {
      ...ord,
      email: owner?.email || "",
      name: owner?.name || "",
    };
  });

  if (cfg && accountPayments.length > 0) {
    const subPaymentIds = new Set(payments.map((p) => p.paymentId).filter(Boolean));
    const byOrderId = new Map(marketplaceOrders.filter((o) => o.providerOrderId).map((o) => [o.providerOrderId, o]));
    const byPaymentId = new Map(marketplaceOrders.filter((o) => o.providerPaymentId).map((o) => [o.providerPaymentId, o]));
    let lookups = 0;

    for (const p of accountPayments) {
      if (subPaymentIds.has(p.id)) continue;
      if (!isCapturedOneTimePayment({ status: p.status, invoiceId: p.invoice_id, refundStatus: p.refund_status })) continue;

      const matched = byPaymentId.get(p.id) ?? (p.order_id ? byOrderId.get(p.order_id) : undefined);
      if (matched) {
        if ((matched.status === "pending" || matched.status === "cancelled") && lookups < 25) {
          lookups += 1;
          const rec = await reconcileCapturedRazorpayPayment(cfg, p, { userIdByEmail }).catch(() => null);
          if (rec) {
            matched.status = rec.status;
            matched.providerPaymentId = rec.providerPaymentId || p.id;
            matched.paidAt = rec.paidAt ?? matched.paidAt;
          }
        } else if (!matched.providerPaymentId) {
          matched.providerPaymentId = p.id;
        }
        continue;
      }

      if (lookups < 25) {
        lookups += 1;
        const rec = await reconcileCapturedRazorpayPayment(cfg, p, { userIdByEmail }).catch(() => null);
        if (rec) {
          const owner = rec.userId ? byUserId.get(rec.userId) : undefined;
          const entry: AdminMarketplaceOrder = {
            ...rec,
            email: owner?.email || p.email || "",
            name: owner?.name || "",
          };
          marketplaceOrders.push(entry);
          if (entry.providerOrderId) byOrderId.set(entry.providerOrderId, entry);
          if (entry.providerPaymentId) byPaymentId.set(entry.providerPaymentId, entry);
        }
      }
    }
    marketplaceOrders.sort((a, b) => (b.paidAt ?? b.createdAt) - (a.paidAt ?? a.createdAt));
  }
  if (cfg) {
    await expireMarketplaceOrders(cfg, marketplaceOrders, now).catch(() => {
      problems.push("Some unpaid checkouts could not be verified. They will be checked again on refresh.");
    });
  }
  const subCurrency = buildSubCurrencyMap(payments, accountPayments);
  const resolvedSubs = new Map<string, Currency>();
  if (cfg) {
    const missingSubIds = [...new Set(
      users
        .filter((u) => u.state === "paid" && u.billing && !resolveSubscriptionCurrency(u.billing, subCurrency))
        .map((u) => u.billing!.subscriptionId)
        .filter((id) => /^sub_[A-Za-z0-9]+$/.test(id)),
    )].slice(0, 20);
    if (missingSubIds.length > 0) {
      await Promise.all(
        missingSubIds.map(async (subId) => {
          const sub = await fetchSubscription(cfg, subId).catch(() => null);
          if (!sub) return;
          const planMeta = sub.plan_id ? cfg.planIds[sub.plan_id] : undefined;
          if (planMeta?.currency) {
            resolvedSubs.set(subId, planMeta.currency);
            return;
          }
          const notes = sub.notes && !Array.isArray(sub.notes) ? sub.notes : null;
          const noteCur = String((notes as Record<string, unknown> | null)?.kalki_currency || "").trim().toUpperCase();
          if (isCurrency(noteCur)) {
            resolvedSubs.set(subId, noteCur);
            return;
          }
          const subInvoices = await listInvoices(cfg, subId).catch(() => []);
          for (const inv of subInvoices) {
            const invCur = invoiceCurrency(inv.currency);
            if (isCurrency(invCur)) {
              resolvedSubs.set(subId, invCur);
              return;
            }
          }
          const planCur = sub.plan_id ? await fetchPlanCurrency(cfg, sub.plan_id) : null;
          if (planCur) resolvedSubs.set(subId, planCur);
        }),
      );
    }
  }
  let unknownCurrency = 0;

  const mrr: Record<Currency, number> = { INR: 0, USD: 0 };
  for (const u of users) {
    if (u.state === "paid" && u.billing) {
      const cur = resolveSubscriptionCurrency(u.billing, subCurrency, resolvedSubs);
      if (!cur) { unknownCurrency++; continue; }
      mrr[cur] += monthlyValue(u.billing, cur);
    }
  }
  if (unknownCurrency && available.payments) {
    problems.push(`Recurring revenue excludes ${unknownCurrency} renewing ${unknownCurrency === 1 ? "plan" : "plans"} without a matched currency.`);
  }
  const revenue: AdminMetrics["revenue"] = { INR: { allTime: 0, last30: 0 }, USD: { allTime: 0, last30: 0 } };
  const marketplaceRevenue: Record<Currency, { allTime: number; last30: number }> = { INR: { allTime: 0, last30: 0 }, USD: { allTime: 0, last30: 0 } };
  const revenueMonth = new Map<string, number>();
  const paidMonth = new Map<string, number>();
  for (const p of payments) {
    if (p.status !== "paid") continue;
    if (p.paidAt) paidMonth.set(isoDay(p.paidAt).slice(0, 7), (paidMonth.get(isoDay(p.paidAt).slice(0, 7)) ?? 0) + 1);
    if (p.currency !== "USD" && p.currency !== "INR") {
      if (!problems.includes("Other currencies excluded from revenue.")) problems.push("Other currencies excluded from revenue.");
      continue;
    }
    const cur = p.currency;
    revenue[cur].allTime += p.amount;
    if (p.paidAt && p.paidAt >= now - 30 * DAY_MS) revenue[cur].last30 += p.amount;
    if (cur === "INR" && p.paidAt) {
      const m = isoDay(p.paidAt).slice(0, 7);
      revenueMonth.set(m, (revenueMonth.get(m) ?? 0) + p.amount);
    }
  }
  let mkPaidOrders = 0;
  let mkFreeClaims = 0;
  let mkPending = 0;
  let mkCancelled = 0;
  let mkRefunded = 0;
  for (const o of marketplaceOrders) {
    if (o.status === "pending") { mkPending += 1; continue; }
    if (o.status === "cancelled") { mkCancelled += 1; continue; }
    if (o.status === "refunded") { mkRefunded += 1; continue; }
    if (o.status !== "paid") continue;
    if (o.provider === "free" || o.amount <= 0) { mkFreeClaims += 1; continue; }
    mkPaidOrders += 1;
    const paidAt = o.paidAt ?? o.createdAt;
    const ym = isoDay(paidAt).slice(0, 7);
    paidMonth.set(ym, (paidMonth.get(ym) ?? 0) + 1);
    if (o.currency !== "USD" && o.currency !== "INR") {
      if (!problems.includes("Other currencies excluded from revenue.")) problems.push("Other currencies excluded from revenue.");
      continue;
    }
    const cur = o.currency;
    marketplaceRevenue[cur].allTime += o.amount;
    revenue[cur].allTime += o.amount;
    if (paidAt >= now - 30 * DAY_MS) {
      marketplaceRevenue[cur].last30 += o.amount;
      revenue[cur].last30 += o.amount;
    }
    if (cur === "INR") revenueMonth.set(ym, (revenueMonth.get(ym) ?? 0) + o.amount);
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - (11 - i));
    return d.toISOString().slice(0, 7);
  });

  const paid = users.filter((u) => u.state === "paid" || u.state === "cancelling");
  const outcomes: Array<[string, string]> = [["Paid", "paid"], ["Due", "pending"], ["Failed", "failed"], ["Other", "other"]];

  return {
    generatedAt: now,
    usage: { daily, audience },
    unknownCurrency,
    available,
    totals: {
      users: users.length,
      newUsers7: days30.slice(-7).reduce((sum, day) => sum + (signups.get(day) ?? 0), 0),
      newUsers30: days30.reduce((sum, day) => sum + (signups.get(day) ?? 0), 0),
      active1: daily.at(-1)?.active ?? 0,
      active7: audience[7].active,
      active30: audience[30].active,
      paid: paid.length,
      pro: paid.filter((u) => u.plan === "pro").length,
      ultra: paid.filter((u) => u.plan === "ultra").length,
      cancelling: users.filter((u) => u.state === "cancelling").length,
      trial: users.filter((u) => u.state === "trial").length,
      gifted: users.filter((u) => u.state === "gift").length,
      lapsed: users.filter((u) => u.state === "lapsed").length,
      conversionPct: users.length ? Math.round((paid.length / users.length) * 1000) / 10 : 0,
    },
    mrr,
    revenue,
    signupsByDay: days30.map((day) => ({ day, value: signups.get(day) ?? 0 })),
    activeByDay: daily.map(({ day, active }) => ({ day, value: active })),
    messagesByDay: daily.map(({ day, messages }) => ({ day, value: messages })),
    revenueByMonthINR: months.map((day) => ({ day, value: Math.round(revenueMonth.get(day) ?? 0) })),
    voiceByDay: daily.map(({ day, voice }) => ({ day, value: voice })),
    usersTotalByDay,
    paymentsByMonth: months.map((day) => ({ day, value: paidMonth.get(day) ?? 0 })),
    planMix,
    activityBuckets,
    paymentOutcomes: outcomes.map(([label, st]) => ({ label, value: payments.filter((p) => p.status === st).length })).filter((o) => o.value > 0 || o.label === "Paid"),
    users,
    payments,
    marketplaceOrders,
    marketplaceTotals: {
      paidOrders: mkPaidOrders,
      freeClaims: mkFreeClaims,
      pending: mkPending,
      cancelled: mkCancelled,
      refunded: mkRefunded,
      revenue: marketplaceRevenue,
    },
    funnel,
    indexNowConfigured: Boolean(indexNowKey()),
    problems,
  };
}
