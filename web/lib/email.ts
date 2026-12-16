import "server-only";
import { SITE } from "./site.ts";

/**
 * Transactional email through Resend (https://resend.com), sent with one HTTPS call.
 *
 * Off until the owner sets RESEND_API_KEY and EMAIL_FROM (an address on a domain verified in
 * Resend, e.g. "KALKI <billing@getkalki.xyz>"). Without them every send is skipped and logged
 * once, so nothing breaks. Mail is always sent after the work it describes is saved, and a
 * failure never changes that work (billing, accounts): it's logged and dropped.
 *
 * These are payment receipts, not GST tax invoices (no GSTIN is registered yet).
 */
const RESEND_URL = "https://api.resend.com/emails";
let warned = false;

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Resend de-duplicates sends with the same key for 24 hours (webhook retries). */
  idempotencyKey?: string;
}

export async function sendEmail(mail: Mail): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  if (!emailConfigured()) {
    if (!warned) console.warn("[email] RESEND_API_KEY / EMAIL_FROM not set; emails are skipped.");
    warned = true;
    return { ok: false, skipped: true };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(mail.to)) return { ok: false, error: "bad address" };
  try {
    const r = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(mail.idempotencyKey ? { "Idempotency-Key": mail.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        reply_to: process.env.EMAIL_REPLY_TO || undefined,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      const error = `HTTP ${r.status}`;
      console.error("[email] send failed:", error);
      return { ok: false, error };
    }
    return { ok: true };
  } catch (err) {
    console.error("[email] send failed:", (err as Error).message);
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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** One plain, readable layout for every email (works in Gmail, Outlook and dark mode). */
function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }): { html: string; text: string } {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b2622">${p}</p>`).join("");
  const button = cta
    ? `<p style="margin:22px 0 8px"><a href="${esc(cta.url)}" style="display:inline-block;background:#f0a24f;color:#1a1008;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:10px">${esc(cta.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3ef;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<div style="font-weight:800;letter-spacing:.18em;font-size:14px;color:#1a1008;margin-bottom:20px">KALKI</div>
<div style="background:#ffffff;border-radius:16px;padding:28px 26px;border:1px solid #ece6df">
<h1 style="margin:0 0 16px;font-size:20px;color:#1a1008">${esc(title)}</h1>${body}${button}</div>
<p style="font-size:12px;color:#8a817a;margin:18px 4px 0;line-height:1.6">You're getting this because you have a KALKI account. Questions? Reply to this email or visit ${esc(SITE.url)}/support.</p>
</div></body></html>`;
  const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [title, "", ...paragraphs.map(strip), ...(cta ? ["", `${cta.label}: ${cta.url}`] : [])].join("\n");
  return { html, text };
}

export function paymentReceiptEmail(v: { name: string; planName: string; amount: string; renewsOn: string; founderNumber?: number }) {
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  const founderLine = v.founderNumber
    ? [`<strong>Founders Circle #${v.founderNumber} / 100:</strong> As one of KALKI's first 100 paid members, you unlocked a 1-on-1 online meet with founder Maher Bhatt. Open your <a href="${esc(`${SITE.url}/account`)}" style="color:#b85b00">account page</a> to share your preferred time or join your scheduled call.`]
    : [];
  return {
    subject: v.founderNumber ? `Welcome to KALKI ${v.planName} (Founders Circle #${v.founderNumber}/100)` : `Your KALKI ${v.planName} payment receipt`,
    ...layout("Payment received, thank you", [
      hi,
      `We've received <strong>${esc(v.amount)}</strong> for KALKI <strong>${esc(v.planName)}</strong>. Your plan is active${v.renewsOn ? ` and renews on <strong>${esc(v.renewsOn)}</strong>` : ""}.`,
      ...founderLine,
      "Your receipt is in your account, where you can view or print it any time. This is a payment receipt, not a GST tax invoice.",
      "Refunds: you can ask for a full refund within 24 hours of your first payment. After that, payments are not refunded, but you can cancel any time and keep your plan until the end of the period you paid for.",
    ], { label: "View your receipts", url: `${SITE.url}/account/invoices` }),
  };
}

export function cancelledEmail(v: { name: string; planName: string; until: string }) {
  const hi = v.name ? `Hi ${esc(v.name)},` : "Hi,";
  return {
    subject: `Your KALKI ${v.planName} subscription is cancelled`,
    ...layout("Subscription cancelled", [
      hi,
      `Your KALKI ${esc(v.planName)} subscription is cancelled and you won't be charged again.${v.until ? ` You keep ${esc(v.planName)} until <strong>${esc(v.until)}</strong>, then your account moves to Free.` : ""}`,
      "Your chats, memories and settings stay as they are. You can subscribe again whenever you like.",
    ], { label: "Manage your plan", url: `${SITE.url}/account` }),
  };
}
