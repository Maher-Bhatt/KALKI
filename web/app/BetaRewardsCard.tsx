"use client";

import { useEffect, useState } from "react";

interface BetaSummary {
  account: {
    totalPoints: number;
    reportsCount: number;
    tier: string;
    nextTier: string | null;
    nextTierAt: number | null;
  };
}

export function BetaRewardsCard() {
  const [data, setData] = useState<BetaSummary | null>(null);

  useEffect(() => {
    let stop = false;
    fetch("/api/beta/summary", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!stop && json?.ok && json.account) setData(json as BetaSummary);
      })
      .catch(() => undefined);
    return () => { stop = true; };
  }, []);

  if (!data) return null;
  const { totalPoints, reportsCount, tier, nextTier, nextTierAt } = data.account;

  return (
    <div className="w-full max-w-md rounded-2xl border border-amber-500/20 bg-white/[0.03] px-5 py-4 text-left shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/80">Closed Beta Rewards</span>
        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-200">
          {tier}
        </span>
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-semibold text-neutral-100">{totalPoints} pts</span>
        <span className="text-xs text-neutral-400">
          from {reportsCount} bug {reportsCount === 1 ? "report" : "reports"}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-neutral-400">
        {nextTier && nextTierAt
          ? `${Math.max(0, nextTierAt - totalPoints)} pts until ${nextTier} tier — beta points unlock upcoming KALKI Pro rewards.`
          : "Highest Closed Beta tier unlocked — thank you for shaping KALKI!"}
      </p>
    </div>
  );
}
