import "server-only";
import { neon } from "@neondatabase/serverless";

/**
 * Per-user daily AI quotas stored in Neon Postgres.
 * Limits can be tuned via env vars without code changes.
 */

export interface QuotaStatus {
  day: string;
  messagesUsed: number;
  messagesLimit: number;
  voiceUsed: number;
  voiceLimit: number;
  tokensUsed: number;
  tokensLimit: number;
  resetsAt: string;
}

let ready: Promise<void> | null = null;

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function quotaLimits() {
  return {
    messages: envInt("KALKI_FREE_DAILY_MESSAGES", 60),
    voice: envInt("KALKI_FREE_DAILY_VOICE", 40),
    tokens: envInt("KALKI_FREE_DAILY_TOKENS", 150_000),
  };
}

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return neon(url);
}

function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const sql = db();
    await sql`CREATE TABLE IF NOT EXISTS kalki_daily_usage (
      user_id     TEXT    NOT NULL,
      day         TEXT    NOT NULL,
      messages    INTEGER NOT NULL DEFAULT 0,
      voice_turns INTEGER NOT NULL DEFAULT 0,
      tokens      INTEGER NOT NULL DEFAULT 0,
      updated_at  BIGINT  NOT NULL,
      PRIMARY KEY (user_id, day)
    )`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function nextResetIso(now = new Date()): string {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Date(next).toISOString();
}

function formatQuota(
  day: string,
  row: { messages?: number; voice_turns?: number; tokens?: number } | undefined,
): QuotaStatus {
  const limits = quotaLimits();
  return {
    day,
    messagesUsed: Number(row?.messages ?? 0),
    messagesLimit: limits.messages,
    voiceUsed: Number(row?.voice_turns ?? 0),
    voiceLimit: limits.voice,
    tokensUsed: Number(row?.tokens ?? 0),
    tokensLimit: limits.tokens,
    resetsAt: nextResetIso(),
  };
}

export async function getQuota(userId: string): Promise<QuotaStatus> {
  await ensureSchema();
  const sql = db();
  const day = todayKey();
  const rows = (await sql`
    SELECT messages, voice_turns, tokens FROM kalki_daily_usage
    WHERE user_id = ${userId} AND day = ${day}
  `) as Array<{ messages: number; voice_turns: number; tokens: number }>;
  return formatQuota(day, rows[0]);
}

export async function consumeQuota(
  userId: string,
  kind: "chat" | "voice",
): Promise<{ ok: boolean; quota: QuotaStatus }> {
  await ensureSchema();
  const sql = db();
  const day = todayKey();
  const now = Date.now();
  const limits = quotaLimits();

  const rows = (kind === "chat"
    ? await sql`
        INSERT INTO kalki_daily_usage (user_id, day, messages, voice_turns, tokens, updated_at)
        VALUES (${userId}, ${day}, 1, 0, 0, ${now})
        ON CONFLICT (user_id, day) DO UPDATE SET
          messages = kalki_daily_usage.messages + 1,
          updated_at = ${now}
        WHERE kalki_daily_usage.messages < ${limits.messages}
          AND kalki_daily_usage.tokens < ${limits.tokens}
        RETURNING messages, voice_turns, tokens
      `
    : await sql`
        INSERT INTO kalki_daily_usage (user_id, day, messages, voice_turns, tokens, updated_at)
        VALUES (${userId}, ${day}, 0, 1, 0, ${now})
        ON CONFLICT (user_id, day) DO UPDATE SET
          voice_turns = kalki_daily_usage.voice_turns + 1,
          updated_at = ${now}
        WHERE kalki_daily_usage.voice_turns < ${limits.voice}
        RETURNING messages, voice_turns, tokens
      `) as Array<{ messages: number; voice_turns: number; tokens: number }>;

  if (rows.length > 0) {
    return { ok: true, quota: formatQuota(day, rows[0]) };
  }
  return { ok: false, quota: await getQuota(userId) };
}

export async function refundQuota(userId: string, kind: "chat" | "voice", day = todayKey()): Promise<void> {
  try {
    await ensureSchema();
    const sql = db();
    const now = Date.now();
    if (kind === "chat") {
      await sql`
        UPDATE kalki_daily_usage
        SET messages = GREATEST(0, messages - 1), updated_at = ${now}
        WHERE user_id = ${userId} AND day = ${day}
      `;
    } else {
      await sql`
        UPDATE kalki_daily_usage
        SET voice_turns = GREATEST(0, voice_turns - 1), updated_at = ${now}
        WHERE user_id = ${userId} AND day = ${day}
      `;
    }
  } catch (error) {
    console.warn("quota refund skipped", (error as Error).message);
  }
}

export async function recordTokens(userId: string, tokens: number, day = todayKey()): Promise<void> {
  const clean = Math.max(0, Math.floor(tokens));
  if (!clean) return;
  try {
    await ensureSchema();
    const sql = db();
    const now = Date.now();
    await sql`
      INSERT INTO kalki_daily_usage (user_id, day, messages, voice_turns, tokens, updated_at)
      VALUES (${userId}, ${day}, 0, 0, ${clean}, ${now})
      ON CONFLICT (user_id, day) DO UPDATE SET
        tokens = kalki_daily_usage.tokens + ${clean},
        updated_at = ${now}
    `;
  } catch (error) {
    console.warn("token accounting skipped", (error as Error).message);
  }
}
