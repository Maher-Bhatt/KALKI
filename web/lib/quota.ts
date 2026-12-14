import "server-only";
import { requireNeonDb } from "@/lib/db";
import { limitMessage, planLimits, type Plan } from "@/lib/plans";

/**
 * Per-user daily AI quotas stored in Neon Postgres.
 * Limits can be tuned via env vars without code changes.
 */

export interface QuotaStatus {
  day: string;
  plan: Plan;
  messagesUsed: number;
  messagesLimit: number;
  voiceUsed: number;
  voiceLimit: number;
  tokensUsed: number;
  tokensLimit: number;
  costMicroUsd: number;
  costLimitMicroUsd: number;
  resetsAt: string;
}

type UsageRow = { messages: number; voice_turns: number; tokens: number; cost_micro_usd: number };

let ready: Promise<void> | null = null;

/** Daily limits for a plan (see lib/plans.ts). */
export function quotaLimits(plan: Plan = "free") {
  return planLimits(plan);
}

const db = requireNeonDb;

function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const sql = db();
    await sql`CREATE TABLE IF NOT EXISTS kalki_daily_usage (
      user_id     TEXT    NOT NULL,
      day         TEXT    NOT NULL,
      messages    INTEGER NOT NULL DEFAULT 0,
      voice_turns INTEGER NOT NULL DEFAULT 0,
      tokens      INTEGER NOT NULL DEFAULT 0,
      cost_micro_usd INTEGER NOT NULL DEFAULT 0,
      updated_at  BIGINT  NOT NULL,
      PRIMARY KEY (user_id, day)
    )`;
    await sql`ALTER TABLE kalki_daily_usage ADD COLUMN IF NOT EXISTS cost_micro_usd INTEGER NOT NULL DEFAULT 0`;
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
  row: UsageRow | undefined,
  plan: Plan = "free",
): QuotaStatus {
  const limits = quotaLimits(plan);
  return {
    day,
    plan,
    messagesUsed: Number(row?.messages ?? 0),
    messagesLimit: limits.messages,
    voiceUsed: Number(row?.voice_turns ?? 0),
    voiceLimit: limits.voice,
    tokensUsed: Number(row?.tokens ?? 0),
    tokensLimit: limits.tokens,
    costMicroUsd: Number(row?.cost_micro_usd ?? 0),
    costLimitMicroUsd: limits.costMicroUsd,
    resetsAt: nextResetIso(new Date(`${day}T00:00:00.000Z`)),
  };
}

export function quotaDenialMessage(quota: QuotaStatus, kind: "chat" | "voice" = "chat"): string {
  if (quota.costMicroUsd >= quota.costLimitMicroUsd) {
    return "You've reached today's cloud usage budget. Offline PC commands are still available. Cloud access resets at midnight UTC.";
  }
  if (kind === "chat" && quota.tokensUsed >= quota.tokensLimit) {
    return limitMessage(quota.plan, quota.tokensLimit, "AI tokens");
  }
  return kind === "chat" ? limitMessage(quota.plan, quota.messagesLimit) : limitMessage(quota.plan, quota.voiceLimit, "voice turns");
}

export async function getQuota(userId: string, plan: Plan = "free", day = todayKey()): Promise<QuotaStatus> {
  await ensureSchema();
  const sql = db();
  const rows = (await sql`
    SELECT messages, voice_turns, tokens, cost_micro_usd FROM kalki_daily_usage
    WHERE user_id = ${userId} AND day = ${day}
  `) as UsageRow[];
  return formatQuota(day, rows[0], plan);
}

export async function consumeQuota(
  userId: string,
  kind: "chat" | "voice",
  plan: Plan = "free",
  day = todayKey(),
): Promise<{ ok: boolean; quota: QuotaStatus }> {
  await ensureSchema();
  const sql = db();
  const now = Date.now();
  const limits = quotaLimits(plan);

  const rows = (kind === "chat"
    ? await sql`
        INSERT INTO kalki_daily_usage (user_id, day, messages, voice_turns, tokens, updated_at)
        VALUES (${userId}, ${day}, 1, 0, 0, ${now})
        ON CONFLICT (user_id, day) DO UPDATE SET
          messages = kalki_daily_usage.messages + 1,
          updated_at = ${now}
        WHERE kalki_daily_usage.messages < ${limits.messages}
          AND kalki_daily_usage.tokens < ${limits.tokens}
          AND kalki_daily_usage.cost_micro_usd < ${limits.costMicroUsd}
        RETURNING messages, voice_turns, tokens, cost_micro_usd
      `
    : await sql`
        INSERT INTO kalki_daily_usage (user_id, day, messages, voice_turns, tokens, updated_at)
        VALUES (${userId}, ${day}, 0, 1, 0, ${now})
        ON CONFLICT (user_id, day) DO UPDATE SET
          voice_turns = kalki_daily_usage.voice_turns + 1,
          updated_at = ${now}
        WHERE kalki_daily_usage.voice_turns < ${limits.voice}
          AND kalki_daily_usage.cost_micro_usd < ${limits.costMicroUsd}
        RETURNING messages, voice_turns, tokens, cost_micro_usd
      `) as UsageRow[];

  if (rows.length > 0) {
    return { ok: true, quota: formatQuota(day, rows[0], plan) };
  }
  return { ok: false, quota: await getQuota(userId, plan, day) };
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

export async function recordTokens(userId: string, tokens: number, day = todayKey(), costMicroUsd = 0): Promise<void> {
  const clean = Number.isFinite(tokens) ? Math.max(0, Math.floor(tokens)) : 0;
  const cost = Number.isFinite(costMicroUsd) ? Math.max(0, Math.ceil(costMicroUsd)) : 0;
  if (!clean && !cost) return;
  try {
    await ensureSchema();
    const sql = db();
    const now = Date.now();
    await sql`
      INSERT INTO kalki_daily_usage (user_id, day, messages, voice_turns, tokens, cost_micro_usd, updated_at)
      VALUES (${userId}, ${day}, 0, 0, ${clean}, ${cost}, ${now})
      ON CONFLICT (user_id, day) DO UPDATE SET
        tokens = kalki_daily_usage.tokens + ${clean},
        cost_micro_usd = kalki_daily_usage.cost_micro_usd + ${cost},
        updated_at = ${now}
    `;
  } catch (error) {
    console.warn("usage accounting skipped", (error as Error).message);
  }
}
