/** Match the provider's final order and captured payment before checking the local ledger. */
type Notes = Record<string, string> | null;
type Amount = { id: string; amount: number; currency: string; status: string; notes?: Notes };
export function confirmedCapture(
  order: Amount & { amount_paid?: number },
  payment: Amount & { order_id?: string | null; invoice_id?: string | null; refund_status?: string | null },
  expected: { userId: string; skuId: string; orderId: string; paymentId: string },
): boolean {
  const { userId, skuId, orderId, paymentId } = expected;
  return !!userId && !!skuId && !!orderId && !!paymentId &&
    order.id === orderId && payment.order_id === orderId && payment.id === paymentId &&
    order.status === "paid" && payment.status === "captured" && !payment.invoice_id && !payment.refund_status &&
    Number.isSafeInteger(order.amount) && order.amount > 0 &&
    order.amount === order.amount_paid && payment.amount === order.amount &&
    (order.currency === "INR" || order.currency === "USD") && payment.currency === order.currency &&
    order.notes?.kalki_user_id === userId && order.notes.kalki_sku_id === skuId &&
    (payment.notes?.kalki_user_id ?? userId) === userId &&
    (payment.notes?.kalki_sku_id ?? skuId) === skuId;
}
