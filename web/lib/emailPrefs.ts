import "server-only";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import { getNeonDb } from "./db.ts";
import { escEmailHtml } from "./email.ts";
import { signUnsubscribeToken, type UnsubscribeScope } from "./emailTokens.ts";
import { LEGAL } from "./legal.ts";
import { SITE } from "./site.ts";

export interface EmailPrefs {
  userId: string;
  email: string;
  marketingOptIn: boolean;
  reviewOptIn: boolean;
  bounced: boolean;
  complained: boolean;
  consentSource: string | null;
  consentAt: number | null;
  lastReviewAskedAt: number | null;
  unsubscribedAt: number | null;
  updatedAt: number;
  needsBannerPrompt: boolean;
}

let ready: Promise<void> | null = null;

export async function ensureEmailPrefsSchema(dbOverride?: NeonQueryFunction<false, false> | null): Promise<NeonQueryFunction<false, false> | null> {
  const sql = dbOverride ?? getNeonDb();
  if (!sql) return null;
  if (!dbOverride) {
    ready ??= (async () => {
      await sql`CREATE TABLE IF NOT EXISTS kalki_email_prefs (
        user_id              TEXT PRIMARY KEY,
        email                TEXT NOT NULL,
        marketing_opt_in     BOOLEAN NOT NULL DEFAULT FALSE,
        review_opt_in        BOOLEAN NOT NULL DEFAULT FALSE,
        bounced              BOOLEAN NOT NULL DEFAULT FALSE,
        complained           BOOLEAN NOT NULL DEFAULT FALSE,
        consent_source       TEXT,
        consent_at           BIGINT,
        last_review_asked_at BIGINT,
        unsubscribed_at      BIGINT,
        updated_at           BIGINT NOT NULL
      )`;
      await sql`CREATE INDEX IF NOT EXISTS kalki_email_prefs_email_idx ON kalki_email_prefs (LOWER(email))`;
      await sql`CREATE INDEX IF NOT EXISTS kalki_email_prefs_eligible_idx ON kalki_email_prefs (marketing_opt_in, review_opt_in, bounced, complained)`;
    })().catch((err) => {
      ready = null;
      throw err;
    });
    await ready;
  }
  return sql;
}

function defaultPrefs(userId: string, email: string): EmailPrefs {
  return {
    userId,
    email,
    marketingOptIn: false,
    reviewOptIn: false,
    bounced: false,
    complained: false,
    consentSource: null,
    consentAt: null,
    lastReviewAskedAt: null,
    unsubscribedAt: null,
    updatedAt: 0,
    needsBannerPrompt: true,
  };
}

function mapRow(r: Record<string, unknown>): EmailPrefs {
  const consentAt = r.consent_at != null ? Number(r.consent_at) : null;
  const unsubscribedAt = r.unsubscribed_at != null ? Number(r.unsubscribed_at) : null;
  const bounced = Boolean(r.bounced);
  const complained = Boolean(r.complained);
  return {
    userId: String(r.user_id ?? ""),
    email: String(r.email ?? ""),
    marketingOptIn: Boolean(r.marketing_opt_in),
    reviewOptIn: Boolean(r.review_opt_in),
    bounced,
    complained,
    consentSource: r.consent_source ? String(r.consent_source) : null,
    consentAt,
    lastReviewAskedAt: r.last_review_asked_at != null ? Number(r.last_review_asked_at) : null,
    unsubscribedAt,
    updatedAt: Number(r.updated_at ?? 0),
    needsBannerPrompt: consentAt === null && unsubscribedAt === null && !bounced && !complained,
  };
}

export async function getEmailPrefs(
  userId: string,
  email = "",
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<EmailPrefs> {
  const sql = await ensureEmailPrefsSchema(dbOverride).catch(() => null);
  if (!sql || !userId) return defaultPrefs(userId, email);
  const rows = (await sql`
    SELECT user_id, email, marketing_opt_in, review_opt_in, bounced, complained,
           consent_source, consent_at, last_review_asked_at, unsubscribed_at, updated_at
    FROM kalki_email_prefs
    WHERE user_id = ${userId}
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  if (!rows[0]) return defaultPrefs(userId, email);
  return mapRow(rows[0]);
}

export async function updateEmailPrefs(
  params: {
    userId: string;
    email: string;
    marketingOptIn?: boolean;
    reviewOptIn?: boolean;
    consentSource?: string;
    dismissOnly?: boolean;
  },
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<EmailPrefs | null> {
  const sql = await ensureEmailPrefsSchema(dbOverride).catch(() => null);
  if (!sql || !params.userId) return null;
  const now = Date.now();
  const existing = await getEmailPrefs(params.userId, params.email, dbOverride);
  const nextMarketing = params.dismissOnly
    ? existing.marketingOptIn
    : params.marketingOptIn ?? existing.marketingOptIn;
  const nextReview = params.dismissOnly
    ? existing.reviewOptIn
    : params.reviewOptIn ?? existing.reviewOptIn;
  const clearingUnsub = (nextMarketing || nextReview) && !params.dismissOnly ? null : existing.unsubscribedAt;
  const source = (params.consentSource || (params.dismissOnly ? "banner_dismissed" : "account")).slice(0, 64);

  const rows = (await sql`
    INSERT INTO kalki_email_prefs (
      user_id, email, marketing_opt_in, review_opt_in, consent_source, consent_at, unsubscribed_at, updated_at
    ) VALUES (
      ${params.userId}, ${params.email}, ${nextMarketing}, ${nextReview}, ${source}, ${now}, ${clearingUnsub}, ${now}
    )
    ON CONFLICT (user_id) DO UPDATE SET
      email = EXCLUDED.email,
      marketing_opt_in = EXCLUDED.marketing_opt_in,
      review_opt_in = EXCLUDED.review_opt_in,
      consent_source = EXCLUDED.consent_source,
      consent_at = COALESCE(kalki_email_prefs.consent_at, EXCLUDED.consent_at),
      unsubscribed_at = ${clearingUnsub},
      updated_at = EXCLUDED.updated_at
    RETURNING user_id, email, marketing_opt_in, review_opt_in, bounced, complained,
              consent_source, consent_at, last_review_asked_at, unsubscribed_at, updated_at
  `) as Array<Record<string, unknown>>;
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function applyUnsubscribe(
  params: { userId: string; email: string; scope: UnsubscribeScope },
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<EmailPrefs | null> {
  const sql = await ensureEmailPrefsSchema(dbOverride).catch(() => null);
  if (!sql || !params.userId) return null;
  const now = Date.now();
  const keepMarketing = params.scope === "review" ? null : false;
  const keepReview = params.scope === "marketing" ? null : false;
  const existing = await getEmailPrefs(params.userId, params.email, dbOverride);
  const nextMarketing = keepMarketing === false ? false : existing.marketingOptIn;
  const nextReview = keepReview === false ? false : existing.reviewOptIn;

  const rows = (await sql`
    INSERT INTO kalki_email_prefs (
      user_id, email, marketing_opt_in, review_opt_in, consent_source, unsubscribed_at, updated_at
    ) VALUES (
      ${params.userId}, ${params.email}, ${nextMarketing}, ${nextReview}, ${`unsubscribe:${params.scope}`}, ${now}, ${now}
    )
    ON CONFLICT (user_id) DO UPDATE SET
      marketing_opt_in = ${nextMarketing},
      review_opt_in = ${nextReview},
      consent_source = ${`unsubscribe:${params.scope}`},
      unsubscribed_at = ${now},
      updated_at = ${now}
    RETURNING user_id, email, marketing_opt_in, review_opt_in, bounced, complained,
              consent_source, consent_at, last_review_asked_at, unsubscribed_at, updated_at
  `) as Array<Record<string, unknown>>;
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function suppressEmailAddress(
  params: { email?: string | null; userId?: string | null; reason: "bounced" | "complained" },
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<void> {
  const sql = await ensureEmailPrefsSchema(dbOverride).catch(() => null);
  if (!sql) return;
  const now = Date.now();
  const isBounce = params.reason === "bounced";
  const isComplaint = params.reason === "complained";
  const cleanEmail = (params.email || "").trim().toLowerCase();

  if (params.userId) {
    await sql`
      INSERT INTO kalki_email_prefs (
        user_id, email, marketing_opt_in, review_opt_in, bounced, complained, consent_source, unsubscribed_at, updated_at
      ) VALUES (
        ${params.userId}, ${cleanEmail}, FALSE, FALSE, ${isBounce}, ${isComplaint}, ${`webhook:${params.reason}`}, ${now}, ${now}
      )
      ON CONFLICT (user_id) DO UPDATE SET
        marketing_opt_in = FALSE,
        review_opt_in = FALSE,
        bounced = kalki_email_prefs.bounced OR ${isBounce},
        complained = kalki_email_prefs.complained OR ${isComplaint},
        updated_at = ${now}
    `;
  }
  if (cleanEmail) {
    await sql`
      UPDATE kalki_email_prefs
      SET marketing_opt_in = FALSE,
          review_opt_in = FALSE,
          bounced = bounced OR ${isBounce},
          complained = complained OR ${isComplaint},
          updated_at = ${now}
      WHERE LOWER(email) = ${cleanEmail}
    `;
  }
}

export async function stampLastReviewAsked(
  userIds: string[],
  askedAtMs = Date.now(),
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<void> {
  const sql = await ensureEmailPrefsSchema(dbOverride).catch(() => null);
  if (!sql || !userIds.length) return;
  await sql`
    UPDATE kalki_email_prefs
    SET last_review_asked_at = ${askedAtMs},
        updated_at = ${askedAtMs}
    WHERE user_id = ANY(${userIds})
  `;
}

export function legalMailingAddress(): string {
  return (process.env.KALKI_LEGAL_ADDRESS || LEGAL.address || "Gujarat, India").trim();
}

export function buildNonBillingUnsubscribeMeta(params: {
  userId: string;
  email: string;
  scope: UnsubscribeScope;
  secretOverride?: string;
}): { headers: Record<string, string>; footerHtml: string; unsubscribeUrl: string | null } {
  const token = signUnsubscribeToken(params, params.secretOverride);
  const addr = escEmailHtml(legalMailingAddress());
  const manageUrl = `${SITE.url}/account`;
  if (!token) {
    return {
      headers: {},
      unsubscribeUrl: null,
      footerHtml: `Sent by KALKI (${addr}). Manage email preferences any time in <a href="${escEmailHtml(manageUrl)}" style="color:#b85b00">your account</a>.`,
    };
  }
  const apiUrl = `${SITE.url}/api/email/unsubscribe?token=${encodeURIComponent(token)}`;
  const webUrl = `${SITE.url}/unsubscribe?token=${encodeURIComponent(token)}`;
  return {
    unsubscribeUrl: webUrl,
    headers: {
      "List-Unsubscribe": `<${apiUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    footerHtml: `Sent by KALKI (${addr}). <a href="${escEmailHtml(webUrl)}" style="color:#b85b00">Unsubscribe with one click</a> or update settings in <a href="${escEmailHtml(manageUrl)}" style="color:#b85b00">your account</a>.`,
  };
}
