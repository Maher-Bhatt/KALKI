/* eslint-disable @next/next/no-img-element -- reuses existing static pet sprite */
import Link from "next/link";
import { horizon } from "@/lib/i18n/horizon";
import { getGitHubStars, getInstallerDownloads } from "@/lib/githubStats";
import { TRUST_COPY, type TrustCopy } from "@/lib/i18n/trust";
import { VOICE_GUIDE } from "@/lib/i18n/voiceGuide";
import type { ChromeLocale } from "@/lib/i18n/types";
import { SITE } from "@/lib/site";
import { sitePath } from "@/lib/studioRoutes";
import { STORE_RATING, STORE_RATING_COUNT, TESTIMONIALS } from "@/lib/trustData";
import { Band, TextLink, stagger } from "./SiteUI";

function getCopy(locale: ChromeLocale): TrustCopy {
  return TRUST_COPY[locale] ?? TRUST_COPY.en;
}

const MIN_GITHUB_STARS_TO_SHOW = 50;

export function ProofStripMarkup({
  locale = "en",
  stars = null,
  downloads = null,
}: {
  locale?: ChromeLocale;
  stars?: number | null;
  downloads?: number | null;
}) {
  const t = getCopy(locale).proofStrip;
  const hasStoreRating = STORE_RATING !== null && STORE_RATING_COUNT !== null;
  const showStars = stars !== null && stars >= MIN_GITHUB_STARS_TO_SHOW;

  return (
    <div
      className="kl-rise mt-3 flex flex-wrap items-center gap-2.5 text-sm text-neutral-200"
      style={stagger(4)}
      aria-label="Verified links and release proof"
    >
      <a
        href={SITE.storeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 transition-colors hover:border-sun/45 hover:text-white"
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
        href={downloads ? SITE.repoUrl + "/releases" : SITE.repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 transition-colors hover:border-sun/45 hover:text-white"
      >
        {downloads && <span className="font-medium text-white">
          {downloads.toLocaleString(locale)} {horizon[locale].downloads}
        </span>}
        {showStars ? (
          <span className="font-medium text-white">
            {t.githubStarsTemplate.replace("{count}", stars!.toLocaleString())}
          </span>
        ) : downloads ? null : (
          <>
            <span className="font-medium text-white">{t.githubLabel}</span>
            <span className="text-neutral-300">{t.githubFallback}</span>
          </>
        )}
      </a>
    </div>
  );
}

/**
 * Compact proof strip directly beneath hero CTAs.
 * GitHub stars are fetched at build time / revalidated daily via `getGitHubStars()`,
 * only shown once >= 50 stars; otherwise falls back cleanly to source-available badge.
 */
export async function ProofStrip({ locale = "en" }: { locale?: ChromeLocale }) {
  const [stars, downloads] = await Promise.all([getGitHubStars(), getInstallerDownloads()]);
  return <ProofStripMarkup locale={locale} stars={stars} downloads={downloads} />;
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
 * Voice commands, offline/local-first workflow, Windows 10/11 system requirements,
 * and rich descriptive internal links in the existing dark twilight aesthetic.
 */
export function VoiceAndSystemBand({ locale = "en" }: { locale?: ChromeLocale }) {
  const g = VOICE_GUIDE[locale] ?? VOICE_GUIDE.en;
  const quickLinks = [
    { href: sitePath(locale, "/features"), label: g.links.features },
    { href: "/ai-voice-assistant", label: g.links.voiceAssistant },
    { href: "/windows-notch", label: g.links.windowsNotch },
    { href: "/desktop-pets", label: g.links.desktopPets },
    { href: "/themes", label: g.links.themes },
    { href: sitePath(locale, "/pricing"), label: g.links.pricing, isDownload: false },
    { href: sitePath(locale, "/download"), label: g.links.download, isDownload: true },
    { href: "/about", label: g.links.about, isDownload: false },
  ];

  return (
    <Band eyebrow={g.eyebrow} title={<>{g.titleStart}<span className="kl-shine">{g.titleAccent}</span></>} intro={g.intro}>
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div data-reveal className="kl-card kl-spot rounded-3xl p-6 sm:p-7">
          <h3 className="text-lg font-semibold text-white">{g.commandsTitle}</h3>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            {g.commands.map((cmd, i) => (
              <div key={cmd.say} data-reveal style={stagger(i)} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                <dt>
                  <span className="inline-flex rounded-full border border-sun/35 bg-sun/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-sun-soft">
                    {cmd.badge}
                  </span>
                  <span className="mt-2.5 block font-medium text-white">{cmd.say}</span>
                </dt>
                <dd className="mt-1.5 text-[14px] leading-relaxed text-neutral-300">{cmd.does}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div data-reveal className="kl-card kl-spot flex flex-col justify-between rounded-3xl p-6 sm:p-7">
          <div>
            <h3 className="text-lg font-semibold text-white">{g.specsTitle}</h3>
            <dl className="mt-4 divide-y divide-white/[0.07]">
              {g.specs.map((row) => (
                <div key={row.label} className="py-3 first:pt-0 last:pb-0">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-400">{row.label}</dt>
                  <dd className="mt-1 text-[14.5px] font-medium text-neutral-100">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-6 border-t border-white/[0.08] pt-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sun-soft">{g.exploreLabel}</p>
            <nav aria-label={g.exploreLabel} className="mt-3 flex flex-wrap gap-2">
              {quickLinks.map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className={
                    lnk.isDownload
                      ? "rounded-full border border-[#D97736] bg-[#D97736] px-3.5 py-1 text-[12.5px] font-semibold text-[#1b1010] transition-colors hover:border-[#e68646] hover:bg-[#e68646]"
                      : "rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 text-[12.5px] text-neutral-200 transition-colors hover:border-sun/45 hover:text-white"
                  }
                >
                  {lnk.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-white/[0.08] pb-5">
          <span className="inline-flex items-center rounded-full border border-sun/35 bg-sun/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-sun-soft">
            {t.badge}
          </span>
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
