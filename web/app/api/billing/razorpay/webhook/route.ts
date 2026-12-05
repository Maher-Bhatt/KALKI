import { applySubscription, subscriptionOwner, verifyRazorpayWebhook, type RazorpaySubscription } from "@/lib/billing/core";
import { razorpayConfig, readBilling, writeBilling } from "@/lib/billing/razorpay";
import { BillingBusy, eventSeen, markEvent, withBillingLock } from "@/lib/billing/ledger";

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
  // Razorpay sends the same id on every retry of one event (KSEC-08: apply it once).
  const eventId = (request.headers.get("x-razorpay-event-id") || "").slice(0, 64);
  try {
    if (await eventSeen(eventId)) return Response.json({ ok: true, duplicate: true });
    await withBillingLock(userId, async () => {
      const current = await readBilling(userId);
      const next = applySubscription(current, sub, cfg.planIds, (Number(event.created_at) || 0) * 1000);
      if (next !== current) await writeBilling(userId, next);
      await markEvent(eventId, userId, String(event.event), sub.id);
    });
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof BillingBusy) return Response.json({ error: "Busy, retry." }, { status: 503 });
    console.error("[billing] webhook failed:", (err as Error).message);
    return Response.json({ error: "Try again." }, { status: 500 }); // Razorpay retries
  }
}
