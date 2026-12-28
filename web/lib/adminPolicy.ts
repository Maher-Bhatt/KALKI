import { effectivePlan, type Billing, type Plan } from "./billing/core.ts";

/** "gift": granted in /admin ("manual"). "trial": 3-day free trial ("trial"). Never counted as paid or revenue. */
export type UserState = "paid" | "cancelling" | "gift" | "trial" | "free" | "lapsed";

export function classifyAdminUserState(billing: Billing | null, now: number): { plan: Plan; state: UserState } {
  const plan = effectivePlan(billing, now);
  if (!billing) return { plan, state: "free" };
  if (billing.provider === "trial") {
    return { plan, state: plan === "free" ? "lapsed" : "trial" };
  }
  // A checkout may expire before a first paid period exists. Do not invite
  // those accounts to explain why they stopped using a paid subscription.
  if (plan === "free" && billing.provider === "razorpay" && billing.until <= 0) {
    return { plan, state: "free" };
  }
  if (plan === "free") return { plan, state: "lapsed" };
  if (billing.provider === "manual") return { plan, state: "gift" };
  return { plan, state: billing.status === "cancelled" ? "cancelling" : "paid" };
}

export function activeAdminAccount(sessionId: string, user: { id: string; banned: boolean; locked: boolean }) {
  return Boolean(sessionId) && sessionId === user.id && user.banned === false && user.locked === false;
}

export function maskContact(value: string) {
  const at = value.lastIndexOf("@");
  if (at < 1 || at === value.length - 1) return "Private account";
  return value[0] + "•••@" + value.slice(at + 1);
}

/** Quote cells and ensure spreadsheet apps treat imported labels as plain text. */
export function csvCell(value: string | number | null) {
  const text = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export interface CapturedOneTimePaymentInput {
  id: string;
  orderId?: string | null;
  invoiceId?: string | null;
  amountSmallest: number;
  currency?: string | null;
  status: string;
  refundStatus?: string | null;
  method?: string | null;
  description?: string | null;
  email?: string | null;
  createdAtSec?: number | null;
}

/** True if a Razorpay payment represents a one-time checkout capture/refund (not tied to a subscription invoice). */
export function isCapturedOneTimePayment(p: Pick<CapturedOneTimePaymentInput, "status" | "invoiceId" | "refundStatus">): boolean {
  if (p.invoiceId) return false;
  return p.status === "captured" || p.status === "refunded" || p.refundStatus === "full";
}

export function fallbackOrderFromRazorpayPayment(
  p: CapturedOneTimePaymentInput,
  opts: { userId?: string; skuId?: string; itemName?: string; kind?: string; now?: number } = {},
) {
  const orderId = p.orderId || p.id;
  const ts = p.createdAtSec && p.createdAtSec > 0 ? p.createdAtSec * 1000 : (opts.now ?? Date.now());
  const methodLabel = p.method ? p.method.toUpperCase() : "Razorpay";
  return {
    id: orderId,
    userId: opts.userId || "",
    skuId: opts.skuId || "razorpay-direct",
    itemName: opts.itemName || p.description || `${methodLabel} checkout`,
    kind: opts.kind || "pack",
    provider: "razorpay" as const,
    providerOrderId: orderId,
    providerPaymentId: p.id,
    amount: Math.round(p.amountSmallest) / 100,
    currency: (p.currency || "INR").toUpperCase(),
    status: (p.refundStatus === "full" || p.status === "refunded" ? "refunded" : "paid") as "paid" | "refunded",
    createdAt: ts,
    paidAt: ts,
  };
}

export type StoreOrderState = "pending" | "cancelled" | "paid" | "refunded" | "failed" | "free";

export function orderState(order: { status: Exclude<StoreOrderState, "free">; amount: number; provider: "free" | "razorpay" }): StoreOrderState {
  if (order.status === "paid" && (order.provider === "free" || order.amount === 0)) return "free";
  return order.status;
}

export function filterOrders<T extends { state: StoreOrderState; name: string; ref: string; contact: string; sku: string }>(
  rows: readonly T[], status: StoreOrderState | "all", query: string,
) {
  const q = query.trim().toLowerCase();
  return rows.filter(r => (status === "all" || r.state === status)
    && (!q || [r.name, r.ref, r.contact, r.sku].some(value => value.toLowerCase().includes(q))));
}
