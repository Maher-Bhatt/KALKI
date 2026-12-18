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
  costMicroUsd: number;
}

/** Daily cloud limits. Each can be overridden per plan with env vars (see lib/plans.ts). */
export const DEFAULT_LIMITS: Record<Plan, PlanLimits> = {
  free: { messages: 20, voice: 10, tokens: 40_000, costMicroUsd: 5_000 },
  pro: { messages: 150, voice: 60, tokens: 350_000, costMicroUsd: 100_000 },
  ultra: { messages: 500, voice: 200, tokens: 1_200_000, costMicroUsd: 350_000 },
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

/** Validate an ISO-3166-1 alpha-2 country code from an edge header (rejects unknown/Tor codes XX, T1). */
export function resolveCountryCode(country: string | null | undefined): string | null {
  const code = String(country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") return null;
  return code;
}

/** Rupees for India, dollars for everyone else (country from the visitor's IP, set by Vercel). */
export function currencyFor(country: string | null | undefined): Currency {
  return !country || country.toUpperCase() === "IN" ? "INR" : "USD";
}

/**
 * Server-side currency resolution for HTTP requests.
 * When `failClosedToUsd` is true (production), missing or unknown country codes resolve to USD
 * so stripped/missing geo headers never fall back to the discounted INR rate.
 */
export function currencyForRequest(
  country: string | null | undefined,
  { failClosedToUsd = false }: { failClosedToUsd?: boolean } = {},
): Currency {
  const code = resolveCountryCode(country);
  if (!code) return failClosedToUsd ? "USD" : "INR";
  return code === "IN" ? "INR" : "USD";
}

/**
 * What each plan includes. Only what the server or the app actually enforces goes here (v2.1
 * audit: "screen understanding", "sync" and "best models first" were listed as Pro/Ultra extras
 * but every plan had them, so they were removed). Free users still get screen understanding,
 * research and sync, within their daily limits. Pets, palettes and scenes are enforced by the app's
 * main process (desktop/src/shared/pets.ts, theme.ts) and listed the same way on its Plan page.
 */
export const PLAN_COPY: Record<Plan, { name: string; tagline: string; features: string[] }> = {
  free: {
    name: "Free",
    tagline: "Everything on your PC, plus a daily taste of the cloud.",
    features: [
      "Notch, Bolt, music control, timers, screen time and Shield",
      "Offline voice commands in English, Hinglish and Hindi",
      `${DEFAULT_LIMITS.free.messages} AI messages and ${DEFAULT_LIMITS.free.voice} cloud voice turns a day`,
      "Screen understanding, research and sync within those limits",
      "The Campfire Night scene and all 15 palettes, including Rose Quartz",
      "Local speech with Piper or Windows voices",
    ],
  },
  pro: {
    name: "Pro",
    tagline: "For everyday use.",
    features: [
      `${DEFAULT_LIMITS.pro.messages} AI messages and ${DEFAULT_LIMITS.pro.voice} cloud voice turns a day`,
      `${DEFAULT_LIMITS.pro.tokens.toLocaleString("en-US")} AI tokens a day for long chats and research`,
      "Hosted English voice",
      "Up to 3 pets: Bolt, Cat and Dog",
      "15 palettes and 5 live scenes, including Pookie Pink and Midnight Rain",
      "Everything in Free",
    ],
  },
  ultra: {
    name: "Ultra",
    tagline: "For people who live in KALKI all day.",
    features: [
      `${DEFAULT_LIMITS.ultra.messages} AI messages and ${DEFAULT_LIMITS.ultra.voice} cloud voice turns a day`,
      `${DEFAULT_LIMITS.ultra.tokens.toLocaleString("en-US")} AI tokens a day`,
      "All 6 pets: adds Fox, Bunny and Panda",
      "All 15 palettes and all 12 live scenes",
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
  provider: "razorpay" | "manual" | "trial";
  subscriptionId: string;
  /** Time of the newest event applied (ms), so an older, replayed or out-of-order event can't win. */
  eventAt: number;
  /** First verified activation timestamp (ms since epoch), when recorded. */
  startedAt?: number;
  /** Total paid cycles observed on the subscription, when recorded. */
  cyclesPaid?: number;
  /** Plan currency (INR or USD), when recorded. */
  currency?: Currency;
}

export interface SubscriptionPaymentSummary {
  id: string;
  status: "paid" | "failed" | "pending" | "other";
  amount: number;
  currency: string;
  paidAt: number | null;
  periodStart: number | null;
  periodEnd: number | null;
  paymentId: string;
}

export interface SubscriptionSummary {
  plan: PaidPlan;
  period: Period;
  status: BillingStatus;
  provider: "razorpay" | "manual" | "trial";
  subscriptionId: string;
  until: number;
  startedAt: number | null;
  currentPeriodStart: number | null;
  chargeAt: number | null;
  paidCycles: number;
  monthsPaid: number;
  totalCycles: number | null;
  currency: Currency;
  planAmount: number;
  totalPaid: number;
  payments: SubscriptionPaymentSummary[];
}

/** A failed renewal keeps the plan this long past the paid-through time while the card is retried. */
export const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

/** Length of the automatic one-time Ultra trial for new or un-claimed free accounts. */
export const TRIAL_DAYS = 3;
export const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;

export const isTrial = (b: Billing | null | undefined): boolean => b?.provider === "trial";

/**
 * First 100 paid subscribers unlock Founders Circle + a 1-on-1 online meet with founder Maher Bhatt.
 */
export const FOUNDERS_CLUB_LIMIT = 100;

export function sanitizeMeetUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > 300) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function isEligibleForAutoTrial(opts: {
  billing: Billing | null;
  hasTrialRow: boolean;
  hasPaidEvent: boolean;
}): boolean {
  return opts.billing === null && !opts.hasTrialRow && !opts.hasPaidEvent;
}

/** Billing record for a one-time 3-day Ultra trial (ends automatically, no auto-charge or grace). */
export function trialBilling(now = Date.now()): Billing {
  return {
    plan: "ultra",
    period: "monthly",
    status: "cancelled",
    until: now + TRIAL_DURATION_MS,
    provider: "trial",
    subscriptionId: "",
    eventAt: now,
    startedAt: now,
  };
}

const STATUSES = new Set<BillingStatus>(["active", "pending", "cancelled", "halted"]);

/** Accept only a well-formed record; anything else is "no paid plan". */
export function cleanBilling(value: unknown): Billing | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!isPaidPlan(v.plan) || !isPeriod(v.period) || !STATUSES.has(v.status as BillingStatus)) return null;
  if (typeof v.until !== "number" || !Number.isFinite(v.until)) return null;
  if (v.provider !== "razorpay" && v.provider !== "manual" && v.provider !== "trial") return null;
  const out: Billing = {
    plan: v.plan,
    period: v.period,
    status: v.status as BillingStatus,
    until: v.until,
    provider: v.provider,
    subscriptionId: typeof v.subscriptionId === "string" ? v.subscriptionId.slice(0, 64) : "",
    eventAt: typeof v.eventAt === "number" && Number.isFinite(v.eventAt) ? v.eventAt : 0,
  };
  if (typeof v.startedAt === "number" && Number.isFinite(v.startedAt) && v.startedAt > 0) {
    out.startedAt = v.startedAt;
  }
  if (typeof v.cyclesPaid === "number" && Number.isInteger(v.cyclesPaid) && v.cyclesPaid >= 0) {
    out.cyclesPaid = v.cyclesPaid;
  }
  if (isCurrency(v.currency)) {
    out.currency = v.currency;
  }
  return out;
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
  start_at?: number | null;
  created_at?: number | null;
  current_start?: number | null;
  current_end?: number | null;
  charge_at?: number | null;
  ended_at?: number | null;
  paid_count?: number | null;
  total_count?: number | null;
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
  const subStartMs = sub.start_at ? sub.start_at * 1000 : sub.created_at ? sub.created_at * 1000 : sub.current_start ? sub.current_start * 1000 : 0;
  const startedAt = (sameSub && current?.startedAt) || (subStartMs > 0 ? subStartMs : now);
  const cyclesPaid = typeof sub.paid_count === "number" && Number.isFinite(sub.paid_count) && sub.paid_count > 0
    ? Math.floor(sub.paid_count)
    : (sameSub && typeof current?.cyclesPaid === "number" ? current.cyclesPaid : 1);
  return {
    plan: meta.plan,
    period: meta.period,
    status,
    until,
    provider: "razorpay",
    subscriptionId: sub.id,
    eventAt,
    startedAt,
    cyclesPaid,
    currency: meta.currency,
  };
}

/** Build a complete desktop-ready subscription summary from stored billing + optional live Razorpay data. */
export function buildSubscriptionSummary(
  billing: Billing | null,
  opts?: {
    paidCount?: number | null;
    totalCount?: number | null;
    startedAt?: number | null;
    currentStart?: number | null;
    chargeAt?: number | null;
    currency?: Currency | null;
    invoices?: SubscriptionPaymentSummary[];
  },
): SubscriptionSummary | null {
  if (!billing) return null;
  const invoices = Array.isArray(opts?.invoices) ? opts.invoices.slice(0, 8) : [];
  const paidInvoices = invoices.filter((r) => r.status === "paid");
  const paidCycles =
    paidInvoices.length > 0
      ? paidInvoices.length
      : typeof opts?.paidCount === "number" && Number.isFinite(opts.paidCount) && opts.paidCount > 0
        ? Math.floor(opts.paidCount)
        : typeof billing.cyclesPaid === "number" && billing.cyclesPaid > 0
          ? billing.cyclesPaid
          : billing.status === "halted"
            ? 0
            : 1;
  const monthsPaid = billing.period === "yearly" ? paidCycles * 12 : paidCycles;
  const invCurr = paidInvoices[0]?.currency?.toUpperCase();
  const currency: Currency = isCurrency(invCurr)
    ? invCurr
    : isCurrency(opts?.currency)
      ? opts.currency
      : billing.currency ?? "INR";
  const catalogPrice = PRICES[currency][billing.plan][billing.period];
  const latestPaidAmount = paidInvoices[0]?.amount;
  const planAmount = typeof latestPaidAmount === "number" && latestPaidAmount > 0 ? latestPaidAmount : catalogPrice;
  const totalPaid = paidInvoices.length > 0
    ? Number(paidInvoices.reduce((acc, r) => acc + (Number.isFinite(r.amount) ? r.amount : 0), 0).toFixed(2))
    : Number((paidCycles * planAmount).toFixed(2));
  const invoiceStarts = paidInvoices
    .map((r) => r.periodStart ?? r.paidAt)
    .filter((n): n is number => typeof n === "number" && n > 0);
  const startedAt =
    (invoiceStarts.length > 0 ? Math.min(...invoiceStarts) : null) ??
    (opts?.startedAt && opts.startedAt > 0 ? opts.startedAt : null) ??
    billing.startedAt ??
    (billing.eventAt > 0 ? billing.eventAt : null);
  const currentPeriodStart =
    paidInvoices[0]?.periodStart ??
    (opts?.currentStart && opts.currentStart > 0 ? opts.currentStart : null);
  const totalCycles =
    typeof opts?.totalCount === "number" && Number.isFinite(opts.totalCount) && opts.totalCount > 0
      ? Math.floor(opts.totalCount)
      : null;
  const chargeAt =
    opts?.chargeAt && opts.chargeAt > 0
      ? opts.chargeAt
      : billing.status === "active"
        ? billing.until
        : null;

  return {
    plan: billing.plan,
    period: billing.period,
    status: billing.status,
    provider: billing.provider,
    subscriptionId: billing.subscriptionId,
    until: billing.until,
    startedAt,
    currentPeriodStart,
    chargeAt,
    paidCycles,
    monthsPaid,
    totalCycles,
    currency,
    planAmount,
    totalPaid,
    payments: invoices,
  };
}
