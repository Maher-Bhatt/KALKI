/**
 * Pure allowlist and types for privacy-safe, cookie-free conversion funnel metrics.
 * Only aggregate daily counts per event are stored (no cookies, no user IDs, no IPs).
 */
export const FUNNEL_EVENTS = [
  "download_click",
  "store_click",
  "pricing_view",
  "upgrade_start",
  "landing_view",
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

const EVENT_SET: ReadonlySet<string> = new Set(FUNNEL_EVENTS);

export function isFunnelEvent(v: unknown): v is FunnelEvent {
  return typeof v === "string" && EVENT_SET.has(v);
}

export interface FunnelSummary {
  totals: Record<FunnelEvent, number>;
  byDay: Array<{ day: string; value: number }>;
}

export function emptyFunnelSummary(days30: readonly string[]): FunnelSummary {
  return {
    totals: {
      download_click: 0,
      store_click: 0,
      pricing_view: 0,
      upgrade_start: 0,
      landing_view: 0,
    },
    byDay: days30.map((day) => ({ day, value: 0 })),
  };
}

export function aggregateFunnelRows(
  rows: ReadonlyArray<{ day: string; event: string; count: number | string }>,
  days30: readonly string[],
): FunnelSummary {
  const out = emptyFunnelSummary(days30);
  const perDay = new Map<string, number>();
  for (const row of rows) {
    const n = Number(row.count) || 0;
    if (n <= 0 || !isFunnelEvent(row.event)) continue;
    out.totals[row.event] += n;
    perDay.set(row.day, (perDay.get(row.day) ?? 0) + n);
  }
  out.byDay = days30.map((day) => ({ day, value: perDay.get(day) ?? 0 }));
  return out;
}
