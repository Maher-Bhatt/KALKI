import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { cancelledEmail, emailConfigured, paymentReceiptEmail, sendEmail } from "../lib/email.ts";
import { SITE } from "../lib/site.ts";

const originalEnv = process.env;

beforeEach(() => {
  process.env = Object.fromEntries(
    Object.entries(originalEnv).filter(
      ([name]) => !["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_REPLY_TO"].includes(name),
    ),
  );
});

afterEach(() => {
  process.env = originalEnv;
});

test("paymentReceiptEmail points to /account/invoices and escapes HTML inputs", () => {
  const mail = paymentReceiptEmail({
    name: 'Asha <script>"test"',
    planName: "Pro & Ultra",
    amount: "₹299",
    renewsOn: "16 Jan 2027",
    founderNumber: 12,
  });

  assert.equal(mail.subject, "Welcome to KALKI Pro & Ultra (Founders Circle #12/100)");
  assert.ok(mail.html.includes(`${SITE.url}/account/invoices`), "expected /account/invoices link in HTML");
  assert.ok(mail.text.includes(`${SITE.url}/account/invoices`), "expected /account/invoices link in plain text");
  assert.equal(mail.html.includes("/account/receipts\""), false);
  assert.equal(mail.html.includes("<script>"), false);
  assert.ok(mail.html.includes("Asha &lt;script&gt;&quot;test&quot;"));
  assert.ok(mail.html.includes("Pro &amp; Ultra"));
  assert.ok(mail.html.includes("Founders Circle #12 / 100"));
});

test("cancelledEmail links to /account and formats end date", () => {
  const mail = cancelledEmail({
    name: "Rohan",
    planName: "Ultra",
    until: "31 Dec 2026",
  });

  assert.equal(mail.subject, "Your KALKI Ultra subscription is cancelled");
  assert.ok(mail.html.includes(`${SITE.url}/account`));
  assert.ok(mail.html.includes("31 Dec 2026"));
  assert.ok(mail.text.includes("Rohan"));
});

test("sendEmail skips cleanly when Resend env vars are missing and validates addresses", async (t) => {
  let called = 0;
  t.mock.method(globalThis, "fetch", async () => {
    called += 1;
    return new Response("{}", { status: 200 });
  });

  assert.equal(emailConfigured(), false);
  const skipped = await sendEmail({
    to: "user@example.com",
    subject: "Test",
    html: "<p>Hi</p>",
    text: "Hi",
  });
  assert.deepEqual(skipped, { ok: false, skipped: true });
  assert.equal(called, 0);

  process.env.RESEND_API_KEY = "re_test_123";
  process.env.EMAIL_FROM = "KALKI Billing <billing@getkalki.xyz>";
  assert.equal(emailConfigured(), true);

  const invalid = await sendEmail({
    to: "not an email",
    subject: "Test",
    html: "<p>Hi</p>",
    text: "Hi",
  });
  assert.deepEqual(invalid, { ok: false, error: "bad address" });
  assert.equal(called, 0);
});

test("sendEmail posts Resend payload with capped Idempotency-Key and handles HTTP errors", async (t) => {
  process.env.RESEND_API_KEY = "re_test_123";
  process.env.EMAIL_FROM = "KALKI Billing <billing@getkalki.xyz>";
  process.env.EMAIL_REPLY_TO = "support@getkalki.xyz";

  const seen: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: JSON.parse(String(init?.body ?? "{}")),
    });
    if (seen.length === 1) return new Response('{"id":"email_1"}', { status: 200 });
    return new Response("upstream error", { status: 502 });
  });

  const longKey = "k".repeat(300);
  const okRes = await sendEmail({
    to: "buyer@example.com",
    subject: "Receipt",
    html: "<p>Paid</p>",
    text: "Paid",
    idempotencyKey: longKey,
  });
  assert.deepEqual(okRes, { ok: true });
  assert.equal(seen[0].url, "https://api.resend.com/emails");
  assert.equal(seen[0].headers["Idempotency-Key"]?.length, 256);
  assert.equal(seen[0].body.from, "KALKI Billing <billing@getkalki.xyz>");
  assert.equal(seen[0].body.reply_to, "support@getkalki.xyz");
  assert.deepEqual(seen[0].body.to, ["buyer@example.com"]);

  const errRes = await sendEmail({
    to: "buyer@example.com",
    subject: "Receipt",
    html: "<p>Paid</p>",
    text: "Paid",
  });
  assert.deepEqual(errRes, { ok: false, error: "HTTP 502" });
});
