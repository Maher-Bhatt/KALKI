import { updateDeliveryStatusByResendId } from "@/lib/emailDeliveries";
import { suppressEmailAddress } from "@/lib/emailPrefs";
import { verifyResendWebhookSignature } from "@/lib/emailTokens";

/**
 * Resend webhook receiver (configured in Resend Dashboard -> Webhooks -> RESEND_WEBHOOK_SECRET).
 * Verifies Svix headers (`svix-id`, `svix-timestamp`, `svix-signature`), updates delivery records,
 * and auto-suppresses hard bounces & spam complaints so opted-out/bad addresses are never emailed again.
 */
export async function POST(request: Request) {
  const secret = (process.env.RESEND_WEBHOOK_SECRET || "").trim();
  if (!secret) return Response.json({ error: "Webhook secret not configured." }, { status: 503 });

  const rawBody = await request.text();
  const okSig = verifyResendWebhookSignature({
    rawBody,
    svixId: request.headers.get("svix-id"),
    svixTimestamp: request.headers.get("svix-timestamp"),
    svixSignature: request.headers.get("svix-signature"),
    secret,
  });
  if (!okSig) return Response.json({ error: "Invalid webhook signature." }, { status: 400 });

  let event: {
    type?: string;
    data?: {
      email_id?: string;
      to?: string[] | string;
      bounce?: { message?: string; type?: string };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const eventType = String(event.type || "").trim();
  const emailId = String(event.data?.email_id || "").trim();
  const toRaw = Array.isArray(event.data?.to) ? event.data?.to[0] : event.data?.to;
  const emailAddr = typeof toRaw === "string" ? toRaw.trim().toLowerCase() : "";

  if (eventType === "email.delivered" && emailId) {
    await updateDeliveryStatusByResendId(emailId, "delivered");
  } else if (eventType === "email.bounced") {
    const bounceType = String(event.data?.bounce?.type || "").toLowerCase();
    const isSoft = bounceType === "soft" || bounceType === "transient";
    const info = emailId
      ? await updateDeliveryStatusByResendId(emailId, "bounced", event.data?.bounce?.message || "bounced")
      : null;
    if (!isSoft) {
      await suppressEmailAddress({
        email: emailAddr || info?.recipientEmail || null,
        userId: info?.userId ?? null,
        reason: "bounced",
      });
    }
  } else if (eventType === "email.complained") {
    const info = emailId
      ? await updateDeliveryStatusByResendId(emailId, "complained", "spam complaint")
      : null;
    await suppressEmailAddress({
      email: emailAddr || info?.recipientEmail || null,
      userId: info?.userId ?? null,
      reason: "complained",
    });
  }

  return Response.json({ ok: true });
}
