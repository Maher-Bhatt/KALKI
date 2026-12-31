/** Compute and transfer are project totals, independent of metered AI usage. */
export type ComputeSnapshot = {
  used: number;
  started: number;
  ends: number;
  asOf: number;
  activeHours?: number;
  transferGB?: number;
};
export type ComputeSource = ComputeSnapshot | "unconfigured" | "unavailable";
export const freeAllowance = 100;
export const target = 70;
const day = 86_400_000;

function nextMonth(start: number) {
  const end = new Date(start);
  const date = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const last = new Date(end);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  end.setUTCDate(Math.min(date, last.getUTCDate()));
  return end.getTime();
}

export function parseCompute(value: unknown, now: number): ComputeSnapshot | null {
  if (!value || typeof value !== "object" || !("project" in value)) return null;
  const project = value.project;
  if (!project || typeof project !== "object") return null;
  const p = project as Record<string, unknown>;
  const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
  if (!valid(p.compute_time_seconds) || typeof p.consumption_period_start !== "string") return null;
  const started = Date.parse(p.consumption_period_start);
  const ends = typeof p.consumption_period_end === "string" ? Date.parse(p.consumption_period_end) : nextMonth(started);
  if (!(started <= now && now < ends)) return null;
  return {
    used: p.compute_time_seconds / 3600, started, ends, asOf: now,
    ...(valid(p.active_time_seconds) && { activeHours: p.active_time_seconds / 3600 }),
    ...(valid(p.data_transfer_bytes) && { transferGB: p.data_transfer_bytes / 1e9 }),
  };
}

export function budget({ used, started, ends, asOf }: ComputeSnapshot) {
  if (!Number.isFinite(used) || used < 0 || !(started <= asOf && asOf < ends)) return null;
  const elapsed = (asOf - started) / day;
  const remainingDays = (ends - asOf) / day;
  const remaining = Math.max(0, freeAllowance - used);
  const pace = elapsed >= 1 ? used / elapsed : null;
  const forecast = pace === null ? null : used + pace * remainingDays;
  const peak = forecast ?? used;
  const state = used >= freeAllowance ? "At limit" : peak >= freeAllowance ? "Over pace"
    : peak > 85 ? "At risk" : peak > target ? "Watch" : pace === null ? "Early cycle" : "On track";
  return { remaining, remainingDays, pace, forecast, state,
    perDay: remaining / remainingDays, launch: forecast === null ? null : forecast * 0.106 };
}
