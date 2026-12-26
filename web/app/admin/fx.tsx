"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Motion pieces for the admin console. Each one shows its real final value without JavaScript and
 * for reduced motion; with motion it plays once when it first scrolls into view.
 */

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Runs `fn` once when the element is first on screen. */
function useOnView<T extends Element>(fn: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { io.disconnect(); fn(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plays once
  }, []);
  return ref;
}

const tick = (cb: () => void) => { const t = setInterval(cb, 1000); return () => clearInterval(t); };
const nowSecond = () => Math.floor(Date.now() / 1000);

/** Local time, ticking each second (blank on the server so server and client agree). */
export function LiveClock() {
  const sec = useSyncExternalStore(tick, nowSecond, () => 0);
  const now = sec ? new Date(sec * 1000) : null;
  return (
    <time className="tabular-nums" dateTime={now?.toISOString()} suppressHydrationWarning>
      {now ? now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "--:--:--"}
    </time>
  );
}

/** A number that counts up from zero; `format` turns the running value into text. */
export function CountUp({ value, kind = "number" }: { value: number; kind?: "number" | "inr" | "usd" | "pct" }) {
  const fmt = (n: number) =>
    kind === "inr" ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n)
      : kind === "usd" ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n)
      : kind === "pct" ? `${n.toFixed(Number.isInteger(value) ? 0 : 1)}%`
        : Math.round(n).toLocaleString("en-IN");
  const [shown, setShown] = useState(value);
  const armed = useRef(false);
  useIsoLayout(() => {
    if (!reduced() && value > 0) { armed.current = true; setShown(0); }
  }, [value]);
  const ref = useOnView<HTMLSpanElement>(() => {
    if (!armed.current) return;
    const start = performance.now();
    const dur = 1400;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      setShown(value * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  return <span ref={ref} aria-label={fmt(value)}><span aria-hidden="true">{fmt(shown)}</span></span>;
}

/** A small trend line for a KPI tile (no axis: the tile's number is the reading). */
export function Sparkline({ points, color = "#f0a24f" }: { points: number[]; color?: string }) {
  const id = useId().replace(/:/g, "");
  if (points.length < 2) return null;
  const W = 120, H = 36;
  const max = Math.max(1, ...points);
  const min = Math.min(0, ...points);
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => H - 2 - ((v - min) / (max - min || 1)) * (H - 4);
  const d = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const lastY = y(points.at(-1)!);
  return (
    <div className="relative h-9 w-full" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible">
        <defs>
          <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.3" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${W} ${H} L0 ${H} Z`} fill={`url(#s${id})`} className="kl-fade-in" />
      </svg>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="kl-draw pointer-events-none absolute inset-0 size-full overflow-visible">
        <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span
        className="kl-live-dot pointer-events-none absolute -ml-[3px] -mt-[3px] size-1.5 rounded-full"
        style={{ left: "100%", top: `${(lastY / H) * 100}%`, background: color, boxShadow: `0 0 8px ${color}` }}
      />
    </div>
  );
}

/** A single share of a whole as a ring, with the number in the middle. */
export function Ring({ pct, label, note }: { pct: number; label: string; note: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="flex items-center gap-5">
      <div className="relative size-[132px] shrink-0">
        <svg viewBox="0 0 132 132" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="66" cy="66" r={r} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth="10" />
          <circle cx="66" cy="66" r={r} fill="none" stroke="url(#kl-ring-g)" strokeWidth="10" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} className="kl-ring" style={{ ["--c" as string]: c }} />
          <defs>
            <linearGradient id="kl-ring-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffc98a" />
              <stop offset="55%" stopColor="#f0a24f" />
              <stop offset="100%" stopColor="#ff8f6b" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="kl-display text-[34px] text-white"><CountUp value={p} kind="pct" /></span>
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-neutral-200">{label}</p>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">{note}</p>
      </div>
    </div>
  );
}
