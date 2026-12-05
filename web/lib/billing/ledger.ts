import "server-only";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

/**
 * Billing ledger (KSEC-08). Two small Postgres tables on the existing Neon database:
 *
 *   kalki_billing_events  one row per Razorpay webhook event id that was applied, so a
 *                         duplicate delivery is acknowledged without being applied twice.
 *   kalki_billing_locks   a short per-account lease, so the webhook, checkout verification and
 *                         cancellation never read-modify-write the same billing record at once
 *                         (the record itself lives in Clerk, which has no transactions).
 *
 * Without DATABASE_URL both are no-ops and billing works as before (the freshness check in
 * applySubscription still rejects older events).
 */

let ready: Promise<void> | null = null;

function db() {
  const url = process.env.DATABASE_URL;
  return url ? neon(url) : null;
}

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

const LEASE_MS = 20_000;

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
