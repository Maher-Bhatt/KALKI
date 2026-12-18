import { headers } from "next/headers";
import Link from "next/link";
import { DEFAULT_LIMITS, type Currency } from "@/lib/billing/core";
import { requestGeo } from "@/lib/billing/razorpay";
import { PLAN_LOOKS, PLAN_PRICE, type SitePlan } from "@/lib/site";
import { PlanBadge } from "./SiteArt";
import { stagger } from "./SiteUI";

const PLAN_LINES: Record<SitePlan, string[]> = {
  free: [`${DEFAULT_LIMITS.free.messages} AI messages · ${DEFAULT_LIMITS.free.voice} voice turns a day`, `Bolt, Campfire Night, ${PLAN_LOOKS.free.palettes} palettes`],
  pro: [`${DEFAULT_LIMITS.pro.messages} AI messages · ${DEFAULT_LIMITS.pro.voice} voice turns a day`, `${PLAN_LOOKS.pro.pets} pets, ${PLAN_LOOKS.pro.scenes} scenes, hosted English voice`],
  ultra: ["500 AI messages · 200 voice turns a day", `All ${PLAN_LOOKS.ultra.pets} pets, ${PLAN_LOOKS.ultra.scenes} scenes, ${PLAN_LOOKS.ultra.palettes} palettes`],
};

export interface HomePricingCopy {
  mostPopular: string;
  forever: string;
  perMonth: string;
  outsideIndia: (usd: string) => string;
  inIndia: (inr: string) => string;
  comparePlans: string;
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
  planLines: PLAN_LINES,
};

export function HomePricingGrid({ currency, copy }: { currency: Currency; copy?: HomePricingCopy }) {
  const t = copy ?? DEFAULT_PRICING_COPY;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(["free", "pro"] as const).map((p, i) => {
        const mainPrice = currency === "INR" ? PLAN_PRICE[p].inr : PLAN_PRICE[p].usd;
        const altNote =
          p === "free"
            ? ""
            : currency === "INR"
              ? t.outsideIndia(PLAN_PRICE[p].usd)
              : t.inIndia(PLAN_PRICE[p].inr);
        return (
          <Link key={p} href="/pricing" data-reveal style={stagger(i)} className={`kl-card kl-spot kl-lift group block rounded-3xl p-7 ${p === "pro" ? "kl-glow-border" : ""}`}>
            <div className="flex items-center justify-between">
              <PlanBadge plan={p} label={t.planLabels?.[p]} />
              {p === "pro" && <span className="text-[11.5px] text-sun-soft">{t.mostPopular}</span>}
            </div>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="kl-display text-[56px] tabular-nums text-white">{mainPrice}</span>
              <span className="text-sm text-neutral-400">{p === "free" ? t.forever : t.perMonth}</span>
            </p>
            <p className="h-5 text-[12.5px] text-neutral-400">{altNote}</p>
            <ul className="mt-5 space-y-2 text-[14px] text-neutral-300">
              {t.planLines[p].map((l) => (
                <li key={l} className="flex gap-2.5">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-sun" />
                  {l}
                </li>
              ))}
            </ul>
            <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-sun-soft">
              {t.comparePlans}<span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** Shows USD by default for international visitors and INR when Vercel detects India (`IN`). */
export async function GeoHomePricingGrid({ copy }: { copy?: HomePricingCopy } = {}) {
  const { currency } = requestGeo(await headers());
  return <HomePricingGrid currency={currency} copy={copy} />;
}
