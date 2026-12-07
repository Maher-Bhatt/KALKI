import "server-only";
import { neon } from "@neondatabase/serverless";
import { aggregateFunnelRows, emptyFunnelSummary, type FunnelEvent, type FunnelSummary } from "@/lib/funnelCore";

let ready: Promise<void> | null = null;

function db() {
  const url = process.env.DATABASE_URL;
  return url ? neon(url) : null;
}

function ensureTable(): Promise<void> {
  const sql = db();
  if (!sql) return Promise.resolve();
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_funnel_daily (
      day   TEXT    NOT NULL,
      event TEXT    NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, event)
    )`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Records one anonymous daily conversion count; fails silently when Neon is unavailable. */
export async function recordFunnelEvent(event: FunnelEvent, now = Date.now()): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    await ensureTable();
    await sql`INSERT INTO kalki_funnel_daily (day, event, count) VALUES (${day}, ${event}, 1)
              ON CONFLICT (day, event) DO UPDATE SET count = kalki_funnel_daily.count + 1`;
    return true;
  } catch {
    return false;
  }
}

/** Loads the last 30 days of aggregate funnel counts for /admin. */
export async function loadFunnelSummary(days30: readonly string[]): Promise<FunnelSummary> {
  const sql = db();
  if (!sql || days30.length === 0) return emptyFunnelSummary(days30);
  try {
    await ensureTable();
    const rows = (await sql`SELECT day, event, count FROM kalki_funnel_daily WHERE day >= ${days30[0]}`) as Array<{
      day: string;
      event: string;
      count: number | string;
    }>;
    return aggregateFunnelRows(rows, days30);
  } catch {
    return emptyFunnelSummary(days30);
  }
}
