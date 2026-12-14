import "server-only";
import { isEligibleForAutoTrial, trialBilling, type Billing } from "@/lib/billing/core";
import { withBillingLock } from "@/lib/billing/ledger";
import { readBilling, writeBilling } from "@/lib/billing/razorpay";
import { getNeonDb } from "@/lib/db";

export { isEligibleForAutoTrial };

/**
 * Automatic one-time 3-day KALKI Ultra trial, enforced atomically in Neon Postgres (`kalki_trials`)
 * so no account can ever claim it twice across devices, serverless instances, or billing resets.
 */

let ready: Promise<void> | null = null;
const settledUsers = new Set<string>();

function markSettled(userId: string): void {
  settledUsers.add(userId);
  if (settledUsers.size > 5_000) settledUsers.delete(settledUsers.values().next().value as string);
}

export function ensureTrialSchema(): Promise<void> {
  const sql = getNeonDb();
  if (!sql) return Promise.resolve();
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_trials (
      user_id    TEXT   PRIMARY KEY,
      plan       TEXT   NOT NULL DEFAULT 'ultra',
      started_at BIGINT NOT NULL,
      ends_at    BIGINT NOT NULL,
      claimed_at BIGINT NOT NULL,
      source     TEXT   NOT NULL DEFAULT 'auto'
    )`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export interface TrialInfo {
  claimed: boolean;
  active: boolean;
  startedAt: number | null;
  endsAt: number | null;
}

/**
 * Ensures any signed-in free account that has never claimed a trial or paid before receives
 * a one-time 3-day Ultra trial. Idempotent, concurrency-safe via billing lock + PK constraint.
 */
export async function ensureUserTrial(
  userId: string,
  source: "web" | "desktop" | "account" = "web",
  knownBilling?: Billing | null,
): Promise<Billing | null> {
  if (knownBilling !== undefined && knownBilling !== null) {
    markSettled(userId);
    return knownBilling;
  }
  if (settledUsers.has(userId)) {
    return knownBilling !== undefined ? knownBilling : await readBilling(userId).catch(() => null);
  }

  const sql = getNeonDb();
  if (!sql) {
    return knownBilling !== undefined ? knownBilling : await readBilling(userId).catch(() => null);
  }

  try {
    await ensureTrialSchema();
    const existingRows = (await sql`SELECT started_at, ends_at FROM kalki_trials WHERE user_id = ${userId} LIMIT 1`) as Array<{
      started_at: number | string;
      ends_at: number | string;
    }>;
    if (existingRows.length > 0) {
      markSettled(userId);
      return knownBilling !== undefined ? knownBilling : await readBilling(userId).catch(() => null);
    }

    return await withBillingLock(userId, async () => {
      const current = await readBilling(userId);
      if (current !== null) {
        const now = Date.now();
        await sql`
          INSERT INTO kalki_trials (user_id, plan, started_at, ends_at, claimed_at, source)
          VALUES (${userId}, ${current.plan}, ${current.startedAt ?? now}, ${current.until}, ${now}, ${`existing:${current.provider}`})
          ON CONFLICT (user_id) DO NOTHING
        `.catch(() => undefined);
        markSettled(userId);
        return current;
      }

      const priorEvents = (await sql`
        SELECT 1 FROM kalki_billing_events WHERE user_id = ${userId} LIMIT 1
      `.catch(() => [])) as unknown[];
      if (priorEvents.length > 0) {
        const now = Date.now();
        await sql`
          INSERT INTO kalki_trials (user_id, plan, started_at, ends_at, claimed_at, source)
          VALUES (${userId}, 'ultra', ${now}, ${now}, ${now}, 'prior-paid')
          ON CONFLICT (user_id) DO NOTHING
        `.catch(() => undefined);
        markSettled(userId);
        return null;
      }

      const now = Date.now();
      const trial = trialBilling(now);
      const inserted = (await sql`
        INSERT INTO kalki_trials (user_id, plan, started_at, ends_at, claimed_at, source)
        VALUES (${userId}, ${trial.plan}, ${trial.startedAt ?? now}, ${trial.until}, ${now}, ${source})
        ON CONFLICT (user_id) DO NOTHING
        RETURNING user_id
      `) as Array<{ user_id: string }>;

      if (inserted.length === 0) {
        markSettled(userId);
        return await readBilling(userId).catch(() => null);
      }

      try {
        await writeBilling(userId, trial);
      } catch (err) {
        await sql`DELETE FROM kalki_trials WHERE user_id = ${userId} AND claimed_at = ${now}`.catch(() => undefined);
        throw err;
      }
      markSettled(userId);
      return trial;
    });
  } catch (err) {
    console.warn("[trial] auto-trial check skipped:", (err as Error).message);
    return knownBilling !== undefined ? knownBilling : await readBilling(userId).catch(() => null);
  }
}
