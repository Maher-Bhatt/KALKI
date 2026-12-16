import "server-only";
import { getNeonDb } from "./db.ts";
import type { NeonQueryFunction } from "@neondatabase/serverless";

export type DeliveryStatus = "claimed" | "sent" | "delivered" | "failed" | "bounced" | "complained" | "unknown";

const STALE_CLAIM_MS = 5 * 60_000;
let ready: Promise<void> | null = null;

export async function ensureDeliveriesSchema(dbOverride?: NeonQueryFunction<false, false> | null): Promise<NeonQueryFunction<false, false> | null> {
  const sql = dbOverride ?? getNeonDb();
  if (!sql) return null;
  if (!dbOverride) {
    ready ??= (async () => {
      await sql`CREATE TABLE IF NOT EXISTS kalki_email_deliveries (
        dedupe_key      TEXT PRIMARY KEY,
        kind            TEXT NOT NULL,
        campaign_id     TEXT,
        user_id         TEXT,
        recipient_email TEXT NOT NULL,
        subject         TEXT NOT NULL,
        status          TEXT NOT NULL,
        resend_id       TEXT,
        error           TEXT,
        sent_at         BIGINT,
        created_at      BIGINT NOT NULL,
        updated_at      BIGINT NOT NULL
      )`;
      await sql`CREATE INDEX IF NOT EXISTS kalki_email_deliveries_kind_idx ON kalki_email_deliveries (kind, created_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS kalki_email_deliveries_campaign_idx ON kalki_email_deliveries (campaign_id, status)`;
    })().catch((err) => {
      ready = null;
      throw err;
    });
    await ready;
  }
  return sql;
}

export async function claimEmailDelivery(
  params: {
    dedupeKey: string;
    kind: string;
    campaignId?: string | null;
    userId?: string | null;
    recipientEmail: string;
    subject: string;
  },
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<{ claimed: boolean; reason?: "no_db" | "already_sent" | "in_flight" }> {
  const sql = await ensureDeliveriesSchema(dbOverride).catch(() => null);
  if (!sql) return { claimed: false, reason: "no_db" };
  const now = Date.now();
  const inserted = (await sql`
    INSERT INTO kalki_email_deliveries (
      dedupe_key, kind, campaign_id, user_id, recipient_email, subject, status, created_at, updated_at
    ) VALUES (
      ${params.dedupeKey}, ${params.kind}, ${params.campaignId ?? null}, ${params.userId ?? null},
      ${params.recipientEmail}, ${params.subject}, 'claimed', ${now}, ${now}
    )
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING dedupe_key
  `) as Array<{ dedupe_key: string }>;
  if (inserted.length > 0) return { claimed: true };

  // Re-claim only if the previous attempt failed or its claim went stale (> 5 min).
  const staleBefore = now - STALE_CLAIM_MS;
  const reclaimed = (await sql`
    UPDATE kalki_email_deliveries
    SET status = 'claimed',
        recipient_email = ${params.recipientEmail},
        subject = ${params.subject},
        error = NULL,
        updated_at = ${now}
    WHERE dedupe_key = ${params.dedupeKey}
      AND (status = 'failed' OR (status = 'claimed' AND updated_at <= ${staleBefore}))
    RETURNING dedupe_key
  `) as Array<{ dedupe_key: string }>;
  if (reclaimed.length > 0) return { claimed: true };

  const cur = (await sql`SELECT status FROM kalki_email_deliveries WHERE dedupe_key = ${params.dedupeKey} LIMIT 1`) as Array<{ status?: string }>;
  const st = cur[0]?.status;
  return { claimed: false, reason: st === "claimed" ? "in_flight" : "already_sent" };
}

export async function markEmailSent(
  dedupeKey: string,
  resendId?: string | null,
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<void> {
  const sql = await ensureDeliveriesSchema(dbOverride).catch(() => null);
  if (!sql) return;
  const now = Date.now();
  await sql`
    UPDATE kalki_email_deliveries
    SET status = 'sent', resend_id = ${resendId ?? null}, error = NULL, sent_at = ${now}, updated_at = ${now}
    WHERE dedupe_key = ${dedupeKey}
  `;
}

export async function markEmailFailed(
  dedupeKey: string,
  errorMsg: string,
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<void> {
  const sql = await ensureDeliveriesSchema(dbOverride).catch(() => null);
  if (!sql) return;
  const now = Date.now();
  await sql`
    UPDATE kalki_email_deliveries
    SET status = 'failed', error = ${String(errorMsg || "").slice(0, 400)}, updated_at = ${now}
    WHERE dedupe_key = ${dedupeKey}
  `;
}

export async function updateDeliveryStatusByResendId(
  resendId: string,
  status: "delivered" | "bounced" | "complained",
  errorMsg?: string | null,
  dbOverride?: NeonQueryFunction<false, false> | null,
): Promise<{ userId: string | null; recipientEmail: string | null } | null> {
  const sql = await ensureDeliveriesSchema(dbOverride).catch(() => null);
  if (!sql || !resendId) return null;
  const now = Date.now();
  const rows = (await sql`
    UPDATE kalki_email_deliveries
    SET status = ${status},
        error = COALESCE(${errorMsg ?? null}, error),
        updated_at = ${now}
    WHERE resend_id = ${resendId}
    RETURNING user_id, recipient_email
  `) as Array<{ user_id?: string | null; recipient_email?: string | null }>;
  return rows[0] ? { userId: rows[0].user_id ?? null, recipientEmail: rows[0].recipient_email ?? null } : null;
}

export async function countMarketingSendsLast24h(dbOverride?: NeonQueryFunction<false, false> | null): Promise<number> {
  const sql = await ensureDeliveriesSchema(dbOverride).catch(() => null);
  if (!sql) throw new Error("Cannot verify the daily email limit.");
  const since = Date.now() - 24 * 3600_000;
  const rows = (await sql`
    SELECT COUNT(*)::int AS c
    FROM kalki_email_deliveries
    WHERE campaign_id IS NOT NULL
      AND status IN ('claimed', 'sent', 'delivered', 'unknown')
      AND created_at >= ${since}
  `) as Array<{ c: number | string }>;
  return Number(rows[0]?.c ?? 0);
}
