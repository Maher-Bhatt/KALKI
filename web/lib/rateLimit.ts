import "server-only";
import { getNeonDb } from "@/lib/db";
import { analyticsRateKey } from "./analyticsRateKey.ts";

/**
 * Simple fixed-window rate limiter backed by Neon Postgres (zero extra services or cost).
 * Used on /api/desktop/* so abused tokens or IPs cannot hammer Clerk or Neon.
 */

let ready: Promise<void> | null = null;

const db = getNeonDb;

function ensureTable(): Promise<void> {
  const sql = db();
  if (!sql) return Promise.resolve();
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS kalki_rate_limits (
      bucket_key TEXT    PRIMARY KEY,
      count      INTEGER NOT NULL DEFAULT 1,
      expires_at BIGINT  NOT NULL
    )`;
    await sql`DELETE FROM kalki_rate_limits
              WHERE bucket_key LIKE 'desktop-telemetry:ip:%' OR bucket_key LIKE 'funnel:ip:%'`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : "unknown";
}

/**
 * Check and increment a rate-limit counter. Returns a 429 Response if exceeded, else null.
 * Fails open if Neon is unreachable so a transient DB blip doesn't lock out real users.
 */
export async function rateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
  userId?: string | null,
): Promise<Response | null> {
  const sql = db();
  if (!sql) return null;
  const now = Date.now();
  const key = scope === "desktop-telemetry" || scope === "funnel"
    ? analyticsRateKey(scope, clientIp(request), now, process.env.KALKI_DESKTOP_SECRET)
    : `${scope}:${userId ? `u:${userId}` : `ip:${clientIp(request)}`}`;
  try {
    await ensureTable();
    const rows = (await sql`
      INSERT INTO kalki_rate_limits (bucket_key, count, expires_at)
      VALUES (${key}, 1, ${now + windowMs})
      ON CONFLICT (bucket_key) DO UPDATE SET
        count = CASE
          WHEN kalki_rate_limits.expires_at <= ${now} THEN 1
          ELSE kalki_rate_limits.count + 1
        END,
        expires_at = CASE
          WHEN kalki_rate_limits.expires_at <= ${now} THEN ${now + windowMs}
          ELSE kalki_rate_limits.expires_at
        END
      RETURNING count, expires_at
    `) as Array<{ count: number; expires_at: string | number }>;

    // Opportunistically prune stale buckets (~1% of requests).
    if (Math.random() < 0.01) {
      void sql`DELETE FROM kalki_rate_limits WHERE expires_at <= ${now}`.catch(() => {});
    }

    const row = rows[0];
    if (row && Number(row.count) > limit) {
      const retryAfter = Math.max(1, Math.ceil((Number(row.expires_at) - now) / 1000));
      return Response.json(
        { error: "Too many requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" },
        },
      );
    }
    return null;
  } catch (error) {
    console.warn("rate limit check skipped", (error as Error).message);
    return null;
  }
}
