"use client";

import { useId, useRef, useState } from "react";

/**
 * Admin charts beyond the bar chart (BarChart.tsx), on the same rules: one axis, recessive grid,
 * text in text colours (never the series colour), the exact value on hover or keyboard focus, a
 * table view one click away, and a legend whenever there is more than one series.
 * Series colours are the dark-mode steps of the validated reference palette (dataviz skill):
 * slot 1 blue, slot 2 orange; grey is the "rest" bucket, never a series.
 */
import { SERIES } from "./series";
export { SERIES };

export interface Pt { day: string; value: number }

const fmt = (n: number) => n.toLocaleString("en-IN");
const shortDay = (d: string) => {
  const dt = new Date(`${d}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
};

function niceMax(n: number): number {
  if (n <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(n)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= n) return m * exp;
  return 10 * exp;
}

function Frame({ title, aside, children, table }: { title: string; aside: string; children: React.ReactNode; table: React.ReactNode }) {
  return (
    <figure className="kl-panel rounded-2xl p-5">
      <figcaption className="flex items-baseline justify-between gap-4">
        <span className="text-sm font-medium text-neutral-200">{title}</span>
        <span className="text-xs tabular-nums text-neutral-500" aria-live="polite">{aside}</span>
      </figcaption>
      {children}
      <details className="mt-3 text-xs text-neutral-500">
        <summary className="cursor-pointer hover:text-neutral-300">Show as table</summary>
        {table}
      </details>
    </figure>
  );
}

/** A single series over time as a 2px line over a soft area, with a crosshair and tooltip. */
export function LineChart({ title, points, height = 160, color = SERIES.gold, format }: { title: string; points: Pt[]; height?: number; color?: string; format?: "microUSD" }) {
  const fmt = (n: number) => format === "microUSD"
    ? (n / 1_000_000).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 })
    : n.toLocaleString("en-IN");
  const id = useId().replace(/:/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const W = 600;
  const H = height;
  const x = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * (H - 6) - 1;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const area = n ? `${line} L${x(n - 1).toFixed(1)} ${H} L${x(0).toFixed(1)} ${H} Z` : "";
  const last = points.at(-1);
  const shown = hover !== null ? points[hover] : null;

  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !n) return;
    setHover(Math.max(0, Math.min(n - 1, Math.round(((clientX - r.left) / r.width) * (n - 1)))));
  };

  return (
    <Frame
      title={title}
      aside={shown ? `${shortDay(shown.day)}: ${fmt(shown.value)}` : last ? `Now ${fmt(last.value)}` : "No data"}
      table={
        <table className="mt-2 w-full"><tbody>
          {points.map((p) => <tr key={p.day} className="border-t border-white/[0.04]"><td className="py-1">{p.day}</td><td className="py-1 text-right tabular-nums text-neutral-300">{fmt(p.value)}</td></tr>)}
        </tbody></table>
      }
    >
      <div
        ref={box}
        className="relative mt-4 outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={`${title}. ${last ? `Latest ${fmt(last.value)}.` : ""} Use the arrow keys to read each day.`}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerCancel={() => setHover(null)}
        onPointerLeave={(e) => { if (e.pointerType !== "touch") setHover(null); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.preventDefault();
          if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
          if (e.key === "Escape") setHover(null);
        }}
        onBlur={() => setHover(null)}
      >
        {[0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-white/[0.05]" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2 right-0 bg-[#13100e] pl-1 text-[10px] tabular-nums text-neutral-600">{fmt(Math.round(max * f))}</span>
          </div>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#a${id})`} className="kl-fade-in" />
          <line x1="0" x2={W} y1={H} y2={H} stroke="rgb(255 255 255 / 0.12)" vectorEffect="non-scaling-stroke" />
        </svg>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="kl-draw pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        {hover !== null && points[hover] && (
          <>
            <div className="pointer-events-none absolute inset-y-0 border-l border-white/25" style={{ left: `${(x(hover) / W) * 100}%` }} />
            <div
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-[#0c0a09]"
              style={{ left: `${(x(hover) / W) * 100}%`, bottom: `${(1 - y(points[hover].value) / H) * 100}%`, background: color }}
            />
          </>
        )}
      </div>
      <div className="mt-2 flex justify-between text-[10px] tabular-nums text-neutral-600">
        <span>{points[0] && shortDay(points[0].day)}</span>
        <span>{last && shortDay(last.day)}</span>
      </div>
    </Frame>
  );
}

export interface Part { label: string; value: number; color: string }

/** Shares of one whole as a single segmented bar with a legend and direct labels. */
export function ShareBar({ title, parts, unit = "accounts" }: { title: string; parts: Part[]; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = parts.reduce((a, p) => a + p.value, 0);
  const pct = (v: number) => (total ? Math.round((v / total) * 1000) / 10 : 0);
  const shown = hover !== null ? parts[hover] : null;
  return (
    <Frame
      title={title}
      aside={shown ? `${shown.label}: ${fmt(shown.value)} (${pct(shown.value)}%)` : `${fmt(total)} ${unit}`}
      table={
        <table className="mt-2 w-full"><tbody>
          {parts.map((p) => <tr key={p.label} className="border-t border-white/[0.04]"><td className="py-1">{p.label}</td><td className="py-1 text-right tabular-nums text-neutral-300">{fmt(p.value)} ({pct(p.value)}%)</td></tr>)}
        </tbody></table>
      }
    >
      <div className="mt-5 flex h-7 w-full gap-[2px] overflow-hidden rounded-md" onMouseLeave={() => setHover(null)}>
        {total === 0 && <div className="h-full w-full rounded-md bg-white/[0.04]" />}
        {parts.map((p, i) => p.value > 0 && (
          <button
            key={p.label}
            type="button"
            aria-label={`${p.label}: ${fmt(p.value)}, ${pct(p.value)} percent`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="kl-grow-x h-full outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-white"
            style={{ width: `${(p.value / total) * 100}%`, minWidth: 4, background: p.color, opacity: hover === null || hover === i ? 1 : 0.45 }}
          />
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-neutral-400" aria-label="Legend">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden="true" />
            <span className="text-neutral-300">{p.label}</span>
            <span className="tabular-nums text-neutral-500">{fmt(p.value)} · {pct(p.value)}%</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/** Ranked horizontal bars for categories (one hue: the bar length carries the value). */
export function RankBars({ title, items, color = SERIES.gold, empty = "Nothing yet." }: { title: string; items: Array<{ label: string; value: number }>; color?: string; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((a, i) => a + i.value, 0);
  return (
    <Frame
      title={title}
      aside={`Total ${fmt(total)}`}
      table={
        <table className="mt-2 w-full"><tbody>
          {items.map((i) => <tr key={i.label} className="border-t border-white/[0.04]"><td className="py-1">{i.label}</td><td className="py-1 text-right tabular-nums text-neutral-300">{fmt(i.value)}</td></tr>)}
        </tbody></table>
      }
    >
      {items.length === 0 ? <p className="mt-4 text-xs text-neutral-500">{empty}</p> : (
        <ul className="mt-4 space-y-2.5">
          {items.map((i) => (
            <li key={i.label} className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs" title={`${i.label}: ${fmt(i.value)}`}>
              <span className="truncate text-neutral-300">{i.label}</span>
              <span className="relative h-2.5 rounded-r-[4px] bg-white/[0.03]">
                <span className="kl-grow-x absolute inset-y-0 left-0 rounded-r-[4px] transition-[filter] group-hover:brightness-125" style={{ width: `${(i.value / max) * 100}%`, minWidth: i.value ? 3 : 0, background: color }} />
              </span>
              <span className="w-10 text-right tabular-nums text-neutral-400">{fmt(i.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </Frame>
  );
}

/** Count of items per day for the last `days` days (for client-side data such as bug reports). */
export function perDay(times: number[], days = 30, now = Date.now()): Pt[] {
  const out: Pt[] = [];
  const counts = new Map<string, number>();
  for (const t of times) if (t) counts.set(new Date(t).toISOString().slice(0, 10), (counts.get(new Date(t).toISOString().slice(0, 10)) ?? 0) + 1);
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ day, value: counts.get(day) ?? 0 });
  }
  return out;
}

export function tallyBy<T>(rows: T[], key: (r: T) => string): Array<{ label: string; value: number }> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r).trim() || "Unspecified";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}
