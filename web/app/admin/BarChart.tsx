"use client";

import { useState } from "react";
import { SERIES } from "./series";

export interface Point { day: string; value: number }

const formatters = {
  number: (n: number) => n.toLocaleString("en-IN"),
  inr: (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n),
} as const;

const labelers = {
  day: (d: string) => d.slice(5),
  month: (m: string) => {
    const dt = new Date(`${m}-01T00:00:00Z`);
    return Number.isNaN(dt.getTime()) ? m : dt.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
  },
} as const;

/**
 * One series of bars over time. The title names the series (no legend for one series), each bar
 * shows its exact value on hover or keyboard focus, and the same numbers are one click away as a
 * table. Marks: thin bars with a 2px gap, rounded data ends sitting on the baseline, recessive grid.
 */
export function BarChart({
  title,
  points,
  valueKind = "number",
  labelKind = "day",
  height = 160,
  color = SERIES.gold,
}: {
  title: string;
  points: Point[];
  valueKind?: keyof typeof formatters;
  labelKind?: keyof typeof labelers;
  height?: number;
  color?: string;
}) {
  const format = formatters[valueKind] ?? formatters.number;
  const labelFor = labelers[labelKind] ?? labelers.day;
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const nice = niceMax(max);
  const total = points.reduce((a, p) => a + p.value, 0);
  const w = 100 / Math.max(1, points.length);
  const shown = hover !== null ? points[hover] : null;

  return (
    <figure className="kl-panel rounded-2xl p-5">
      <figcaption className="flex items-baseline justify-between gap-4">
        <span className="text-sm font-medium text-neutral-200">{title}</span>
        <span className="text-xs tabular-nums text-neutral-500" aria-live="polite">
          {shown ? `${labelFor(shown.day)}: ${format(shown.value)}` : `Total ${format(total)}`}
        </span>
      </figcaption>

      <div className="relative mt-4" style={{ height }}>
        {[0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-white/[0.05]" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2 right-0 bg-[#13100e] pl-1 text-[10px] tabular-nums text-neutral-600">{format(Math.round(nice * f))}</span>
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-0 border-t border-white/[0.12]" />
        <div className="absolute inset-0 flex items-end" onMouseLeave={() => setHover(null)}>
          {points.map((p, i) => (
            <button
              key={p.day}
              type="button"
              aria-label={`${labelFor(p.day)}: ${format(p.value)}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="group relative flex h-full items-end justify-center outline-none"
              style={{ width: `${w}%`, paddingInline: 1 }}
            >
              <span
                className={`kl-bar-grow block w-full max-w-[22px] rounded-t-[4px] transition-[filter,box-shadow] ${hover === i ? "brightness-125" : ""} group-focus-visible:ring-2 group-focus-visible:ring-white`}
                style={{ height: p.value ? `${Math.max(2, (p.value / nice) * 100)}%` : 0, animationDelay: `${i * 18}ms`, background: `linear-gradient(to top, color-mix(in oklab, ${color} 62%, #000), ${color})`, boxShadow: hover === i ? `0 0 14px ${color}` : undefined }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-[10px] tabular-nums text-neutral-600">
        <span>{points[0] && labelFor(points[0].day)}</span>
        <span>{points[Math.floor(points.length / 2)] && labelFor(points[Math.floor(points.length / 2)].day)}</span>
        <span>{points.at(-1) && labelFor(points.at(-1)!.day)}</span>
      </div>

      <details className="mt-3 text-xs text-neutral-500">
        <summary className="cursor-pointer hover:text-neutral-300">Show as table</summary>
        <table className="mt-2 w-full">
          <tbody>
            {points.filter((p) => p.value).map((p) => (
              <tr key={p.day} className="border-t border-white/[0.04]">
                <td className="py-1">{p.day}</td>
                <td className="py-1 text-right tabular-nums text-neutral-300">{format(p.value)}</td>
              </tr>
            ))}
            {!points.some((p) => p.value) && <tr><td className="py-1">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function niceMax(n: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(n)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= n) return m * exp;
  return 10 * exp;
}
