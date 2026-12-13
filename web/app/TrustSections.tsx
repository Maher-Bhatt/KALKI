/* eslint-disable @next/next/no-img-element -- reuses existing static pet sprite */
import { getGitHubStars } from "@/lib/githubStats";
import { TRUST_COPY, type TrustCopy } from "@/lib/i18n/trust";
import type { ChromeLocale } from "@/lib/i18n/types";
import { SITE } from "@/lib/site";
import { STORE_RATING, STORE_RATING_COUNT, TESTIMONIALS } from "@/lib/trustData";
import { Band, TextLink, stagger } from "./SiteUI";

function getCopy(locale: ChromeLocale): TrustCopy {
  return TRUST_COPY[locale] ?? TRUST_COPY.en;
}

/**
 * Compact proof strip directly beneath hero CTAs.
 * GitHub stars are fetched at build time / revalidated daily via `getGitHubStars()`,
 * falling back cleanly to the text pill if unavailable. Microsoft Store rating renders
 * only when real Partner Center values are filled in `web/lib/trustData.ts`.
 */
export async function ProofStrip({ locale = "en" }: { locale?: ChromeLocale }) {
  const t = getCopy(locale).proofStrip;
  const stars = await getGitHubStars();
  const hasStoreRating = STORE_RATING !== null && STORE_RATING_COUNT !== null;

  return (
    <div
      className="kl-rise mt-4 flex flex-wrap items-center gap-2 text-[12px] text-neutral-300"
      style={stagger(6)}
      aria-label="Verified links and release proof"
    >
      <a
        href={SITE.storeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 transition-colors hover:border-sun/45 hover:text-white"
      >
        <span className="size-1.5 rounded-full bg-sage" aria-hidden="true" />
        <span className="font-medium text-white">{t.storeLabel}</span>
        <span className="text-neutral-300">
          {hasStoreRating
            ? t.storeRatingTemplate
                .replace("{score}", STORE_RATING!.toFixed(1))
                .replace("{count}", STORE_RATING_COUNT!.toLocaleString())
            : t.storeFallback}
        </span>
      </a>

      <a
        href={SITE.repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 transition-colors hover:border-sun/45 hover:text-white"
      >
        {stars !== null ? (
          <span className="font-medium text-white">
            {t.githubStarsTemplate.replace("{count}", stars.toLocaleString())}
          </span>
        ) : (
          <>
            <span className="font-medium text-white">{t.githubLabel}</span>
            <span className="text-neutral-300">{t.githubFallback}</span>
          </>
        )}
      </a>

      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.02] px-3 py-1 text-neutral-300">
        {t.usersFallback}
      </span>
    </div>
  );
}

/**
 * Empty-safe testimonials section: renders nothing when `TESTIMONIALS` in `web/lib/trustData.ts`
 * has zero verified quotes.
 */
export function TestimonialsSection({
  index,
  locale = "en",
}: {
  index?: number;
  locale?: ChromeLocale;
}) {
  if (TESTIMONIALS.length === 0) return null;
  const t = getCopy(locale).testimonials;

  return (
    <Band
      index={index}
      eyebrow={t.eyebrow}
      title={
        <>
          {t.titleStart}
          <span className="kl-shine">{t.titleAccent}</span>
        </>
      }
      intro={t.intro}
    >
      <div className="grid gap-4 md:grid-cols-3">
        {TESTIMONIALS.slice(0, 3).map((item, i) => (
          <figure
            key={`${item.author}-${i}`}
            data-reveal
            style={stagger(i)}
            className="kl-card kl-spot kl-lift flex flex-col justify-between rounded-2xl p-6"
          >
            <blockquote className="text-[15px] leading-relaxed text-neutral-200">
              &ldquo;{item.quote}&rdquo;
            </blockquote>
            <figcaption className="mt-5 border-t border-white/[0.07] pt-4 text-[13px]">
              <p className="font-medium text-white">{item.author}</p>
              <p className="text-neutral-400">
                {item.role}
                {item.source ? ` · ${item.source}` : ""}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </Band>
  );
}

/**
 * Maker story block ("Made in India by Maher Hardik Bhatt") with the 3 principles
 * and a scroll-triggered Bolt peek micro-moment.
 */
export function MakerStorySection({
  index,
  locale = "en",
}: {
  index?: number;
  locale?: ChromeLocale;
}) {
  const t = getCopy(locale).maker;

  return (
    <Band
      index={index}
      eyebrow={t.eyebrow}
      title={
        <>
          {t.titleStart}
          <span className="kl-shine">{t.titleAccent}</span>
        </>
      }
      intro={t.intro}
    >
      <div data-reveal className="kl-card kl-spot relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center rounded-full border border-sun/35 bg-sun/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-sun-soft">
              {t.badge}
            </span>
          </div>
          <TextLink href="/about">{t.cta}</TextLink>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {t.principles.map((p, i) => (
            <div key={p.title} data-reveal style={stagger(i)} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-sun">0{i + 1}</p>
              <h3 className="mt-2 text-[17px] font-semibold text-white">{p.title}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-neutral-300">{p.text}</p>
            </div>
          ))}
        </div>

        {/* Scroll-triggered Bolt peek moment (disabled in prefers-reduced-motion) */}
        <div className="pointer-events-none mt-4 flex justify-end md:mt-2">
          <div className="kl-pet-peek flex items-center gap-3">
            <img
              src="/art/pets/bolt-wave.png"
              alt={t.petAlt}
              width={72}
              height={72}
              loading="lazy"
              className="size-16 object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.6)] sm:size-20"
            />
          </div>
        </div>
      </div>
    </Band>
  );
}

/**
 * Honest comparison: KALKI vs Microsoft Copilot vs Generic voice assistant.
 */
export function ComparisonSection({
  index,
  locale = "en",
}: {
  index?: number;
  locale?: ChromeLocale;
}) {
  const t = getCopy(locale).comparison;

  return (
    <Band
      index={index}
      eyebrow={t.eyebrow}
      title={
        <>
          {t.titleStart}
          <span className="kl-shine">{t.titleAccent}</span>
        </>
      }
      intro={t.intro}
    >
      <div data-reveal className="kl-card overflow-x-auto rounded-2xl">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/[0.08] text-neutral-300">
              <th scope="col" className="w-[28%] px-5 py-4 font-medium text-neutral-200">
                {t.colFeature}
              </th>
              <th scope="col" className="w-[26%] bg-sun/[0.07] px-5 py-4 font-semibold text-sun-soft">
                {t.colKalki}
              </th>
              <th scope="col" className="w-[23%] px-5 py-4 font-medium text-neutral-200">
                {t.colCopilot}
              </th>
              <th scope="col" className="w-[23%] px-5 py-4 font-medium text-neutral-200">
                {t.colGeneric}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {t.rows.map((r) => (
              <tr key={r.feature} className="transition-colors hover:bg-white/[0.02]">
                <th scope="row" className="px-5 py-3.5 font-medium text-neutral-100">
                  {r.feature}
                </th>
                <td className="bg-sun/[0.05] px-5 py-3.5 font-medium text-white">{r.kalki}</td>
                <td className="px-5 py-3.5 text-neutral-300">{r.copilot}</td>
                <td className="px-5 py-3.5 text-neutral-400">{r.generic}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[13px] text-neutral-400">{t.note}</p>
    </Band>
  );
}

/**
 * Localized 3-Day Ultra Trial + First-100 Founders Circle online meet strip for all 7 locales.
 */
export function PricingPerksStrip({ locale = "en" }: { locale?: ChromeLocale }) {
  const p = getCopy(locale).pricingPerks;
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-sun/30 bg-sun/[0.07] px-5 py-4">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">{p.trialBadge}</p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-neutral-200">{p.trialText}</p>
      </div>
      <div className="rounded-2xl border border-white/[0.12] bg-white/[0.03] px-5 py-4">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun-soft">{p.foundersBadge}</p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-neutral-200">{p.foundersText}</p>
      </div>
    </div>
  );
}
