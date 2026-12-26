import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { forgetPlan } from "@/lib/plans";
import {
  buildSubscriptionSummary, cleanBilling, currencyForRequest, isPaidPlan, isPeriod, PAID_PLANS, resolveCountryCode,
  type Billing, type Currency, type PaidPlan, type Period, type PlanIdMap,
  type RazorpaySubscription, type SubscriptionSummary,
} from "@/lib/billing/core";

/**
 * Razorpay (India) subscriptions. Configuration, all on Vercel, never in the repo:
 *   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
 *   RAZORPAY_PLAN_PRO_MONTHLY, RAZORPAY_PLAN_PRO_YEARLY, RAZORPAY_PLAN_ULTRA_MONTHLY, RAZORPAY_PLAN_ULTRA_YEARLY
 *     (rupee plan ids from Razorpay Dashboard > Subscriptions > Plans)
 *   the same names ending in _USD for the dollar plans (cards only; needs international payments on)
 * Live keys (rzp_live_...) are refused unless KALKI_BILLING_LIVE=1, so nothing charges real
 * money until the owner switches it on.
 */
const API = "https://api.razorpay.com/v1";

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  planIds: PlanIdMap;
  live: boolean;
}

export function razorpayConfig(): RazorpayConfig | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (!keyId || !keySecret) return null;
  const live = keyId.startsWith("rzp_live_");
  if (live && process.env.KALKI_BILLING_LIVE !== "1") return null;
  const planIds: PlanIdMap = {};
  for (const plan of PAID_PLANS) {
    for (const period of ["monthly", "yearly"] as const) {
      for (const currency of ["INR", "USD"] as const) {
        const suffix = currency === "USD" ? "_USD" : "";
        const id = (process.env[`RAZORPAY_PLAN_${plan.toUpperCase()}_${period.toUpperCase()}${suffix}`] || "").trim();
        if (id) planIds[id] = { plan, period, currency };
      }
    }
  }
  return { keyId, keySecret, webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim(), planIds, live };
}

export function planIdFor(cfg: RazorpayConfig, plan: PaidPlan, period: Period, currency: Currency): string {
  return Object.entries(cfg.planIds).find(([, m]) => m.plan === plan && m.period === period && m.currency === currency)?.[0] ?? "";
}

/** Resolve visitor country & currency strictly from trusted Vercel edge headers (never client body). */
export function requestGeo(h: Headers): { country: string | null; currency: Currency } {
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  const raw = h.get("x-vercel-ip-country") ?? (!isProd ? process.env.KALKI_DEV_COUNTRY : undefined);
  const country = resolveCountryCode(raw);
  return { country, currency: currencyForRequest(country, { failClosedToUsd: isProd }) };
}

/** Which currencies can be bought right now (a currency is open once all four of its plans exist). */
export function openCurrencies(cfg: RazorpayConfig | null): Currency[] {
  if (!cfg) return [];
  return (["INR", "USD"] as const).filter((c) => Object.values(cfg.planIds).filter((m) => m.currency === c).length === 4);
}

async function call<T>(cfg: RazorpayConfig, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay answered ${res.status}.`);
  return data;
}

export function createSubscription(
  cfg: RazorpayConfig,
  userId: string,
  plan: PaidPlan,
  period: Period,
  currency: Currency,
  country?: string | null,
  expireBy?: number,
) {
  const planId = planIdFor(cfg, plan, period, currency);
  if (!planId) throw new Error(`No Razorpay plan is set up for ${plan} ${period} in ${currency}.`);
  return call<RazorpaySubscription & { short_url?: string }>(cfg, "POST", "/subscriptions", {
    plan_id: planId,
    total_count: period === "monthly" ? 120 : 10,
    customer_notify: 1,
    ...(expireBy ? { expire_by: expireBy } : {}),
    notes: {
      kalki_user: userId,
      kalki_plan: plan,
      kalki_period: period,
      kalki_currency: currency,
      kalki_country: country || "UNKNOWN",
    },
  });
}

export function fetchSubscription(cfg: RazorpayConfig, id: string) {
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) throw new Error("Not a subscription id.");
  return call<RazorpaySubscription>(cfg, "GET", `/subscriptions/${id}`);
}

export async function fetchPlanCurrency(cfg: RazorpayConfig, planId: string): Promise<Currency | null> {
  if (!/^plan_[A-Za-z0-9]+$/.test(planId)) return null;
  const plan = await call<{ item?: { currency?: string | null } }>(cfg, "GET", `/plans/${planId}`).catch(() => null);
  const code = String(plan?.item?.currency || "").trim().toUpperCase();
  return code === "INR" || code === "USD" ? code : null;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  amount_paid?: number;
  currency: string;
  receipt?: string | null;
  status: "created" | "attempted" | "paid" | string;
  notes?: Record<string, string> | null;
  created_at?: number;
}

export interface RazorpayPaymentEntity {
  id: string;
  order_id?: string | null;
  invoice_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  method?: string | null;
  description?: string | null;
  email?: string | null;
  contact?: string | null;
  refund_status?: string | null;
  notes?: Record<string, string> | null;
  created_at?: number | null;
}

export function createRazorpayOrder(
  cfg: RazorpayConfig,
  params: {
    amountSmallest: number;
    currency: Currency;
    receipt: string;
    notes: Record<string, string>;
  },
) {
  return call<RazorpayOrder>(cfg, "POST", "/orders", {
    amount: params.amountSmallest,
    currency: params.currency,
    receipt: params.receipt.slice(0, 40),
    notes: params.notes,
  });
}

export function fetchRazorpayOrder(cfg: RazorpayConfig, orderId: string) {
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) throw new Error("Not an order id.");
  return call<RazorpayOrder>(cfg, "GET", `/orders/${orderId}`);
}

export async function fetchRazorpayOrderPayments(cfg: RazorpayConfig, orderId: string): Promise<RazorpayPaymentEntity[]> {
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) return [];
  const data = await call<{ items?: RazorpayPaymentEntity[] }>(cfg, "GET", `/orders/${orderId}/payments`);
  return data.items ?? [];
}

export function fetchRazorpayPayment(cfg: RazorpayConfig, paymentId: string) {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Error("Not a payment id.");
  return call<RazorpayPaymentEntity>(cfg, "GET", `/payments/${paymentId}`);
}

/** Recent merchant payments, newest first (admin/reconciliation use). Up to `max`. */
export async function listAccountPayments(cfg: RazorpayConfig, max = 200): Promise<RazorpayPaymentEntity[]> {
  const out: RazorpayPaymentEntity[] = [];
  for (let skip = 0; skip < max; skip += 100) {
    const data = await call<{ items?: RazorpayPaymentEntity[] }>(cfg, "GET", `/payments?count=100&skip=${skip}`);
    const items = data.items ?? [];
    out.push(...items);
    if (items.length < 100) break;
  }
  return out.sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
}

export function refundRazorpayPayment(cfg: RazorpayConfig, paymentId: string, amountSmallest?: number) {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Error("Not a payment id.");
  return call<{ id: string; status: string }>(cfg, "POST", `/payments/${paymentId}/refund`, {
    ...(typeof amountSmallest === "number" && amountSmallest > 0 ? { amount: amountSmallest } : {}),
  });
}

/** Cancel at the end of the paid period: the plan stays until then. */
export function cancelSubscription(cfg: RazorpayConfig, id: string) {
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) throw new Error("Not a subscription id.");
  return call<RazorpaySubscription>(cfg, "POST", `/subscriptions/${id}/cancel`, { cancel_at_cycle_end: 1 });
}

/** A Razorpay invoice, as far as KALKI reads it (amounts in the smallest unit: paise or cents). */
export interface RazorpayInvoice {
  id: string;
  subscription_id?: string | null;
  payment_id?: string | null;
  status: string;
  amount: number;
  amount_paid?: number;
  currency: string;
  date?: number | null;
  paid_at?: number | null;
  billing_start?: number | null;
  billing_end?: number | null;
  customer_details?: { name?: string | null; email?: string | null } | null;
}

/** One payment row as the account page shows it. Nothing here is secret. */
export interface PaymentRow {
  id: string;
  status: "paid" | "failed" | "pending" | "other";
  amount: number;
  currency: string;
  paidAt: number | null;
  periodStart: number | null;
  periodEnd: number | null;
  paymentId: string;
}

export function toPaymentRow(inv: RazorpayInvoice): PaymentRow {
  const s = inv.status === "paid" ? "paid" : inv.status === "expired" || inv.status === "cancelled" ? "failed" : inv.status === "issued" ? "pending" : "other";
  return {
    id: inv.id,
    status: s,
    amount: (inv.amount_paid || inv.amount || 0) / 100,
    currency: (inv.currency || "INR").toUpperCase(),
    paidAt: inv.paid_at ? inv.paid_at * 1000 : null,
    periodStart: inv.billing_start ? inv.billing_start * 1000 : null,
    periodEnd: inv.billing_end ? inv.billing_end * 1000 : null,
    paymentId: inv.payment_id || "",
  };
}

/** Every invoice of one subscription (newest first). The caller passes the account's own id. */
export async function listInvoices(cfg: RazorpayConfig, subscriptionId: string): Promise<RazorpayInvoice[]> {
  if (!/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) return [];
  const data = await call<{ items?: RazorpayInvoice[] }>(cfg, "GET", `/invoices?subscription_id=${subscriptionId}&count=100`);
  return (data.items ?? []).sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
}

/** One invoice, only if it belongs to the given subscription (so nobody can open someone else's). */
export async function invoiceFor(cfg: RazorpayConfig, subscriptionId: string, invoiceId: string): Promise<RazorpayInvoice | null> {
  if (!/^inv_[A-Za-z0-9]+$/.test(invoiceId) || !/^sub_[A-Za-z0-9]+$/.test(subscriptionId)) return null;
  const inv = await call<RazorpayInvoice>(cfg, "GET", `/invoices/${invoiceId}`).catch(() => null);
  return inv && inv.subscription_id === subscriptionId ? inv : null;
}

export async function readBilling(userId: string): Promise<Billing | null> {
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  return cleanBilling((user.privateMetadata as Record<string, unknown>)?.kalkiBilling);
}

/** Store the billing record with the account (merged into privateMetadata; other keys kept). */
export async function writeBilling(userId: string, billing: Billing | null): Promise<void> {
  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, { privateMetadata: { kalkiBilling: billing } });
  forgetPlan(userId);
}

/** Plan and period from the page. The currency is never taken from the page (see subscribe). */
export function parseChoice(body: unknown): { plan: PaidPlan; period: Period } | null {
  const v = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  return isPaidPlan(v.plan) && isPeriod(v.period) ? { plan: v.plan, period: v.period } : null;
}

/** Every subscription invoice on the merchant account, newest first (admin only). Up to `max`. */
export async function listAccountInvoices(cfg: RazorpayConfig, max = 500): Promise<RazorpayInvoice[]> {
  const out: RazorpayInvoice[] = [];
  for (let skip = 0; skip < max; skip += 100) {
    const data = await call<{ items?: RazorpayInvoice[] }>(cfg, "GET", `/invoices?count=100&skip=${skip}`);
    const items = data.items ?? [];
    out.push(...items.filter((i) => i.subscription_id));
    if (items.length < 100) break;
  }
  return out.sort((a, b) => (b.date ?? 0) - (a.date ?? 0));
}

/** One invoice by id, with no ownership check: for the admin console only. */
export async function invoiceById(cfg: RazorpayConfig, invoiceId: string): Promise<RazorpayInvoice | null> {
  if (!/^inv_[A-Za-z0-9]+$/.test(invoiceId)) return null;
  return call<RazorpayInvoice>(cfg, "GET", `/invoices/${invoiceId}`).catch(() => null);
}

const summaryCache = new Map<string, { at: number; data: SubscriptionSummary }>();
const SUMMARY_TTL_MS = 60_000;

/**
 * Resolve full subscription details (months paid, start/renewal dates, pricing, recent payments)
 * with a 60s cache and safe fallback to the Clerk billing record if Razorpay is unreachable.
 */
export async function fetchSubscriptionSummary(billing: Billing | null): Promise<SubscriptionSummary | null> {
  if (!billing) return null;
  if (billing.provider !== "razorpay" || !billing.subscriptionId) {
    return buildSubscriptionSummary(billing);
  }
  const cacheKey = `${billing.subscriptionId}:${billing.eventAt}:${billing.status}:${billing.until}`;
  const hit = summaryCache.get(cacheKey);
  if (hit && Date.now() - hit.at < SUMMARY_TTL_MS) return hit.data;

  const cfg = razorpayConfig();
  if (!cfg) return buildSubscriptionSummary(billing);

  const [sub, invoices] = await Promise.all([
    fetchSubscription(cfg, billing.subscriptionId).catch(() => null),
    listInvoices(cfg, billing.subscriptionId).catch(() => []),
  ]);
  const planMeta = sub?.plan_id ? cfg.planIds[sub.plan_id] : undefined;
  const subStartMs = sub?.start_at ? sub.start_at * 1000 : sub?.created_at ? sub.created_at * 1000 : null;
  const summary = buildSubscriptionSummary(billing, {
    paidCount: sub?.paid_count ?? null,
    totalCount: sub?.total_count ?? null,
    startedAt: subStartMs,
    currentStart: sub?.current_start ? sub.current_start * 1000 : null,
    chargeAt: sub?.charge_at ? sub.charge_at * 1000 : null,
    currency: planMeta?.currency ?? billing.currency ?? null,
    invoices: invoices.map(toPaymentRow),
  })!;
  summaryCache.set(cacheKey, { at: Date.now(), data: summary });
  if (summaryCache.size > 1000) summaryCache.delete(summaryCache.keys().next().value as string);
  return summary;
}
