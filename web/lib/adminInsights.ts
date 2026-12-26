/** Aggregate server-side. Never send individual usage rows to the interactive overview. */
import { isCurrency, type Billing, type Currency } from "./billing/core.ts";

export type UsageRow = {
  user_id: string; day: string; messages: number; voice_turns: number; tokens: number; cost_micro_usd: number;
};
/** Keep missing invoice currency distinct from actual INR subscriptions. */
export function invoiceCurrency(raw: string | null | undefined) {
  const code = raw?.trim().toUpperCase();
  return code && /^[A-Z]{3}$/.test(code) ? code : "XXX";
}

/** Build a subscriptionId -> Currency lookup from subscription invoices, enriched by matching captured payments. */
export function buildSubCurrencyMap(
  invoices: ReadonlyArray<{ id?: string; subscriptionId?: string; paymentId?: string; currency?: string | null }>,
  payments: ReadonlyArray<{ id?: string; invoice_id?: string | null; currency?: string | null }> = [],
): Map<string, Currency> {
  const payById = new Map<string, Currency>();
  const payByInvoice = new Map<string, Currency>();
  for (const p of payments) {
    const cur = String(p.currency ?? "").trim().toUpperCase();
    if (!isCurrency(cur)) continue;
    if (p.id && !payById.has(p.id)) payById.set(p.id, cur);
    if (p.invoice_id && !payByInvoice.has(p.invoice_id)) payByInvoice.set(p.invoice_id, cur);
  }
  const map = new Map<string, Currency>();
  for (const inv of invoices) {
    if (!inv.subscriptionId || map.has(inv.subscriptionId)) continue;
    const raw = String(inv.currency ?? "").trim().toUpperCase();
    const matched = isCurrency(raw)
      ? raw
      : (inv.id ? payByInvoice.get(inv.id) : undefined) ?? (inv.paymentId ? payById.get(inv.paymentId) : undefined);
    if (matched) map.set(inv.subscriptionId, matched);
  }
  return map;
}

/** Resolve currency for a renewing subscription from Clerk metadata, loaded invoices, or fetched subscription details. */
export function resolveSubscriptionCurrency(
  billing: Pick<Billing, "currency" | "subscriptionId">,
  subCurrency: ReadonlyMap<string, Currency>,
  resolvedSubs?: ReadonlyMap<string, Currency>,
): Currency | null {
  if (isCurrency(billing.currency)) return billing.currency;
  if (billing.subscriptionId) {
    return subCurrency.get(billing.subscriptionId) ?? resolvedSubs?.get(billing.subscriptionId) ?? null;
  }
  return null;
}

export const WINDOWS = [7, 14, 30] as const;
export type WindowDays = typeof WINDOWS[number];

export function usageReport(days: string[], rows: UsageRow[]) {
  const daysMap = new Map(days.map(day => [day, {
    day, active: 0, messages: 0, voice: 0, tokens: 0, cost: 0, ids: new Set<string>(),
  }]));
  const perUser = new Map<string, { messages: number; voice: number; last: string }>();
  for (const row of rows) {
    const point = daysMap.get(row.day);
    if (!point) continue;
    const [messages, voice, tokens, cost] = [row.messages, row.voice_turns, row.tokens, row.cost_micro_usd]
      .map(value => Number(value));
    if (![messages, voice, tokens, cost].every(n => Number.isSafeInteger(n) && n >= 0)) {
      throw new Error("Invalid daily usage counts");
    }
    point.messages += messages;
    point.voice += voice;
    point.tokens += tokens;
    point.cost += cost;
    // Refunds can leave a zero-count record. It doesn't establish a last active day.
    if (!messages && !voice) continue;
    point.ids.add(row.user_id);
    point.active = point.ids.size;
    const user = perUser.get(row.user_id) ?? { messages: 0, voice: 0, last: "" };
    user.messages += messages;
    user.voice += voice;
    if (row.day > user.last) user.last = row.day;
    perUser.set(row.user_id, user);
  }
  const points = [...daysMap.values()];
  function audience(n: WindowDays) {
    const active = new Set<string>();
    const repeat = new Set<string>();
    for (const day of points.slice(-n)) {
      for (const user of day.ids) {
        if (active.has(user)) repeat.add(user);
        active.add(user);
      }
    }
    return { active: active.size, repeat: repeat.size };
  }
  const daily = points.map(({ day, active, messages, voice, tokens, cost }) =>
    ({ day, active, messages, voice, tokens, cost }));
  return { perUser, daily, audience: { 7: audience(7), 14: audience(14), 30: audience(30) } };
}

export type CloudSummary = Omit<ReturnType<typeof usageReport>, "perUser">;

/** Compare two complete weeks, excluding today's partial UTC bucket. */
export function weekChange(points: { value: number }[]) {
  if (points.length < 15) return null;
  const total = (items: { value: number }[]) => items.reduce((sum, p) => sum + p.value, 0);
  const recent = total(points.slice(-8, -1));
  const previous = total(points.slice(-15, -8));
  return { recent, previous, percent: previous ? Math.round((recent - previous) / previous * 100) : null };
}
