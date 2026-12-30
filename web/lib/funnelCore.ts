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
export const DESKTOP_EVENTS = [
  "app_installed", "first_launch", "talk_key_set", "first_command_success",
  "first_cloud_answer", "command_failed", "daily_active", "crash",
  "retention_start", "retention_d1", "retention_d7", "retention_d30", "active_weekly",
] as const;
type DesktopEvent = (typeof DESKTOP_EVENTS)[number];
const DESKTOP_EVENT_SET: ReadonlySet<string> = new Set(DESKTOP_EVENTS);

export function desktopTelemetryKey(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { event, category, errorCode } = value as Record<string, unknown>;
  if (typeof event !== "string" || !DESKTOP_EVENT_SET.has(event)) return null;
  const keys = Object.keys(value);
  if (event === "first_command_success" || event === "command_failed") {
    if (category !== "voice" && category !== "chat") return null;
    if (event === "first_command_success") return keys.length === 2 ? `${event}:${category}` : null;
    if (errorCode !== "stt_failed" && errorCode !== "turn_failed") return null;
    return keys.length === 3 ? `${event}:${category}:${errorCode}` : null;
  }
  return keys.length === 1 ? event : null;
}

const EVENT_SET: ReadonlySet<string> = new Set(FUNNEL_EVENTS);

export function isFunnelEvent(v: unknown): v is FunnelEvent {
  return typeof v === "string" && EVENT_SET.has(v);
}

const RETENTION_DAYS = [1, 7, 30] as const;
const DAY_MS = 86_400_000;

export function shiftUtcDay(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}

export interface FunnelSummary {
  totals: Record<FunnelEvent, number>;
  byDay: Array<{ day: string; value: number }>;
  desktopTotals: Partial<Record<DesktopEvent, number>>;
  retention: Record<(typeof RETENTION_DAYS)[number], { started: number; returned: number }>;
  lastCompleteWeekActive: number | null;
}

/** Same-window event ratios only. Website clicks and opt-in launches are unlinked. */
export function activationRatios({ totals, desktopTotals }: FunnelSummary) {
  const clicks = totals.download_click + totals.store_click;
  const launches = desktopTotals.first_launch ?? 0;
  const commands = desktopTotals.first_command_success ?? 0;
  // A launch can follow a click from a previous window. Never clamp an impossible percentage.
  const ratio = (n: number, base: number) => base > 0 && n <= base ? n / base : null;
  return {
    clicks,
    launches,
    commands,
    launchPerClick: ratio(launches, clicks),
    commandPerLaunch: ratio(commands, launches),
    commandPerClick: ratio(commands, clicks),
  };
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
    desktopTotals: {},
    retention: { 1: { started: 0, returned: 0 }, 7: { started: 0, returned: 0 }, 30: { started: 0, returned: 0 } },
    lastCompleteWeekActive: null,
  };
}

export function aggregateFunnelRows(
  rows: ReadonlyArray<{ day: string; event: string; count: number | string }>,
  days30: readonly string[],
): FunnelSummary {
  const out = emptyFunnelSummary(days30);
  const perDay = new Map<string, number>();
  const desktopByDay = new Map<string, number>();
  const reportingDays = new Set(days30);
  const today = days30.at(-1);
  for (const row of rows) {
    const n = Number(row.count) || 0;
    if (n <= 0) continue;
    if (!isFunnelEvent(row.event)) {
      const [event, category, errorCode] = row.event.split(":");
      const key = desktopTelemetryKey({ event, ...(category && { category }), ...(errorCode && { errorCode }) });
      if (key === row.event) {
        const desktop = event as DesktopEvent;
        if (reportingDays.has(row.day)) out.desktopTotals[desktop] = (out.desktopTotals[desktop] ?? 0) + n;
        desktopByDay.set(`${row.day}:${desktop}`, n);
      }
      continue;
    }
    if (!reportingDays.has(row.day)) continue;
    out.totals[row.event] += n;
    perDay.set(row.day, (perDay.get(row.day) ?? 0) + n);
  }
  out.byDay = days30.map((day) => ({ day, value: perDay.get(day) ?? 0 }));
  if (today) {
    for (const day of days30) {
      if (day >= today) continue;
      for (const offset of RETENTION_DAYS) {
        out.retention[offset].started += desktopByDay.get(`${shiftUtcDay(day, -offset)}:retention_start`) ?? 0;
        out.retention[offset].returned += desktopByDay.get(`${day}:retention_d${offset}`) ?? 0;
      }
    }

    const monday = shiftUtcDay(today, -((new Date(today).getUTCDay() + 6) % 7));
    for (let offset = -7; offset < 0; offset += 1) {
      const weeklyCount = desktopByDay.get(`${shiftUtcDay(monday, offset)}:active_weekly`);
      if (weeklyCount !== undefined) out.lastCompleteWeekActive = (out.lastCompleteWeekActive ?? 0) + weeklyCount;
    }
  }
  return out;
}
