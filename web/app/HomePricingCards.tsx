import { headers } from "next/headers";
import Link from "next/link";
import { currencyFor, type Currency } from "@/lib/billing/core";
import { PLAN_LOOKS, PLAN_PRICE, type SitePlan } from "@/lib/site";
import { PlanBadge } from "./SiteArt";
import { stagger } from "./SiteUI";

const PLAN_LINES: Record<SitePlan, string[]> = {
  free: ["40 AI messages · 20 voice turns a day", `Bolt, Campfire Night, ${PLAN_LOOKS.free.palettes} palettes`],
  pro: ["400 AI messages · 200 voice turns a day", `${PLAN_LOOKS.pro.pets} pets, ${PLAN_LOOKS.pro.scenes} scenes, all voices`],
  ultra: ["1,500 AI messages · 800 voice turns a day", `All ${PLAN_LOOKS.ultra.pets} pets, ${PLAN_LOOKS.ultra.scenes} scenes, ${PLAN_LOOKS.ultra.palettes} palettes`],
};

export function HomePricingGrid({ currency }: { currency: Currency }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {(["free", "pro", "ultra"] as const).map((p, i) => {
        const mainPrice = currency === "INR" ? PLAN_PRICE[p].inr : PLAN_PRICE[p].usd;
        const altNote =
          p === "free"
            ? ""
            : currency === "INR"
              ? `${PLAN_PRICE[p].usd} a month outside India`
              : `${PLAN_PRICE[p].inr} a month in India`;
        return (
          <Link key={p} href="/pricing" data-reveal style={stagger(i)} className={`kl-card kl-spot kl-lift group block rounded-3xl p-7 ${p === "pro" ? "kl-glow-border" : ""}`}>
            <div className="flex items-center justify-between">
              <PlanBadge plan={p} />
              {p === "pro" && <span className="text-[11.5px] text-sun-soft">Most popular</span>}
            </div>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="kl-display text-[56px] tabular-nums text-white">{mainPrice}</span>
              <span className="text-sm text-neutral-500">{p === "free" ? "forever" : "/ month"}</span>
            </p>
            <p className="h-5 text-[12.5px] text-neutral-500">{altNote}</p>
            <ul className="mt-5 space-y-2 text-[14px] text-neutral-300">
              {PLAN_LINES[p].map((l) => (
                <li key={l} className="flex gap-2.5">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-sun" />
                  {l}
                </li>
              ))}
            </ul>
            <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-sun-soft">
              Compare plans<span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** Shows USD by default for international visitors and INR when Vercel detects India (`IN`). */
export async function GeoHomePricingGrid() {
  const h = await headers();
  const country = h.get("x-vercel-ip-country");
  const currency: Currency = country ? currencyFor(country) : "USD";
  return <HomePricingGrid currency={currency} />;
}
