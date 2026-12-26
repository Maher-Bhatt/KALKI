import { headers } from "next/headers";
import Link from "next/link";
import { type Currency } from "@/lib/billing/core";
import { requestGeo } from "@/lib/billing/razorpay";
import { PLAN_LOOKS, PLAN_PRICE, type SitePlan } from "@/lib/site";
import { PlanBadge } from "./SiteArt";
import { stagger } from "./SiteUI";

const PLAN_LINES: Record<SitePlan, string[]> = {
  free: ["30 AI messages · 15 voice turns a day", `Hosted English voice, Bolt, Campfire Night, ${PLAN_LOOKS.free.palettes} palettes`],
  pro: ["250 AI messages · 100 voice turns a day", `${PLAN_LOOKS.pro.pets} pets, ${PLAN_LOOKS.pro.scenes} scenes, Screen Vision`],
  ultra: ["800 AI messages · 350 voice turns a day", `All ${PLAN_LOOKS.ultra.pets} pets, ${PLAN_LOOKS.ultra.scenes} scenes, ${PLAN_LOOKS.ultra.palettes} palettes`],
};

export interface HomePricingCopy {
  mostPopular: string;
  forever: string;
  perMonth: string;
  outsideIndia: (usd: string) => string;
  inIndia: (inr: string) => string;
  comparePlans: string;
  freeCta?: string;
  proCta?: string;
  planLines: Record<SitePlan, readonly string[]>;
  planLabels?: Record<SitePlan, string>;
}

const DEFAULT_PRICING_COPY: HomePricingCopy = {
  mostPopular: "Most popular",
  forever: "Free plan",
  perMonth: "/ month",
  outsideIndia: (usd) => `${usd} a month outside India`,
  inIndia: (inr) => `${inr} a month in India`,
  comparePlans: "Compare plans",
  freeCta: "Get Started",
  proCta: "Upgrade to Pro",
  planLines: PLAN_LINES,
};

export function HomePricingGrid({
  currency,
  copy,
  href = "/pricing",
  freeHref = "/download",
}: {
  currency: Currency;
  href?: string;
  freeHref?: string;
  copy?: HomePricingCopy;
}) {
  const t = copy ?? DEFAULT_PRICING_COPY;
  return (
    <div className="pass-grid grid gap-4 lg:grid-cols-3">
      {(["free", "pro", "ultra"] as const).map((p, i) => {
        const mainPrice = currency === "INR" ? PLAN_PRICE[p].inr : PLAN_PRICE[p].usd;
        const altNote =
          p === "free"
            ? ""
            : currency === "INR"
              ? t.outsideIndia(PLAN_PRICE[p].usd)
              : t.inIndia(PLAN_PRICE[p].inr);
        return (
          <div key={p} data-reveal style={stagger(i)} className={`kl-card kl-spot kl-lift group flex flex-col rounded-3xl p-7 ${p === "pro" ? "kl-glow-border" : ""}`}>
            <div className="flex items-center justify-between">
              <PlanBadge plan={p} label={t.planLabels?.[p]} />

            </div>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="kl-display text-[56px] tabular-nums text-white">{mainPrice}</span>
              <span className="text-sm text-neutral-400">{p === "free" ? t.forever : t.perMonth}</span>
            </p>
            <p className="min-h-5 text-sm text-neutral-300">{altNote}</p>
            <ul className="mt-5 flex-1 space-y-2 text-[14px] text-neutral-300">
              {t.planLines[p].map((l) => (
                <li key={l} className="flex gap-2.5">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-sun" />
                  {l}
                </li>
              ))}
            </ul>
            <Link
              href={p === "free" ? freeHref : href}
              className="dk-primary mt-6 w-full justify-center text-center"
            >
              {p === "free" ? (t.freeCta ?? DEFAULT_PRICING_COPY.freeCta) : p === "ultra" ? t.comparePlans : (t.proCta ?? DEFAULT_PRICING_COPY.proCta)}
              <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
            </Link>
          </div>
        );
      })}
    </div>
  );
}

/** Shows USD by default for international visitors and INR when Vercel detects India (`IN`). */
export async function GeoHomePricingGrid({ copy, href, freeHref }: { copy?: HomePricingCopy; href?: string; freeHref?: string } = {}) {
  const { currency } = requestGeo(await headers());
  return <HomePricingGrid currency={currency} copy={copy} href={href} freeHref={freeHref} />;
}
