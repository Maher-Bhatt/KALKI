import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { DEFAULT_LIMITS, cleanBilling, effectivePlan, type Billing, type Plan, type PlanLimits } from "@/lib/billing/core";

export type { Plan, PlanLimits } from "@/lib/billing/core";

/**
 * The account's plan and its daily cloud limits.
 *
 * The plan comes from Clerk privateMetadata `kalkiBilling`, which only the billing routes write
 * after a verified payment: the desktop app can't promote itself. Limits can be tuned without a
 * deploy using KALKI_<PLAN>_DAILY_MESSAGES, _VOICE, _TOKENS and _COST_MICRO_USD.
 * The Free plan permits lower overrides only.
 */
function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function planLimits(plan: Plan): PlanLimits {
  const d = DEFAULT_LIMITS[plan] ?? DEFAULT_LIMITS.free;
  const p = plan.toUpperCase();
  const limit = (suffix: string, fallback: number) => {
    const configured = envInt(`KALKI_${p}_DAILY_${suffix}`, fallback);
    return plan === "free" ? Math.min(configured, fallback) : configured;
  };
  return {
    messages: limit("MESSAGES", d.messages),
    voice: limit("VOICE", d.voice),
    tokens: limit("TOKENS", d.tokens),
    costMicroUsd: limit("COST_MICRO_USD", d.costMicroUsd),
  };
}

const NAMES: Record<Plan, string> = { free: "free", pro: "Pro", ultra: "Ultra" };

/** What a user who hit a limit is told ("messages" or "voice turns"). */
export function limitMessage(plan: Plan, limit: number, what = "messages"): string {
  const used = `You've used today's ${limit.toLocaleString("en-IN")} ${NAMES[plan]} ${what}.`;
  if (plan === "free") return `${used} Upgrade to Pro for more, or it resets at midnight UTC.`;
  if (plan === "pro") return `${used} Ultra has more, or it resets at midnight UTC.`;
  return `${used} It resets at midnight UTC.`;
}

const cache = new Map<string, { billing: Billing | null; at: number }>();
const CACHE_MS = 60_000;

/** Forget a cached plan (after a payment or cancellation changes it). */
export function forgetPlan(userId: string): void {
  cache.delete(userId);
}

/** The account's billing record, cached for a minute. Any lookup failure means none. */
export async function billingOf(userId: string): Promise<Billing | null> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.billing;
  let billing: Billing | null = null;
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    billing = cleanBilling((user.privateMetadata as Record<string, unknown>)?.kalkiBilling);
  } catch {
    billing = null;
  }
  cache.set(userId, { billing, at: Date.now() });
  if (cache.size > 5_000) cache.delete(cache.keys().next().value as string);
  return billing;
}

/** The plan the account has right now ("free" on any doubt, never a paid plan). */
export async function planOf(userId: string): Promise<Plan> {
  return effectivePlan(await billingOf(userId));
}
