"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { WEB_THEMES, planAllowsTheme, type WebThemeItem } from "@/lib/themes";
import type { SitePlan } from "@/lib/site";

const TIER_BADGE: Record<SitePlan, string> = {
  free: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  pro: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  ultra: "bg-violet-500/15 text-violet-300 border-violet-500/30",
};

function MiniWindowCard({ theme }: { theme: WebThemeItem }) {
  const { tokens } = theme;
  return (
    <div
      className="relative flex h-32 w-full gap-2 overflow-hidden rounded-xl p-2.5"
      style={{ background: tokens.base, border: `1px solid ${tokens.line}` }}
    >
      <div
        className="flex w-14 shrink-0 flex-col gap-1.5 rounded-lg p-2"
        style={{ background: tokens.panel, border: `1px solid ${tokens.line}` }}
      >
        <span className="h-2 rounded-full" style={{ background: tokens.fil }} />
        <span className="h-1.5 w-8 rounded-full opacity-40" style={{ background: tokens.text }} />
        <span className="h-1.5 w-7 rounded-full opacity-25" style={{ background: tokens.text }} />
        <span className="mt-auto h-1.5 w-6 rounded-full opacity-55" style={{ background: tokens.accent2 }} />
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <div
          className="flex items-center justify-between rounded-lg px-2.5 py-1.5"
          style={{ background: tokens.raised, border: `1px solid ${tokens.line}` }}
        >
          <span className="h-2 w-20 rounded-full opacity-75" style={{ background: tokens.text }} />
          <span className="size-2.5 rounded-full" style={{ background: tokens.accent2 }} />
        </div>
        <div
          className="flex flex-1 flex-col justify-between rounded-lg p-2.5"
          style={{ background: tokens.panel, border: `1px solid ${tokens.line}` }}
        >
          <div className="space-y-1.5">
            <span className="block h-2 w-2/3 rounded-full opacity-60" style={{ background: tokens.text }} />
            <span className="block h-1.5 w-1/2 rounded-full opacity-35" style={{ background: tokens.mut }} />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {theme.swatch.map((c) => (
                <span key={c} className="size-3 rounded-full ring-1 ring-white/20" style={{ background: c }} />
              ))}
            </div>
            <span
              className="rounded-md px-2.5 py-0.5 text-[10px] font-semibold"
              style={{ background: tokens.fil, color: tokens.onFil }}
            >
              Active
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThemesGallery({ userPlan = "free", signedIn = false }: { userPlan?: SitePlan; signedIn?: boolean }) {
  const [tierFilter, setTierFilter] = useState<"all" | SitePlan>("all");
  const [polarityFilter, setPolarityFilter] = useState<"all" | "dark" | "light">("all");
  const [activePlan, setActivePlan] = useState<SitePlan>(userPlan);
  const [isSignedIn, setIsSignedIn] = useState<boolean>(signedIn);

  useEffect(() => {
    let alive = true;
    void fetch("/api/themes", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { plan?: SitePlan; authenticated?: boolean } | null) => {
        if (!alive || !data) return;
        if (data.plan === "free" || data.plan === "pro" || data.plan === "ultra") {
          setActivePlan(data.plan);
          if (data.plan !== "free") setIsSignedIn(true);
        }
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const items = WEB_THEMES.filter((t) => {
    if (tierFilter !== "all" && t.tier !== tierFilter) return false;
    if (polarityFilter !== "all" && t.polarity !== polarityFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ["all", "All Tiers (15)"],
            ["free", "Free (5)"],
            ["pro", "Pro (5)"],
            ["ultra", "Ultra (5)"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTierFilter(key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tierFilter === key
                  ? "bg-amber-400 text-neutral-950"
                  : "border border-white/10 bg-white/[0.04] text-neutral-300 hover:bg-white/[0.08]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {(["all", "dark", "light"] as const).map((pol) => (
            <button
              key={pol}
              type="button"
              onClick={() => setPolarityFilter(pol)}
              className={`rounded-full px-3 py-1.5 text-xs capitalize transition-colors ${
                polarityFilter === pol
                  ? "bg-white text-neutral-950 font-medium"
                  : "border border-white/10 bg-white/[0.04] text-neutral-400 hover:text-white"
              }`}
            >
              {pol === "all" ? "Dark + Light" : `${pol} mode`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((theme) => {
          const unlocked = planAllowsTheme(activePlan, theme.tier);
          return (
            <article
              key={theme.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-neutral-900/70 p-4 transition-colors hover:border-amber-400/35"
            >
              <div className="space-y-3">
                <MiniWindowCard theme={theme} />
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-white">{theme.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-neutral-400">{theme.blurb}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${TIER_BADGE[theme.tier]}`}>
                      {theme.tier}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-neutral-500">{theme.polarity}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                {unlocked ? (
                  <>
                    <a
                      href={`kalki://install-theme?id=${theme.id}`}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-amber-400 px-3 py-2 text-xs font-semibold text-neutral-950 transition hover:brightness-110"
                    >
                      Install in KALKI 2.4.2
                    </a>
                    <a
                      href={`/api/themes/${theme.id}/download`}
                      download={`${theme.id}.kalkitheme.json`}
                      className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-neutral-200 transition hover:bg-white/[0.09]"
                    >
                      .json
                    </a>
                  </>
                ) : (
                  <Link
                    href={isSignedIn ? "/pricing" : `/pricing?tier=${theme.tier}`}
                    className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-medium text-neutral-200 transition hover:border-amber-400/50 hover:text-white"
                  >
                    Unlock with KALKI {theme.tier.toUpperCase()}
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
