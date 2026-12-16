import { requireAdmin } from "@/lib/adminAuth";
import { invoiceById, razorpayConfig } from "@/lib/billing/razorpay";
import { deliverMarketplaceReceipt, deliverSubscriptionReceipt } from "@/lib/emailReceipts";
import { findMarketplaceOrderById, findRazorpayFallbackOrderById } from "@/lib/marketplaceDb";
import { refuseCrossSite } from "@/lib/sameOrigin";

/** Admin-triggered resend of a numbered PDF payment receipt for any paid subscription invoice or store order. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json(
      { error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." },
      { status: check.reason === "unauthenticated" ? 401 : 403 },
    );
  }
  const { id } = await ctx.params;
  const key = decodeURIComponent(String(id || "")).trim();
  if (!key) return Response.json({ error: "Receipt id required." }, { status: 400 });

  const cfg = razorpayConfig();
  const inv = cfg && /^inv_[A-Za-z0-9]+$/.test(key) ? await invoiceById(cfg, key).catch(() => null) : null;
  if (inv && inv.subscription_id && inv.status === "paid") {
    const res = await deliverSubscriptionReceipt({
      userId: "",
      invoiceId: inv.id,
      subscriptionId: inv.subscription_id,
      forceResend: true,
    });
    if (!res.ok) return Response.json({ error: res.error || "Could not send PDF receipt." }, { status: res.deferred ? 503 : 500 });
    return Response.json({ ok: true });
  }

  const order =
    (await findMarketplaceOrderById(key).catch(() => null)) ??
    (await findRazorpayFallbackOrderById(key).catch(() => null));
  if (!order || order.status !== "paid" || order.amount <= 0) {
    return Response.json({ error: "Paid receipt not found." }, { status: 404 });
  }
  const res = await deliverMarketplaceReceipt({
    userId: order.userId,
    orderId: order.providerOrderId || order.id,
    paymentId: order.providerPaymentId || undefined,
    forceResend: true,
  });
  if (!res.ok) return Response.json({ error: res.error || "Could not send PDF receipt." }, { status: res.deferred ? 503 : 500 });
  return Response.json({ ok: true });
}
