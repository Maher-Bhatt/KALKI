import "server-only";
import { randomUUID } from "node:crypto";
import { getNeonDb } from "@/lib/db";

/**
 * Billing ledger (KSEC-08). Three small Postgres tables on the existing Neon database:
 *
 *   kalki_billing_events  one row per Razorpay webhook event id that was applied, so a
 *                         duplicate delivery is acknowledged without being applied twice.
 *   kalki_billing_locks   a short per-account lease, so the webhook, checkout verification and
 *                         cancellation never read-modify-write the same billing record at once
 *                         (the record itself lives in Clerk, which has no transactions).
 *
 *   kalki_subscription_intents reserves one checkout per user before calling the provider.
 * Subscription creation requires the database even when other features run locally.
 */

let ready: Promise<void> | null = null;

const db = getNeonDb;

function ensureTables(): Promise<void> {
  const sql = db();
  if (!sql) return Promise.resolve();
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_billing_events (
      event_id     TEXT PRIMARY KEY,
      user_id      TEXT NOT NULL,
      event        TEXT NOT NULL,
      sub_id       TEXT NOT NULL,
      processed_at BIGINT NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS kalki_billing_locks (
      user_id    TEXT PRIMARY KEY,
      holder     TEXT NOT NULL,
      expires_at BIGINT NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS kalki_subscription_intents (
      user_id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL,
      subscription_id TEXT,
      expires_at BIGINT NOT NULL
    )`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** True if this webhook event id was already applied. */
export async function eventSeen(eventId: string): Promise<boolean> {
  const sql = db();
  if (!sql || !eventId) return false;
  await ensureTables();
  const rows = (await sql`SELECT 1 FROM kalki_billing_events WHERE event_id = ${eventId}`) as unknown[];
  return rows.length > 0;
}

/** Record an applied event (after the billing write succeeded). */
export async function markEvent(eventId: string, userId: string, event: string, subId: string): Promise<void> {
  const sql = db();
  if (!sql || !eventId) return;
  await ensureTables();
  await sql`INSERT INTO kalki_billing_events (event_id, user_id, event, sub_id, processed_at)
            VALUES (${eventId}, ${userId}, ${event.slice(0, 64)}, ${subId.slice(0, 64)}, ${Date.now()})
            ON CONFLICT (event_id) DO NOTHING`;
}

export class BillingBusy extends Error {
  constructor() {
    super("Another billing update for this account is in progress.");
  }
}

const LEASE_MS = 60_000;

/**
 * Run fn while holding this account's billing lease. Waits up to waitMs for another holder to
 * finish; throws BillingBusy if it doesn't (the webhook then answers 5xx and Razorpay retries).
 */
export async function withBillingLock<T>(userId: string, fn: () => Promise<T>, waitMs = 8_000): Promise<T> {
  const sql = db();
  if (!sql) return fn();
  await ensureTables();
  const holder = randomUUID();
  const deadline = Date.now() + waitMs;
  for (;;) {
    const now = Date.now();
    const rows = (await sql`
      INSERT INTO kalki_billing_locks (user_id, holder, expires_at) VALUES (${userId}, ${holder}, ${now + LEASE_MS})
      ON CONFLICT (user_id) DO UPDATE SET holder = ${holder}, expires_at = ${now + LEASE_MS}
        WHERE kalki_billing_locks.expires_at <= ${now}
      RETURNING holder`) as Array<{ holder: string }>;
    if (rows[0]?.holder === holder) break;
    if (Date.now() > deadline) throw new BillingBusy();
    await new Promise((r) => setTimeout(r, 250));
  }
  try {
    return await fn();
  } finally {
    await sql`DELETE FROM kalki_billing_locks WHERE user_id = ${userId} AND holder = ${holder}`.catch(() => undefined);
  }
}

/** Called under the account lease. Reserve before the network call, including ambiguous timeouts. */
export async function subscriptionIntent(userId: string, planId: string, now: number) {
  const sql = db();
  if (!sql) throw new Error("Subscription ledger unavailable");
  await ensureTables();
  const expires = now + 30 * 60;
  const reserved = await sql`INSERT INTO kalki_subscription_intents(user_id,plan_id,expires_at)
    VALUES (${userId},${planId},${expires})
    ON CONFLICT(user_id) DO NOTHING RETURNING user_id`;
  if (!reserved.length) {
    const [row] = await sql`SELECT plan_id,subscription_id,expires_at FROM kalki_subscription_intents WHERE user_id=${userId}`;
    if (!row) throw new BillingBusy();
    return { existing: true as const, id: String(row.subscription_id || ""), planId: String(row.plan_id), expires: Number(row.expires_at) };
  }
  return { existing: false as const, expires, async save(id: string) {
    const saved = await sql`UPDATE kalki_subscription_intents SET subscription_id=${id}
      WHERE user_id=${userId} AND expires_at=${expires} AND subscription_id IS NULL RETURNING user_id`;
    if (!saved.length) throw new BillingBusy();
  }};
}

export async function clearSubscriptionIntent(userId: string, expires: number) {
  const sql = db();
  if (!sql) throw new Error("Subscription ledger unavailable");
  await sql`DELETE FROM kalki_subscription_intents WHERE user_id=${userId} AND expires_at=${expires}`;
}
