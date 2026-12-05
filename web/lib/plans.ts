import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { cleanProfile } from "@/lib/profile";

/**
 * KALKI plans. The plan lives in the account's Clerk privateMetadata (`kalki.plan`), which only
 * the server (and, later, the payment webhook) can write: the desktop app can't promote itself.
 *
 * Limits are daily and tunable per plan with env vars, so pricing experiments need no deploy:
 *   KALKI_FREE_DAILY_MESSAGES / _VOICE / _TOKENS   KALKI_PRO_DAILY_MESSAGES / _VOICE / _TOKENS
 */
export type Plan = "free" | "pro";

export interface PlanLimits {
  messages: number;
  voice: number;
  tokens: number;
}

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function planLimits(plan: Plan): PlanLimits {
  if (plan === "pro") {
    return {
      messages: envInt("KALKI_PRO_DAILY_MESSAGES", 1_000),
      voice: envInt("KALKI_PRO_DAILY_VOICE", 600),
      tokens: envInt("KALKI_PRO_DAILY_TOKENS", 2_500_000),
    };
  }
  return {
    messages: envInt("KALKI_FREE_DAILY_MESSAGES", 60),
    voice: envInt("KALKI_FREE_DAILY_VOICE", 40),
    tokens: envInt("KALKI_FREE_DAILY_TOKENS", 150_000),
  };
}

/** What a user who hit the limit is told. */
export function limitMessage(plan: Plan, limit: number): string {
  return plan === "pro"
    ? `You've used today's ${limit} Pro messages (fair use). It resets at midnight UTC.`
    : `You've used today's ${limit} free messages. Upgrade to Pro, add your own free Groq or Gemini key in Settings, or come back tomorrow.`;
}

const cache = new Map<string, { plan: Plan; at: number }>();
const CACHE_MS = 60_000;

/** The user's plan, cached for a minute. Any lookup failure means "free", never "pro". */
export async function planOf(userId: string): Promise<Plan> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.plan;
  let plan: Plan = "free";
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    plan = cleanProfile((user.privateMetadata as Record<string, unknown>)?.kalki).plan === "pro" ? "pro" : "free";
  } catch {
    plan = "free";
  }
  cache.set(userId, { plan, at: Date.now() });
  if (cache.size > 5_000) cache.delete(cache.keys().next().value as string);
  return plan;
}
