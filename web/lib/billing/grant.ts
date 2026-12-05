/**
 * Plans the owner gives away from /admin (a friend, a tester, a giveaway winner). Pure, so the
 * tests can check it; the admin route (app/api/admin/users/[id]/plan) reads and writes the record.
 *
 * A gift is an ordinary billing record with provider "manual" and status "cancelled": the plan is
 * on until `until`, nothing renews or is charged, and there is no grace period after it ends.
 * A paid Razorpay plan is never overwritten or removed here.
 */
import { effectivePlan, isPaidPlan, type Billing, type PaidPlan } from "./core.ts";

export const GIFT_MONTHS = [1, 3, 6, 12] as const;
export const MAX_GIFT_MONTHS = 24;

export type GrantResult = { ok: true; billing: Billing } | { ok: false; error: string };

export const isGift = (b: Billing | null | undefined): boolean => b?.provider === "manual";

/** `months` calendar months after `from` (UTC); the 31st of a short month becomes its last day. */
export function addMonths(from: number, months: number): number {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

export function parseGrant(body: unknown): { plan: PaidPlan; months: number } | null {
  const v = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const months = typeof v.months === "number" ? v.months : Number.NaN;
  if (!isPaidPlan(v.plan) || !Number.isInteger(months) || months < 1 || months > MAX_GIFT_MONTHS) return null;
  return { plan: v.plan, months };
}

/**
 * The record that gives `plan` for `months`. Giving the same plan again while a gift is running
 * adds the months on to its end; a different plan starts today.
 */
export function grantBilling(current: Billing | null, plan: PaidPlan, months: number, now = Date.now()): GrantResult {
  if (current && current.provider === "razorpay" && effectivePlan(current, now) !== "free") {
    return { ok: false, error: "This account has a paid plan through Razorpay. It can't be replaced with a gift." };
  }
  const running = current && isGift(current) && current.plan === plan && current.until > now;
  const from = running ? current.until : now;
  return {
    ok: true,
    billing: {
      plan,
      period: "monthly",
      status: "cancelled",
      until: addMonths(from, months),
      provider: "manual",
      subscriptionId: "",
      eventAt: now,
      startedAt: running && current.startedAt ? current.startedAt : now,
    },
  };
}

/** Take a gift back (the account goes to Free at once). Paid plans can't be removed here. */
export function revokeGift(current: Billing | null): { ok: true } | { ok: false; error: string } {
  if (!current) return { ok: false, error: "This account has no plan to remove." };
  if (!isGift(current)) return { ok: false, error: "This is a paid plan. Only gifted plans can be removed here." };
  return { ok: true };
}
