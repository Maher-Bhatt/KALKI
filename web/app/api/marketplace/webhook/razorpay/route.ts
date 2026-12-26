import { confirmedCapture } from "@/lib/marketplaceCapture";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { verifyRazorpayWebhook } from "@/lib/billing/core";
import { withBillingLock } from "@/lib/billing/ledger";
import { razorpayConfig, fetchRazorpayOrder, fetchRazorpayPayment, fetchRazorpayOrderPayments } from "@/lib/billing/razorpay";
import { deliverMarketplaceReceipt, deliverMarketplaceRefundMail } from "@/lib/emailReceipts";
import { marketplaceItemById } from "@/lib/marketplace";
import {
  grantMarketplaceEntitlement,
  markMarketplaceWebhookSeen,
  marketplaceEventCompleted,
  revokeMarketplaceByOrderOrPayment,
} from "@/lib/marketplaceDb";

export async function POST(request: Request) {
  const cfg = razorpayConfig();
  if (!cfg || !cfg.webhookSecret) return Response.json({ error: "Not configured." }, { status: 503 });

  const raw = await request.text();
  if (!verifyRazorpayWebhook(raw, request.headers.get("x-razorpay-signature"), cfg.webhookSecret)) {
    return Response.json({ error: "Bad signature." }, { status: 400 });
  }

  let event: {
    event?: string;
    payload?: {
      order?: { entity?: { id?: string; amount?: number; amount_paid?: number; currency?: string; notes?: Record<string, string> } };
      payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; notes?: Record<string, string> } };
      refund?: { entity?: { id?: string; payment_id?: string } };
    };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Bad JSON." }, { status: 400 });
  }

  const eventName = String(event.event || "");
  const headerEventId = (request.headers.get("x-razorpay-event-id") || "").trim();
  const eventId = (headerEventId || `sha:${createHash("sha256").update(raw).digest("hex").slice(0, 48)}`).slice(0, 80);
  const orderEntity = event.payload?.order?.entity;
  const paymentEntity = event.payload?.payment?.entity;
  const refundEntity = event.payload?.refund?.entity;
  const orderId = orderEntity?.id || paymentEntity?.order_id || "";

  if (await marketplaceEventCompleted(eventId)) return Response.json({ok:true,duplicate:true});
  const completed = async () => {
    if (eventId) await markMarketplaceWebhookSeen(eventId, eventName, orderId || undefined);
  };

  if (eventName === "order.paid" || eventName === "payment.captured") {
    if (!orderId || paymentEntity?.order_id && paymentEntity.order_id !== orderId)
      return Response.json({ ok: true, ignored: true });
    try {
      const order = await fetchRazorpayOrder(cfg, orderId);
      const userId = order.notes?.kalki_user_id;
      const item = marketplaceItemById(order.notes?.kalki_sku_id || "");
      if (!userId || !item) return Response.json({ ok: true, ignored: true });
      const payment = paymentEntity?.id
        ? await fetchRazorpayPayment(cfg, paymentEntity.id)
        : (await fetchRazorpayOrderPayments(cfg, orderId)).find(p => p.status === "captured");
      if (!payment || !confirmedCapture(order, payment, {
        userId, skuId: item.id, orderId, paymentId: paymentEntity?.id || payment.id,
      })) {
        return Response.json({ error: "Awaiting verified capture." }, { status: 503 });
      }
      await withBillingLock(userId, () => grantMarketplaceEntitlement({
        userId, skuId: item.id, orderId, paymentId: payment.id, provider: "razorpay",
        amount: payment.amount / 100, currency: payment.currency,
      }));
      await completed();
      after(async () => { await deliverMarketplaceReceipt({ userId, orderId, paymentId: payment.id }); });
      return Response.json({ ok: true, granted: item.id });
    } catch {
      return Response.json({ error: "Payment reconciliation pending." }, { status: 503 });
    }
  }

  if (eventName === "refund.processed" || eventName === "payment.refunded") {
    const notes = paymentEntity?.notes ?? {};
    const res = await revokeMarketplaceByOrderOrPayment({
      userId: String(notes.kalki_user_id || "") || undefined,
      orderId: paymentEntity?.order_id || undefined,
      paymentId: refundEntity?.payment_id || paymentEntity?.id || undefined,
    });
    if (!res.userId) return Response.json({error:"Refund is awaiting order reconciliation."},{status:503});
    await completed();
    after(async () => {
      await deliverMarketplaceRefundMail({
        userId: res.userId || undefined,
        orderId: paymentEntity?.order_id || undefined,
        paymentId: refundEntity?.payment_id || paymentEntity?.id || undefined,
      });
    });
    return Response.json({ ok: true, revoked: res.revoked });
  }

  return Response.json({ ok: true, ignored: true });
}
