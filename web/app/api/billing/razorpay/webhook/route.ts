import { applySubscription, subscriptionOwner, verifyRazorpayWebhook, type RazorpaySubscription } from "@/lib/billing/core";
import { razorpayConfig, readBilling, writeBilling } from "@/lib/billing/razorpay";

/**
 * Razorpay webhook (Dashboard > Webhooks: this URL, the subscription.* events, and
 * RAZORPAY_WEBHOOK_SECRET). The signature covers the raw body. Every subscription event carries
 * the full subscription, so its state is applied as is; an older event than the one stored is
 * ignored, which makes replays and out-of-order delivery harmless.
 */
export async function POST(request: Request) {
  const cfg = razorpayConfig();
  if (!cfg || !cfg.webhookSecret) return Response.json({ error: "Not configured." }, { status: 503 });
  const raw = await request.text();
  if (!verifyRazorpayWebhook(raw, request.headers.get("x-razorpay-signature"), cfg.webhookSecret)) {
    return Response.json({ error: "Bad signature." }, { status: 400 });
  }
  let event: { event?: string; created_at?: number; payload?: { subscription?: { entity?: RazorpaySubscription } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Bad body." }, { status: 400 });
  }
  const sub = event.payload?.subscription?.entity;
  if (!String(event.event || "").startsWith("subscription.") || !sub?.id) return Response.json({ ok: true, ignored: true });
  const userId = subscriptionOwner(sub);
  if (!userId) return Response.json({ ok: true, ignored: true });
  try {
    const current = await readBilling(userId);
    const next = applySubscription(current, sub, cfg.planIds, (Number(event.created_at) || 0) * 1000);
    if (next !== current) await writeBilling(userId, next);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[billing] webhook failed:", (err as Error).message);
    return Response.json({ error: "Try again." }, { status: 500 }); // Razorpay retries
  }
}
