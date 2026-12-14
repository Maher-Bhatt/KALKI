import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let cachedUrl: string | undefined;
let cachedSql: NeonQueryFunction<false, false> | null = null;

/** Returns a memoized Neon HTTP SQL client for DATABASE_URL, or null when unconfigured. */
export function getNeonDb(): NeonQueryFunction<false, false> | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (cachedSql && cachedUrl === url) return cachedSql;
  cachedUrl = url;
  cachedSql = neon(url);
  return cachedSql;
}

/** Same as getNeonDb(), throwing when DATABASE_URL is required. */
export function requireNeonDb(): NeonQueryFunction<false, false> {
  const sql = getNeonDb();
  if (!sql) throw new Error("DATABASE_URL is not set.");
  return sql;
}

let redeemedTable: Promise<void> | undefined;
let redeemedPruneAt = 0;

/** Claims a verified desktop code once across all web instances. */
export async function claimDesktopCode(digest: string, expiresAt: number): Promise<boolean> {
  const sql = requireNeonDb();
  redeemedTable ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_redeemed_codes (
      code_digest TEXT PRIMARY KEY,
      expires_at TIMESTAMPTZ NOT NULL
    )`;
    await sql`CREATE INDEX IF NOT EXISTS kalki_redeemed_codes_expiry ON kalki_redeemed_codes (expires_at)`;
  })().catch((error) => {
    redeemedTable = undefined;
    throw error;
  });
  await redeemedTable;
  const now = Date.now();
  if (now >= redeemedPruneAt) {
    redeemedPruneAt = now + 10 * 60_000;
    try {
      await sql`DELETE FROM kalki_redeemed_codes WHERE expires_at <= NOW()`;
    } catch {
      redeemedPruneAt = 0;
    }
  }
  const claimed = await sql`INSERT INTO kalki_redeemed_codes (code_digest, expires_at)
    SELECT ${digest}, to_timestamp(${expiresAt}) WHERE to_timestamp(${expiresAt}) > NOW()
    ON CONFLICT (code_digest) DO NOTHING RETURNING code_digest`;
  return claimed.length === 1;
}
