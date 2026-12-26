import type { NeonQueryFunction } from "@neondatabase/serverless";

export const GIFTS = ["cyberpunk-gold-pack", "pet-samurai-kuro"] as const;
type Sql = NeonQueryFunction<false, false>;
type Seat = { slot: number; fulfilled: boolean };

export function canEnroll(start: string | undefined, createdAt: number, now: number) {
  const opens = Date.parse(start ?? "");
  return Number.isFinite(opens) && createdAt >= opens && createdAt <= now;
}

export async function initGiftLedger(sql: Sql) {
  await sql`CREATE TABLE IF NOT EXISTS welcome_gifts_250 (
    user_id TEXT PRIMARY KEY,
    slot SMALLINT NOT NULL UNIQUE CHECK (slot BETWEEN 1 AND 50),
    reserved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    fulfilled BOOLEAN NOT NULL DEFAULT FALSE
  )`;
}

export async function giftSeat(sql: Sql, userId: string, enroll: boolean): Promise<Seat | null> {
  // Unique slots settle races across servers. Re-read on conflict so a repeated
  // request from the same account always returns its original reservation.
  for (let i = 0; i <= 50; i++) {
    const rows = await sql`SELECT slot, fulfilled FROM welcome_gifts_250 WHERE user_id = ${userId}`;
    if (rows[0]) return rows[0] as Seat;
    if (!enroll) return null;
    const inserted = await sql`WITH candidate AS (
      SELECT n FROM generate_series(1,50) AS n
      WHERE NOT EXISTS (SELECT 1 FROM welcome_gifts_250 WHERE slot = n)
      ORDER BY n LIMIT 1
    ), added AS (
      INSERT INTO welcome_gifts_250 (user_id, slot)
      SELECT ${userId}, n FROM candidate ON CONFLICT DO NOTHING RETURNING slot
    ) SELECT (SELECT slot FROM added) AS slot, EXISTS (SELECT FROM candidate) AS available`;
    if (inserted[0].slot) return { slot: inserted[0].slot, fulfilled: false };
    if (!inserted[0].available) return giftSeat(sql, userId, false);
  }
  throw new Error("Gift reservation busy");
}

export async function welcomeGift(
  sql: Sql, userId: string, enroll: boolean, claim: boolean,
  grant: (sku: typeof GIFTS[number], order: string) => Promise<void>,
) {
  const seat = await giftSeat(sql, userId, enroll && !claim);
  if (!seat) return "none";
  if (seat.fulfilled) return "claimed";
  if (!claim) return "available";
  // The caller holds the billing lock. Retry interrupted pairs with the same
  // two order IDs, including when the account write succeeded before a timeout.
  for (const sku of GIFTS) await grant(sku, "welcome250_" + seat.slot + "_" + sku);
  await sql`UPDATE welcome_gifts_250 SET fulfilled = TRUE WHERE user_id = ${userId}`;
  return "claimed";
}
