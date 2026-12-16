import { applySubscription, subscriptionOwner, verifyRazorpayWebhook, type RazorpaySubscription } from "@/lib/billing/core";
import { claimFoundersSpot } from "@/lib/billing/founders";
import { razorpayConfig, readBilling, writeBilling } from "@/lib/billing/razorpay";
import { BillingBusy, eventSeen, markEvent, withBillingLock } from "@/lib/billing/ledger";
import { after } from "next/server";
import { longDate, PLAN_NAME } from "@/lib/account";
import { cancelledEmail, recipientOf, sendEmail } from "@/lib/email";
import { claimEmailDelivery, markEmailFailed, markEmailSent } from "@/lib/emailDeliveries";
import { deliverSubscriptionReceipt } from "@/lib/emailReceipts";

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
  let event: { event?: string; created_at?: number; payload?: { subscription?: { entity?: RazorpaySubscription }; payment?: { entity?: { id?: string; invoice_id?: string; amount?: number; currency?: string } } } };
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
    let saved: ReturnType<typeof applySubscription> = null;
    await withBillingLock(userId, async () => {
      const current = await readBilling(userId);
      const next = applySubscription(current, sub, cfg.planIds, (Number(event.created_at) || 0) * 1000);
      if (next !== current) await writeBilling(userId, next);
      saved = next;
      await markEvent(eventId, userId, String(event.event), sub.id);
    });
    // Email after the billing record is saved, outside the response; a mail failure is only logged.
    const kind = String(event.event);
    const billing = saved as ReturnType<typeof applySubscription>;
    const payment = event.payload?.payment?.entity;
    let founderNumber: number | undefined;
    if (billing && billing.provider === "razorpay" && (kind === "subscription.charged" || kind === "subscription.activated")) {
      const claim = await claimFoundersSpot({
        userId,
        plan: billing.plan,
        period: billing.period,
        subscriptionId: billing.subscriptionId,
        paymentId: payment?.id || "",
      });
      if (claim) founderNumber = claim.member.memberNumber;
    }
    if (billing && (kind === "subscription.charged" || kind === "subscription.activated")) {
      const invoiceId = payment?.invoice_id || undefined;
      after(async () => {
        await deliverSubscriptionReceipt({
          userId,
          paymentId: payment?.id || undefined,
          invoiceId,
          subscriptionId: billing.provider === "razorpay" ? billing.subscriptionId : sub.id,
          plan: billing.plan,
          period: billing.period,
          untilMs: billing.status === "active" ? billing.until : null,
          founderNumber,
        });
      });
    } else if (billing && kind === "subscription.cancelled") {
      after(async () => {
        const who = await recipientOf(userId);
        if (!who) return;
        const planName = PLAN_NAME[billing.plan];
        const mail = cancelledEmail({ name: who.name, planName, until: longDate(billing.until) });
        const dedupeKey = `sub:cancel:${sub.id}:${billing.until}`;
        const claim = await claimEmailDelivery({
          dedupeKey,
          kind: "subscription_cancelled",
          userId,
          recipientEmail: who.email,
          subject: mail.subject,
        });
        if (!claim.claimed && claim.reason !== "no_db") return;
        const res = await sendEmail({ to: who.email, ...mail, idempotencyKey: dedupeKey });
        if (claim.claimed) {
          if (res.ok) await markEmailSent(dedupeKey, res.id ?? null).catch(() => {});
          else await markEmailFailed(dedupeKey, res.error || "send failed").catch(() => {});
        }
      });
    }
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof BillingBusy) return Response.json({ error: "Busy, retry." }, { status: 503 });
    console.error("[billing] webhook failed:", (err as Error).message);
    return Response.json({ error: "Try again." }, { status: 500 }); // Razorpay retries
  }
}
