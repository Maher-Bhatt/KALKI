import type { NeonQueryFunction } from "@neondatabase/serverless";

export const CHECKOUT_TIMEOUT_MS = 24 * 60 * 60 * 1000;

type LocalOrder = {
  provider: string;
  status: string;
  providerOrderId: string;
  providerPaymentId: string;
  createdAt: number;
  paidAt: number | null;
  userId: string;
  skuId: string;
  amount: number;
  currency: string;
};

type RemoteOrder = {
  id: string;
  status: string;
  amount: number;
  amount_paid?: number;
  currency: string;
  notes?: Record<string, string> | null;
};

export function expiredCheckout(order: LocalOrder, now: number) {
  return order.provider === "razorpay" && order.status === "pending" &&
    !order.providerPaymentId && order.paidAt === null && order.amount > 0 &&
    /^order_[A-Za-z0-9]+$/.test(order.providerOrderId) &&
    order.createdAt > 0 && order.createdAt <= now - CHECKOUT_TIMEOUT_MS;
}

// Cancellation is local to the checkout. A confirmed capture may still settle it.
// An attempted order can still have an authorization awaiting capture.
export async function cancelUnpaidCheckout(
  sql: NeonQueryFunction<false, false>, order: LocalOrder, now: number,
  remote: RemoteOrder | null,
  attempts: () => Promise<readonly { status: string; order_id?: string | null }[]>,
) {
  if (!expiredCheckout(order, now) || !remote || remote.id !== order.providerOrderId ||
      remote.amount_paid !== 0 || remote.amount !== Math.round(order.amount * 100) ||
      remote.currency !== order.currency || remote.notes?.kalki_user_id !== order.userId ||
      remote.notes?.kalki_sku_id !== order.skuId) return false;
  if (remote.status === "attempted") {
    const payments = await attempts();
    if (!payments.length || !payments.every(p => p.order_id === remote.id && p.status === "failed")) return false;
  } else if (remote.status !== "created") return false;

  // If a webhook won the race the conditional update leaves its result intact.
  const changed = await sql`
    UPDATE marketplace_orders SET status = 'cancelled'
    WHERE provider_order_id = ${order.providerOrderId} AND provider = 'razorpay'
      AND user_id = ${order.userId} AND sku_id = ${order.skuId} AND status = 'pending'
      AND paid_at IS NULL AND COALESCE(provider_payment_id, '') = ''
      AND created_at <= NOW() - INTERVAL '24 hours'
    RETURNING id
  `;
  return changed.length === 1;
}
