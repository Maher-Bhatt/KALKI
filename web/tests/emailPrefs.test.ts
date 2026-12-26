import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import {
  applyUnsubscribe,
  buildNonBillingUnsubscribeMeta,
  getEmailPrefs,
  suppressEmailAddress,
  updateEmailPrefs,
} from "../lib/emailPrefs.ts";
import {
  maskEmailAddress,
  signUnsubscribeToken,
  verifyResendWebhookSignature,
  verifyUnsubscribeToken,
} from "../lib/emailTokens.ts";

const originalEnv = process.env;

beforeEach(() => {
  process.env = { ...originalEnv };
});

afterEach(() => {
  process.env = originalEnv;
});

function createFakePrefsDb() {
  type Row = {
    user_id: string;
    email: string;
    marketing_opt_in: boolean;
    review_opt_in: boolean;
    bounced: boolean;
    complained: boolean;
    consent_source: string | null;
    consent_at: number | null;
    last_review_asked_at: number | null;
    unsubscribed_at: number | null;
    updated_at: number;
  };
  const rows = new Map<string, Row>();
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    if (q.startsWith("SELECT user_id, email, marketing_opt_in")) {
      const r = rows.get(values[0] as string);
      return Promise.resolve(r ? [r] : []);
    }
    if (q.startsWith("INSERT INTO kalki_email_prefs") && q.includes("ON CONFLICT (user_id) DO UPDATE SET email")) {
      const [user_id, email, marketing_opt_in, review_opt_in, consent_source, now, clearingUnsub, updated_at, clearingUnsub2] = values as [
        string, string, boolean, boolean, string, number, number | null, number, number | null,
      ];
      const prev = rows.get(user_id);
      const next: Row = {
        user_id,
        email,
        marketing_opt_in,
        review_opt_in,
        bounced: prev?.bounced ?? false,
        complained: prev?.complained ?? false,
        consent_source,
        consent_at: prev?.consent_at ?? now,
        last_review_asked_at: prev?.last_review_asked_at ?? null,
        unsubscribed_at: clearingUnsub2 ?? clearingUnsub ?? null,
        updated_at,
      };
      rows.set(user_id, next);
      return Promise.resolve([next]);
    }
    if (q.startsWith("INSERT INTO kalki_email_prefs") && q.includes("unsubscribe")) {
      const [user_id, email, m1, r1, src1, unsubAt, upd1] = values as [
        string, string, boolean, boolean, string, number, number,
      ];
      const prev = rows.get(user_id);
      const next: Row = {
        user_id,
        email,
        marketing_opt_in: m1,
        review_opt_in: r1,
        bounced: prev?.bounced ?? false,
        complained: prev?.complained ?? false,
        consent_source: src1,
        consent_at: prev?.consent_at ?? null,
        last_review_asked_at: prev?.last_review_asked_at ?? null,
        unsubscribed_at: unsubAt,
        updated_at: upd1,
      };
      rows.set(user_id, next);
      return Promise.resolve([next]);
    }
    if (q.startsWith("INSERT INTO kalki_email_prefs") && q.includes("webhook:")) {
      const [user_id, email, isBounce, isComplaint] = values as [string, string, boolean, boolean];
      const prev = rows.get(user_id);
      rows.set(user_id, {
        user_id,
        email,
        marketing_opt_in: false,
        review_opt_in: false,
        bounced: Boolean(prev?.bounced || isBounce),
        complained: Boolean(prev?.complained || isComplaint),
        consent_source: `webhook:${isComplaint ? "complained" : "bounced"}`,
        consent_at: prev?.consent_at ?? null,
        last_review_asked_at: prev?.last_review_asked_at ?? null,
        unsubscribed_at: Date.now(),
        updated_at: Date.now(),
      });
      return Promise.resolve([]);
    }
    if (q.startsWith("UPDATE kalki_email_prefs SET marketing_opt_in = FALSE")) {
      const [isBounce, isComplaint, now, cleanEmail] = values as [boolean, boolean, number, string];
      for (const r of rows.values()) {
        if (r.email.toLowerCase() === cleanEmail) {
          r.marketing_opt_in = false;
          r.review_opt_in = false;
          r.bounced = r.bounced || isBounce;
          r.complained = r.complained || isComplaint;
          r.updated_at = now;
        }
      }
      return Promise.resolve([]);
    }
    return Promise.resolve([]);
  }) as unknown as NeonQueryFunction<false, false>;
  return { sql, rows };
}

test("unsubscribe tokens sign, verify, and fail closed on tampering or missing secret", () => {
  const secret = "test-unsubscribe-secret-32-bytes!";
  assert.equal(signUnsubscribeToken({ userId: "user_1", email: "a@b.com" }, ""), null);

  const tok = signUnsubscribeToken({ userId: "user_1", email: "User@Example.COM", scope: "marketing", iat: 1700000000 }, secret)!;
  assert.ok(tok.includes("."));

  const ok = verifyUnsubscribeToken(tok, secret, 1700000000);
  assert.equal(verifyUnsubscribeToken(tok, secret, 1700000000 + 90 * 86400).ok, false);
  assert.equal(verifyUnsubscribeToken(tok, secret, 1700000000 - 301).ok, false);
  assert.equal(signUnsubscribeToken({userId: "u", email: "a@b.com"}, "short"), null);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.payload.userId, "user_1");
    assert.equal(ok.payload.email, "user@example.com");
    assert.equal(ok.payload.scope, "marketing");
  }

  // Tamper payload character
  const [payloadB64, sigB64] = tok.split(".");
  const tampered = `${payloadB64.slice(0, -1)}${payloadB64.endsWith("A") ? "B" : "A"}.${sigB64}`;
  assert.equal(verifyUnsubscribeToken(tampered, secret, 1700000000).ok, false);
  assert.equal(verifyUnsubscribeToken(tok, "wrong-secret").ok, false);
  assert.equal(verifyUnsubscribeToken("not.a.valid.token", secret).ok, false);
  assert.equal(maskEmailAddress("maherbhatt@gmail.com"), "m*****@gmail.com");
});

test("Resend/Svix webhook verification enforces HMAC signature and 5-minute replay tolerance", () => {
  const rawKey = Buffer.from("super-secret-signing-key-bytes").toString("base64");
  const secret = `whsec_${rawKey}`;
  const svixId = "msg_123";
  const nowSec = 1_765_000_000;
  const rawBody = JSON.stringify({ type: "email.bounced", data: { email_id: "re_1", to: ["bad@example.com"] } });

  const sig = createHmac("sha256", Buffer.from(rawKey, "base64"))
    .update(`${svixId}.${nowSec}.${rawBody}`)
    .digest("base64");

  assert.equal(
    verifyResendWebhookSignature({
      rawBody,
      svixId,
      svixTimestamp: String(nowSec),
      svixSignature: `v1,${sig}`,
      secret,
      nowSec: nowSec + 120,
    }),
    true,
  );

  // Tampered body fails
  assert.equal(
    verifyResendWebhookSignature({
      rawBody: rawBody + " ",
      svixId,
      svixTimestamp: String(nowSec),
      svixSignature: `v1,${sig}`,
      secret,
      nowSec: nowSec + 10,
    }),
    false,
  );

  // Expired (> 300s) fails
  assert.equal(
    verifyResendWebhookSignature({
      rawBody,
      svixId,
      svixTimestamp: String(nowSec),
      svixSignature: `v1,${sig}`,
      secret,
      nowSec: nowSec + 305,
    }),
    false,
  );
});

test("email preferences default off, handle scoped unsubscribe, and suppress bounces/complaints", async () => {
  const { sql, rows } = createFakePrefsDb();

  // Existing users start with both marketing and review opted OUT
  const initial = await getEmailPrefs("user_1", "user1@example.com", sql);
  assert.equal(initial.marketingOptIn, false);
  assert.equal(initial.reviewOptIn, false);
  assert.equal(initial.needsBannerPrompt, true);

  // Opt in both
  const optedIn = await updateEmailPrefs(
    { userId: "user_1", email: "user1@example.com", marketingOptIn: true, reviewOptIn: true, consentSource: "account" },
    sql,
  );
  assert.equal(optedIn?.marketingOptIn, true);
  assert.equal(optedIn?.reviewOptIn, true);
  assert.equal(optedIn?.needsBannerPrompt, false);

  // Unsubscribe from review only keeps marketingOptIn active
  const reviewOff = await applyUnsubscribe({ userId: "user_1", email: "user1@example.com", scope: "review" }, sql);
  assert.equal(reviewOff?.marketingOptIn, true);
  assert.equal(reviewOff?.reviewOptIn, false);

  // Bounce immediately suppresses everything for that user & email
  await suppressEmailAddress({ userId: "user_1", email: "user1@example.com", reason: "bounced" }, sql);
  const stored = rows.get("user_1");
  assert.equal(stored?.bounced, true);
  assert.equal(stored?.marketing_opt_in, false);
  assert.equal(stored?.review_opt_in, false);

  // RFC 8058 headers + legal address included cleanly
  process.env.KALKI_LEGAL_ADDRESS = "Surat, Gujarat, India";
  const meta = buildNonBillingUnsubscribeMeta({
    userId: "user_1",
    email: "user1@example.com",
    scope: "all",
    secretOverride: "test-unsubscribe-secret-32-bytes!",
  });
  assert.equal(meta.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.ok(meta.headers["List-Unsubscribe"].includes("/api/email/unsubscribe?token="));
  assert.ok(meta.footerHtml.includes("Surat, Gujarat, India"));
  assert.ok(meta.footerHtml.includes("/unsubscribe?token="));
});

test("unsubscribe GET route never mutates prefs (scanner-safe GET -> confirmation -> POST)", async () => {
  const { readFileSync } = await import("node:fs");
  const routeSrc = readFileSync(new URL("../app/api/email/unsubscribe/route.ts", import.meta.url), "utf8");
  const getBlock = routeSrc.slice(routeSrc.indexOf("export async function GET"), routeSrc.indexOf("export async function POST"));
  const postBlock = routeSrc.slice(routeSrc.indexOf("export async function POST"));
  assert.equal(getBlock.includes("applyUnsubscribe"), false, "GET must never mutate unsubscribe state");
  assert.equal(postBlock.includes("applyUnsubscribe"), true, "POST performs unsubscribe");
});

