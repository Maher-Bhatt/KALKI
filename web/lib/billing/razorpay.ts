import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { forgetPlan } from "@/lib/plans";
import {
  cleanBilling, isCurrency, isPaidPlan, isPeriod, PAID_PLANS,
  type Billing, type Currency, type PaidPlan, type Period, type PlanIdMap, type RazorpaySubscription,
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

export function createSubscription(cfg: RazorpayConfig, userId: string, plan: PaidPlan, period: Period, currency: Currency) {
  const planId = planIdFor(cfg, plan, period, currency);
  if (!planId) throw new Error(`No Razorpay plan is set up for ${plan} ${period} in ${currency}.`);
  return call<RazorpaySubscription & { short_url?: string }>(cfg, "POST", "/subscriptions", {
    plan_id: planId,
    total_count: period === "monthly" ? 120 : 10,
    customer_notify: 1,
    notes: { kalki_user: userId, kalki_plan: plan, kalki_period: period, kalki_currency: currency },
  });
}

export function fetchSubscription(cfg: RazorpayConfig, id: string) {
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) throw new Error("Not a subscription id.");
  return call<RazorpaySubscription>(cfg, "GET", `/subscriptions/${id}`);
}

/** Cancel at the end of the paid period: the plan stays until then. */
export function cancelSubscription(cfg: RazorpayConfig, id: string) {
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) throw new Error("Not a subscription id.");
  return call<RazorpaySubscription>(cfg, "POST", `/subscriptions/${id}/cancel`, { cancel_at_cycle_end: 1 });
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

export function parseChoice(body: unknown): { plan: PaidPlan; period: Period; currency: Currency | null } | null {
  const v = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!isPaidPlan(v.plan) || !isPeriod(v.period)) return null;
  return { plan: v.plan, period: v.period, currency: isCurrency(v.currency) ? v.currency : null };
}
