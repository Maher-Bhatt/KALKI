import { confirmedCapture } from "@/lib/marketplaceCapture";
import { after } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { withBillingLock } from "@/lib/billing/ledger";
import { fetchRazorpayOrder, fetchRazorpayPayment, razorpayConfig } from "@/lib/billing/razorpay";
import { deliverMarketplaceReceipt } from "@/lib/emailReceipts";
import { marketplaceItemById, verifyRazorpayOrderSignature } from "@/lib/marketplace";
import { grantMarketplaceEntitlement } from "@/lib/marketplaceDb";
import { rateLimit } from "@/lib/rateLimit";
import { refuseCrossSite } from "@/lib/sameOrigin";

export async function POST(request: Request) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;

  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in first." }, { status: 401 });

  const limited = await rateLimit(request, "marketplace_verify", 20, 60_000, userId);
  if (limited) return limited;

  const cfg = razorpayConfig();
  if (!cfg) return Response.json({ error: "Payments aren't configured." }, { status: 503 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const orderId = String(body.razorpay_order_id || "").trim();
  const paymentId = String(body.razorpay_payment_id || "").trim();
  const signature = String(body.razorpay_signature || "").trim();
  const requestedSku = String(body.itemId || "").trim().toLowerCase();

  if (!verifyRazorpayOrderSignature(orderId, paymentId, signature, cfg.keySecret)) {
    return Response.json({ error: "Payment signature verification failed." }, { status: 400 });
  }

  try {
    const order = await fetchRazorpayOrder(cfg, orderId);
    const notesUserId = String(order.notes?.kalki_user_id || "");
    const notesSkuId = String(order.notes?.kalki_sku_id || "").trim().toLowerCase();
    if (notesUserId !== userId || order.id !== orderId || notesSkuId !== requestedSku) {
      return Response.json({ error: "Order belongs to another account." }, { status: 403 });
    }
    if (order.status !== "paid") {
      return Response.json({ error: "Order is not marked paid yet. Check back in a moment." }, { status: 202 });
    }
    const item = marketplaceItemById(notesSkuId);
    if (!item) {
      return Response.json({ error: "Purchased SKU could not be resolved." }, { status: 404 });
    }

    const payment = await fetchRazorpayPayment(cfg, paymentId);
    if (!confirmedCapture(order, payment, { userId, skuId: item.id, orderId, paymentId })) {
      return Response.json({ error: "Payment has not been confirmed." }, { status: 409 });
    }
    const granted = await withBillingLock(userId, async () =>
      grantMarketplaceEntitlement({
        userId,
        skuId: item.id,
        orderId,
        paymentId,
        provider: "razorpay",
        amount: payment.amount / 100,
        currency: payment.currency,
      }),
    );

    if ((order.amount_paid || order.amount || 0) > 0) {
      after(async () => {
        await deliverMarketplaceReceipt({ userId, orderId, paymentId });
      });
    }

    return Response.json({
      ok: true,
      itemId: item.id,
      ownedIds: granted.expandedIds,
    });
  } catch (err) {
    console.error("[marketplace] verify failed:", (err as Error).message);
    return Response.json({ error: "Verification pending. Check your library shortly." }, { status: 202 });
  }
}
