import "server-only";
import { SITE } from "./site.ts";

/**
 * Transactional & batch email through Resend (https://resend.com).
 *
 * Off until RESEND_API_KEY and EMAIL_FROM are configured.
 * These are payment receipts, not GST tax invoices (no GSTIN is registered yet).
 */
const RESEND_URL = "https://api.resend.com/emails";
const RESEND_BATCH_URL = "https://api.resend.com/emails/batch";
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
let warned = false;

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export interface EmailAttachment {
  filename: string;
  /** Base64 encoded payload. */
  content: string;
  contentType?: string;
}

export interface EmailTag {
  name: string;
  value: string;
}

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
  /** Resend de-duplicates sends with the same key for 24 hours. */
  idempotencyKey?: string;
  headers?: Record<string, string>;
  tags?: EmailTag[];
  /** Supported on single send only (Resend batch API rejects attachments). */
  attachments?: EmailAttachment[];
}

function serializeMailPayload(mail: Mail): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    from: mail.from || process.env.EMAIL_FROM,
    to: [mail.to],
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  };
  if (process.env.EMAIL_REPLY_TO) payload.reply_to = process.env.EMAIL_REPLY_TO;
  if (mail.headers && Object.keys(mail.headers).length > 0) payload.headers = mail.headers;
  if (mail.tags && mail.tags.length > 0) payload.tags = mail.tags;
  if (mail.attachments && mail.attachments.length > 0) {
    payload.attachments = mail.attachments.map((a) => ({
      filename: a.filename,
      content: a.content,
      ...(a.contentType ? { content_type: a.contentType } : {}),
    }));
  }
  return payload;
}

export async function sendEmail(mail: Mail): Promise<{ ok: boolean; id?: string; skipped?: boolean; error?: string }> {
  if (!emailConfigured()) {
    if (!warned) console.warn("[email] RESEND_API_KEY / EMAIL_FROM not set; emails are skipped.");
    warned = true;
    return { ok: false, skipped: true };
  }
  if (!EMAIL_RE.test(mail.to)) return { ok: false, error: "bad address" };
  try {
    const r = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(mail.idempotencyKey ? { "Idempotency-Key": mail.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify(serializeMailPayload(mail)),
      signal: AbortSignal.timeout(12_000),
    });
    const data = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!r.ok) {
      const error = data?.message ? `HTTP ${r.status}: ${data.message}` : `HTTP ${r.status}`;
      console.error("[email] send failed:", error);
      return { ok: false, error };
    }
    return { ok: true, id: data?.id };
  } catch (err) {
    console.error("[email] send failed:", (err as Error).message);
    return { ok: false, error: (err as Error).message };
  }
}

export async function sendEmailBatch(
  mails: Mail[],
  opts?: { idempotencyKey?: string },
): Promise<{ ok: boolean; ids?: string[]; skipped?: boolean; error?: string }> {
  if (mails.length === 0) return { ok: true, ids: [] };
  if (mails.length > 100) return { ok: false, error: "Batch size cannot exceed 100 emails." };
  if (mails.some((m) => m.attachments && m.attachments.length > 0)) {
    return { ok: false, error: "Batch emails cannot contain attachments." };
  }
  if (!emailConfigured()) {
    if (!warned) console.warn("[email] RESEND_API_KEY / EMAIL_FROM not set; batch emails skipped.");
    warned = true;
    return { ok: false, skipped: true };
  }
  for (const m of mails) {
    if (!EMAIL_RE.test(m.to)) return { ok: false, error: `bad address: ${m.to}` };
  }
  try {
    const r = await fetch(RESEND_BATCH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(opts?.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify(mails.map(serializeMailPayload)),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await r.json().catch(() => ({}))) as { data?: Array<{ id?: string }>; message?: string };
    if (!r.ok) {
      const error = data?.message ? `HTTP ${r.status}: ${data.message}` : `HTTP ${r.status}`;
      console.error("[email] batch send failed:", error);
      return { ok: false, error };
    }
    const ids = (data?.data ?? []).map((item) => String(item?.id ?? ""));
    return { ok: true, ids };
  } catch (err) {
    console.error("[email] batch send failed:", (err as Error).message);
    return { ok: false, error: (err as Error).message };
  }
}

/** The account's primary email and first name, from Clerk. */
export async function recipientOf(userId: string): Promise<{ email: string; name: string } | null> {
  try {
    const { clerkClient } = await import("@clerk/nextjs/server");
    const client = await clerkClient();
    const u = await client.users.getUser(userId);
    const email = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress || u.emailAddresses[0]?.emailAddress;
    return email ? { email, name: u.firstName || "" } : null;
  } catch {
    return null;
  }
}

export const escEmailHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Shared responsive layout for KALKI transactional & campaign messages. */
export function emailLayout(
  title: string,
  paragraphs: string[],
  cta?: { label: string; url: string },
  footerHtml?: string,
): { html: string; text: string } {
  const esc = escEmailHtml;
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b2622">${p}</p>`)
    .join("");
  const button = cta
    ? `<p style="margin:22px 0 8px"><a href="${esc(cta.url)}" style="display:inline-block;background:#f0a24f;color:#1a1008;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:10px">${esc(cta.label)}</a></p>`
    : "";
  const defaultFooter = `You're getting this because you have a KALKI account. Questions? Reply to this email or visit ${esc(SITE.url)}/support.`;
  const footer = footerHtml || defaultFooter;
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3ef;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<div style="font-weight:800;letter-spacing:.18em;font-size:14px;color:#1a1008;margin-bottom:20px">KALKI</div>
<div style="background:#ffffff;border-radius:16px;padding:28px 26px;border:1px solid #ece6df">
<h1 style="margin:0 0 16px;font-size:20px;color:#1a1008">${esc(title)}</h1>${body}${button}</div>
<p style="font-size:12px;color:#8a817a;margin:18px 4px 0;line-height:1.6">${footer}</p>
</div></body></html>`;
  const strip = (s: string) =>
    s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [title, "", ...paragraphs.map(strip), ...(cta ? ["", `${cta.label}: ${cta.url}`] : []), "", strip(footer)].join("\n");
  return { html, text };
}

export function paymentReceiptEmail(v: {
  name: string;
  planName: string;
  amount: string;
  renewsOn: string;
  founderNumber?: number;
  receiptId?: string;
  receiptNumber?: string;
}) {
  const esc = escEmailHtml;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  const founderLine = v.founderNumber
    ? [`<strong>Founders Circle #${v.founderNumber} / 100:</strong> As one of KALKI's first 100 paid members, you unlocked a 1-on-1 online meet with founder Maher Bhatt. Open your <a href="${esc(`${SITE.url}/account`)}" style="color:#b85b00">account page</a> to share your preferred time or join your scheduled call.`]
    : [];
  const receiptLine = v.receiptNumber
    ? `Your numbered PDF receipt (<strong>${esc(v.receiptNumber)}</strong>) is attached and always available in your account. This is a payment receipt, not a GST tax invoice.`
    : "Your receipt is attached and saved in your account, where you can view or print it any time. This is a payment receipt, not a GST tax invoice.";
  const ctaUrl = v.receiptId
    ? `${SITE.url}/account/receipts/${encodeURIComponent(v.receiptId)}`
    : `${SITE.url}/account/invoices`;
  return {
    subject: v.founderNumber ? `Welcome to KALKI ${v.planName} (Founders Circle #${v.founderNumber}/100)` : `Your KALKI ${v.planName} payment receipt`,
    ...emailLayout("Payment received, thank you", [
      hi,
      `We've received <strong>${esc(v.amount)}</strong> for KALKI <strong>${esc(v.planName)}</strong>. Your plan is active${v.renewsOn ? ` and renews on <strong>${esc(v.renewsOn)}</strong>` : ""}.`,
      ...founderLine,
      receiptLine,
      "Refunds: you can ask for a full refund within 24 hours of your first payment. After that, payments are not refunded, but you can cancel any time and keep your plan until the end of the period you paid for.",
    ], { label: v.receiptId ? "View receipt" : "View your receipts", url: ctaUrl }),
  };
}

export function cancelledEmail(v: { name: string; planName: string; until: string }) {
  const esc = escEmailHtml;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  return {
    subject: `Your KALKI ${v.planName} subscription is cancelled`,
    ...emailLayout("Subscription cancelled", [
      hi,
      `Your KALKI ${esc(v.planName)} subscription is cancelled and you won't be charged again.${v.until ? ` You keep ${esc(v.planName)} until <strong>${esc(v.until)}</strong>, then your account moves to Free.` : ""}`,
      "Your chats, memories and settings stay as they are. You can subscribe again whenever you like.",
    ], { label: "Manage your plan", url: `${SITE.url}/account` }),
  };
}

export function marketplaceReceiptEmail(v: {
  name: string;
  itemName: string;
  kindTitle: string;
  amount: string;
  receiptNumber?: string;
  orderId: string;
}) {
  const esc = escEmailHtml;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  return {
    subject: `Your KALKI Marketplace receipt — ${v.itemName}`,
    ...emailLayout("Pack unlocked on your account", [
      hi,
      `We received <strong>${esc(v.amount)}</strong> for <strong>${esc(v.itemName)}</strong> (${esc(v.kindTitle)}). It is unlocked permanently on your KALKI account and ready to sync inside the desktop app.`,
      v.receiptNumber
        ? `Your PDF receipt (<strong>${esc(v.receiptNumber)}</strong>) is attached below. This is a payment receipt, not a GST tax invoice.`
        : "Your receipt is available in your account. This is a payment receipt, not a GST tax invoice.",
    ], { label: "View receipt", url: `${SITE.url}/account/receipts/${encodeURIComponent(v.orderId)}` }),
  };
}

export function marketplaceRefundEmail(v: {
  name: string;
  itemName: string;
  amount: string;
  orderId: string;
}) {
  const esc = escEmailHtml;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  return {
    subject: `Refund processed for ${v.itemName}`,
    ...emailLayout("Marketplace refund processed", [
      hi,
      `A refund of <strong>${esc(v.amount)}</strong> for <strong>${esc(v.itemName)}</strong> (order <code>${esc(v.orderId)}</code>) has been processed and your access to that pack has been closed.`,
      "Banks usually reflect Razorpay refunds in 5–7 working days.",
    ], { label: "View invoices", url: `${SITE.url}/account/invoices` }),
  };
}

export function foundersMeetScheduledEmail(v: {
  name: string;
  memberNumber: number;
  meetStatus: string;
  meetUrl?: string;
}) {
  const esc = escEmailHtml;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  return {
    subject: `Founders Circle #${v.memberNumber}: Your 1-on-1 Meet update`,
    ...emailLayout("Your Founders Circle 1-on-1 Meet", [
      hi,
      `Your Founders Circle (#${v.memberNumber} / 100) call status is now <strong>${esc(v.meetStatus)}</strong>.`,
      v.meetUrl
        ? `Join or confirm your session using this link: <a href="${esc(v.meetUrl)}" style="color:#b85b00">${esc(v.meetUrl)}</a>.`
        : "Open your account page to check details or update your preferred time slot.",
    ], { label: v.meetUrl ? "Open Meet link" : "Open account", url: v.meetUrl || `${SITE.url}/account` }),
  };
}

export function giftedPlanEmail(v: { name: string; planName: string; until: string }) {
  const esc = escEmailHtml;
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  return {
    subject: `You were gifted KALKI ${v.planName}`,
    ...emailLayout(`Welcome to KALKI ${v.planName}`, [
      hi,
      `Good news — KALKI <strong>${esc(v.planName)}</strong> has been unlocked on your account${v.until ? ` through <strong>${esc(v.until)}</strong>` : ""}.`,
      "Sign in inside KALKI Desktop (or click Sync) to start using all included scenes, companions, voices and hosted AI right away.",
    ], { label: "View your plan", url: `${SITE.url}/account` }),
  };
}
