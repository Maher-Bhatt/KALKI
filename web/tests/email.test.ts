import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import {
  cancelledEmail,
  emailConfigured,
  foundersMeetScheduledEmail,
  giftedPlanEmail,
  marketplaceReceiptEmail,
  marketplaceRefundEmail,
  paymentReceiptEmail,
  sendEmail,
  sendEmailBatch,
} from "../lib/email.ts";
import {
  claimEmailDelivery,
  markEmailFailed,
  markEmailSent,
  updateDeliveryStatusByResendId,
} from "../lib/emailDeliveries.ts";
import { SITE } from "../lib/site.ts";

const originalEnv = process.env;

beforeEach(() => {
  process.env = Object.fromEntries(
    Object.entries(originalEnv).filter(
      ([name]) => !["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_REPLY_TO", "DATABASE_URL"].includes(name),
    ),
  );
});

afterEach(() => {
  process.env = originalEnv;
});

function createFakeDeliveriesDb() {
  type Row = {
    dedupe_key: string;
    kind: string;
    campaign_id: string | null;
    user_id: string | null;
    recipient_email: string;
    subject: string;
    status: string;
    resend_id: string | null;
    error: string | null;
    sent_at: number | null;
    created_at: number;
    updated_at: number;
  };
  const rows = new Map<string, Row>();
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    if (q.startsWith("INSERT INTO kalki_email_deliveries")) {
      const [dedupe_key, kind, campaign_id, user_id, recipient_email, subject, created_at, updated_at] = values as [
        string, string, string | null, string | null, string, string, number, number,
      ];
      if (rows.has(dedupe_key)) return Promise.resolve([]);
      rows.set(dedupe_key, {
        dedupe_key, kind, campaign_id, user_id, recipient_email, subject,
        status: "claimed", resend_id: null, error: null, sent_at: null, created_at, updated_at,
      });
      return Promise.resolve([{ dedupe_key }]);
    }
    if (q.startsWith("UPDATE kalki_email_deliveries SET status = 'claimed'")) {
      const [recipient_email, subject, now, dedupe_key, staleBefore] = values as [string, string, number, string, number];
      const existing = rows.get(dedupe_key);
      if (existing && (existing.status === "failed" || (existing.status === "claimed" && existing.updated_at <= staleBefore))) {
        existing.status = "claimed";
        existing.recipient_email = recipient_email;
        existing.subject = subject;
        existing.error = null;
        existing.updated_at = now;
        return Promise.resolve([{ dedupe_key }]);
      }
      return Promise.resolve([]);
    }
    if (q.startsWith("SELECT status FROM kalki_email_deliveries")) {
      const existing = rows.get(values[0] as string);
      return Promise.resolve(existing ? [{ status: existing.status }] : []);
    }
    if (q.startsWith("UPDATE kalki_email_deliveries SET status = 'sent'")) {
      const [resend_id, sent_at, updated_at, dedupe_key] = values as [string | null, number, number, string];
      const existing = rows.get(dedupe_key);
      if (existing) {
        existing.status = "sent";
        existing.resend_id = resend_id;
        existing.error = null;
        existing.sent_at = sent_at;
        existing.updated_at = updated_at;
      }
      return Promise.resolve([]);
    }
    if (q.startsWith("UPDATE kalki_email_deliveries SET status = 'failed'")) {
      const [error, updated_at, dedupe_key] = values as [string, number, string];
      const existing = rows.get(dedupe_key);
      if (existing) {
        existing.status = "failed";
        existing.error = error;
        existing.updated_at = updated_at;
      }
      return Promise.resolve([]);
    }
    if (q.startsWith("UPDATE kalki_email_deliveries SET status = ?")) {
      const [status, errorMsg, updated_at, resend_id] = values as [string, string | null, number, string];
      for (const r of rows.values()) {
        if (r.resend_id === resend_id) {
          r.status = status;
          if (errorMsg) r.error = errorMsg;
          r.updated_at = updated_at;
          return Promise.resolve([{ user_id: r.user_id, recipient_email: r.recipient_email }]);
        }
      }
      return Promise.resolve([]);
    }
    return Promise.resolve([]);
  }) as unknown as NeonQueryFunction<false, false>;
  return { sql, rows };
}

test("paymentReceiptEmail points to receipt or /account/invoices and escapes HTML", () => {
  const mail = paymentReceiptEmail({
    name: 'Asha <script>"test"',
    planName: "Pro & Ultra",
    amount: "₹299",
    renewsOn: "16 Jan 2027",
    founderNumber: 12,
    receiptId: "inv_ABC123",
    receiptNumber: "KAL-2026-00012",
  });

  assert.equal(mail.subject, "Welcome to KALKI Pro & Ultra (Founders Circle #12/100)");
  assert.ok(mail.html.includes(`${SITE.url}/account/receipts/inv_ABC123`));
  assert.ok(mail.html.includes("KAL-2026-00012"));
  assert.equal(mail.html.includes("<script>"), false);
  assert.ok(mail.html.includes("Asha &lt;script&gt;&quot;test&quot;"));

  const fallbackMail = paymentReceiptEmail({ name: "Rohan", planName: "Pro", amount: "₹299", renewsOn: "" });
  assert.ok(fallbackMail.html.includes(`${SITE.url}/account/invoices`));
});

test("lifecycle email builders include escaped copy and valid URLs", () => {
  const cancelled = cancelledEmail({ name: "Rohan", planName: "Ultra", until: "31 Dec 2026" });
  assert.ok(cancelled.html.includes(`${SITE.url}/account`));

  const mk = marketplaceReceiptEmail({
    name: "Asha",
    itemName: "Kyoto Blossom <Glass>",
    kindTitle: "Live Theme",
    amount: "₹129",
    receiptNumber: "KAL-2026-00021",
    orderId: "order_999",
  });
  assert.ok(mk.html.includes(`${SITE.url}/account/receipts/order_999`));
  assert.ok(mk.html.includes("Kyoto Blossom &lt;Glass&gt;"));

  const refund = marketplaceRefundEmail({ name: "Asha", itemName: "Kyoto", amount: "₹129", orderId: "order_999" });
  assert.ok(refund.html.includes(`${SITE.url}/account/invoices`));

  const meet = foundersMeetScheduledEmail({ name: "Asha", memberNumber: 7, meetStatus: "scheduled", meetUrl: "https://meet.google.com/abc-def" });
  assert.ok(meet.html.includes("https://meet.google.com/abc-def"));

  const gift = giftedPlanEmail({ name: "Asha", planName: "Ultra", until: "16 Mar 2027" });
  assert.ok(gift.html.includes("16 Mar 2027"));
});

test("sendEmail supports attachments and headers, while sendEmailBatch enforces no attachments & max 100", async (t) => {
  process.env.RESEND_API_KEY = "re_test_123";
  process.env.EMAIL_FROM = "KALKI Billing <billing@getkalki.xyz>";

  const requests: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: JSON.parse(String(init?.body ?? "{}")),
    });
    if (String(url).endsWith("/batch")) {
      return new Response('{"data":[{"id":"re_b1"},{"id":"re_b2"}]}', { status: 200 });
    }
    return new Response('{"id":"re_single_1"}', { status: 200 });
  });

  assert.equal(emailConfigured(), true);
  const singleRes = await sendEmail({
    to: "buyer@example.com",
    subject: "PDF Receipt",
    html: "<p>Attached</p>",
    text: "Attached",
    idempotencyKey: "receipt:sub:inv_123",
    attachments: [{ filename: "receipt.pdf", content: "JVBERi0=", contentType: "application/pdf" }],
    tags: [{ name: "kind", value: "subscription_receipt" }],
  });
  assert.deepEqual(singleRes, { ok: true, id: "re_single_1" });
  const bodyObj = requests[0].body as Record<string, unknown>;
  assert.ok(Array.isArray(bodyObj.attachments));

  const badBatch = await sendEmailBatch([
    {
      to: "a@example.com",
      subject: "Bad",
      html: "<p>x</p>",
      text: "x",
      attachments: [{ filename: "r.pdf", content: "AA==" }],
    },
  ]);
  assert.equal(badBatch.ok, false);
  assert.match(badBatch.error || "", /attachments/i);

  const okBatch = await sendEmailBatch(
    [
      { to: "a@example.com", subject: "Hi A", html: "<p>A</p>", text: "A" },
      { to: "b@example.com", subject: "Hi B", html: "<p>B</p>", text: "B" },
    ],
    { idempotencyKey: "camp:c1:chunk:0" },
  );
  assert.deepEqual(okBatch, { ok: true, ids: ["re_b1", "re_b2"] });
  assert.equal(requests[1].url, "https://api.resend.com/emails/batch");
  assert.equal(requests[1].headers["Idempotency-Key"], "camp:c1:chunk:0");
});

test("email delivery tracking prevents duplicate verify+webhook sends, retries failed claims, and fails closed without DB", async () => {
  const noDbClaim = await claimEmailDelivery(
    { dedupeKey: "receipt:sub:inv_1", kind: "subscription_receipt", recipientEmail: "a@b.com", subject: "R" },
    null,
  );
  assert.deepEqual(noDbClaim, { claimed: false, reason: "no_db" });

  const { sql, rows } = createFakeDeliveriesDb();
  const c1 = await claimEmailDelivery(
    { dedupeKey: "receipt:sub:inv_1", kind: "subscription_receipt", userId: "user_1", recipientEmail: "a@b.com", subject: "R" },
    sql,
  );
  assert.deepEqual(c1, { claimed: true });

  // Concurrent webhook verify while claim is active is blocked (in_flight)
  const c2 = await claimEmailDelivery(
    { dedupeKey: "receipt:sub:inv_1", kind: "subscription_receipt", userId: "user_1", recipientEmail: "a@b.com", subject: "R" },
    sql,
  );
  assert.deepEqual(c2, { claimed: false, reason: "in_flight" });

  // Failure allows subsequent retry
  await markEmailFailed("receipt:sub:inv_1", "timeout", sql);
  const c3 = await claimEmailDelivery(
    { dedupeKey: "receipt:sub:inv_1", kind: "subscription_receipt", userId: "user_1", recipientEmail: "a@b.com", subject: "R" },
    sql,
  );
  assert.deepEqual(c3, { claimed: true });

  // Success locks future duplicate webhooks
  await markEmailSent("receipt:sub:inv_1", "re_12345", sql);
  const c4 = await claimEmailDelivery(
    { dedupeKey: "receipt:sub:inv_1", kind: "subscription_receipt", userId: "user_1", recipientEmail: "a@b.com", subject: "R" },
    sql,
  );
  assert.deepEqual(c4, { claimed: false, reason: "already_sent" });

  const bounce = await updateDeliveryStatusByResendId("re_12345", "bounced", "550 unknown user", sql);
  assert.deepEqual(bounce, { userId: "user_1", recipientEmail: "a@b.com" });
  assert.equal(rows.get("receipt:sub:inv_1")?.status, "bounced");
});
