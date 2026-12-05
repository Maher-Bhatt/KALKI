/**
 * KALKI plans and billing rules. Pure: no network, no Clerk, no env reads, so it's unit-tested
 * directly (web/tests/billing.test.ts).
 *
 * Plans: Free, Pro, Ultra. Local features are free for everyone; the plans meter the cloud
 * (AI messages, voice turns, tokens per day). The paid plan lives with the account in Clerk
 * privateMetadata under `kalkiBilling`, written only by this server after a verified payment
 * or webhook. It is separate from the `kalki` profile, which the desktop app writes.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type Plan = "free" | "pro" | "ultra";
export type PaidPlan = Exclude<Plan, "free">;
export type Period = "monthly" | "yearly";

export const PLANS: readonly Plan[] = ["free", "pro", "ultra"];
export const PAID_PLANS: readonly PaidPlan[] = ["pro", "ultra"];

export interface PlanLimits {
  messages: number;
  voice: number;
  tokens: number;
}

/** Daily cloud limits. Each can be overridden per plan with env vars (see lib/plans.ts). */
export const DEFAULT_LIMITS: Record<Plan, PlanLimits> = {
  free: { messages: 40, voice: 20, tokens: 100_000 },
  pro: { messages: 400, voice: 200, tokens: 1_000_000 },
  ultra: { messages: 1_500, voice: 800, tokens: 4_000_000 },
};

export type Currency = "INR" | "USD";
export const isCurrency = (v: unknown): v is Currency => v === "INR" || v === "USD";

/**
 * Prices by currency. India pays in rupees (UPI or cards; the shown price is the full charge); everyone else pays in
 * US dollars by card. Every plan has the same features everywhere; only the price differs.
 * Yearly is about two months free.
 */
export const PRICES: Record<Currency, Record<PaidPlan, Record<Period, number>>> = {
  INR: { pro: { monthly: 299, yearly: 2_999 }, ultra: { monthly: 799, yearly: 7_999 } },
  USD: { pro: { monthly: 6.99, yearly: 69.99 }, ultra: { monthly: 24.99, yearly: 249.99 } },
};

/** Rupees for India, dollars for everyone else (country from the visitor's IP, set by Vercel). */
export function currencyFor(country: string | null | undefined): Currency {
  return !country || country.toUpperCase() === "IN" ? "INR" : "USD";
}

/**
 * What each plan includes. Only what the server or the app actually enforces goes here (v2.1
 * audit: "screen understanding", "sync" and "best models first" were listed as Pro/Ultra extras
 * but every plan had them, so they were removed). Free users still get screen understanding,
 * research and sync, within their daily limits.
 */
export const PLAN_COPY: Record<Plan, { name: string; tagline: string; features: string[] }> = {
  free: {
    name: "Free",
    tagline: "Everything on your PC, plus a daily taste of the cloud.",
    features: [
      "Notch, Bolt, music control, timers, screen time and Shield",
      "Offline voice commands in English, Hinglish and Hindi",
      "40 AI messages and 20 voice turns a day",
      "Screen understanding, research and sync within those limits",
      "KALKI's signature neural voice",
    ],
  },
  pro: {
    name: "Pro",
    tagline: "For everyday use.",
    features: [
      "400 AI messages and 200 voice turns a day, ten times Free",
      "1 million AI tokens a day for long chats and research",
      "Every premium neural voice",
      "Everything in Free",
    ],
  },
  ultra: {
    name: "Ultra",
    tagline: "For people who live in KALKI all day.",
    features: [
      "1,500 AI messages and 800 voice turns a day",
      "4 million AI tokens a day",
      "Everything in Pro",
    ],
  },
};

export const isPaidPlan = (v: unknown): v is PaidPlan => v === "pro" || v === "ultra";
export const isPeriod = (v: unknown): v is Period => v === "monthly" || v === "yearly";

export type BillingStatus = "active" | "pending" | "cancelled" | "halted";

export interface Billing {
  plan: PaidPlan;
  period: Period;
  status: BillingStatus;
  /** Paid through this time (ms since epoch). */
  until: number;
  provider: "razorpay" | "manual";
  subscriptionId: string;
  /** Time of the newest event applied (ms), so an older, replayed or out-of-order event can't win. */
  eventAt: number;
}

/** A failed renewal keeps the plan this long past the paid-through time while the card is retried. */
export const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

const STATUSES = new Set<BillingStatus>(["active", "pending", "cancelled", "halted"]);

/** Accept only a well-formed record; anything else is "no paid plan". */
export function cleanBilling(value: unknown): Billing | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!isPaidPlan(v.plan) || !isPeriod(v.period) || !STATUSES.has(v.status as BillingStatus)) return null;
  if (typeof v.until !== "number" || !Number.isFinite(v.until)) return null;
  if (v.provider !== "razorpay" && v.provider !== "manual") return null;
  return {
    plan: v.plan,
    period: v.period,
    status: v.status as BillingStatus,
    until: v.until,
    provider: v.provider,
    subscriptionId: typeof v.subscriptionId === "string" ? v.subscriptionId.slice(0, 64) : "",
    eventAt: typeof v.eventAt === "number" && Number.isFinite(v.eventAt) ? v.eventAt : 0,
  };
}

/** The plan the account gets right now. */
export function effectivePlan(billing: Billing | null, now = Date.now()): Plan {
  if (!billing) return "free";
  if (billing.status === "halted") return "free";
  const end = billing.status === "cancelled" ? billing.until : billing.until + GRACE_MS;
  return now < end ? billing.plan : "free";
}

function safeEqualHex(expected: string, given: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(given || ""), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Razorpay webhook: HMAC-SHA256 of the raw body with the webhook secret, hex. */
export function verifyRazorpayWebhook(rawBody: string, signature: string | null, secret: string): boolean {
  if (!secret || !signature) return false;
  return safeEqualHex(createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}

/** Razorpay Checkout result for a subscription: HMAC of "payment_id|subscription_id" with the key secret. */
export function verifyRazorpayCheckout(paymentId: string, subscriptionId: string, signature: string, keySecret: string): boolean {
  if (!keySecret || !paymentId || !subscriptionId || !signature) return false;
  return safeEqualHex(createHmac("sha256", keySecret).update(`${paymentId}|${subscriptionId}`).digest("hex"), signature);
}

/** The subscription fields KALKI reads (from a webhook payload or GET /v1/subscriptions/:id). */
export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  status: string;
  current_end?: number | null;
  ended_at?: number | null;
  notes?: Record<string, unknown> | unknown[] | null;
}

export type PlanIdMap = Record<string, { plan: PaidPlan; period: Period; currency: Currency }>;

/** The KALKI user a subscription belongs to, from the notes set when it was created. */
export function subscriptionOwner(sub: RazorpaySubscription): string {
  const notes = sub.notes && !Array.isArray(sub.notes) ? sub.notes : {};
  const id = (notes as Record<string, unknown>).kalki_user;
  return typeof id === "string" && /^user_[A-Za-z0-9]+$/.test(id) ? id : "";
}

/**
 * Apply a subscription's state to the stored billing. Returns the new record, or `current`
 * unchanged when the event is older than what's stored, or for a plan KALKI doesn't sell.
 */
export function applySubscription(
  current: Billing | null,
  sub: RazorpaySubscription,
  planIds: PlanIdMap,
  eventAt: number,
  now = Date.now(),
): Billing | null {
  const meta = planIds[sub.plan_id];
  if (!meta) return current;
  const sameSub = current?.subscriptionId === sub.id;
  if (current && sameSub && eventAt < current.eventAt) return current;
  const periodEnd = sub.current_end ? sub.current_end * 1000 : 0;
  let status: BillingStatus;
  let until = Math.max(periodEnd, sameSub ? current!.until : 0);
  switch (sub.status) {
    case "active":
    case "authenticated":
      status = "active";
      break;
    case "pending":
      status = "pending";
      break;
    case "cancelled":
    case "completed":
    case "expired":
      status = "cancelled";
      break;
    case "halted":
    case "paused":
      status = "halted";
      until = Math.min(until, now);
      break;
    default:
      return current;
  }
  // An authenticated-but-not-yet-charged subscription has no period yet: nothing is unlocked.
  if (status === "active" && until <= now) return current;
  // A new subscription doesn't replace a different one that's still paid for, unless it's being bought now.
  if (current && !sameSub && status !== "active" && effectivePlan(current, now) !== "free") return current;
  return { plan: meta.plan, period: meta.period, status, until, provider: "razorpay", subscriptionId: sub.id, eventAt };
}
