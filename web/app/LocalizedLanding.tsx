import Link from "next/link";
import { Suspense } from "react";
import { LANGUAGE_LINKS, LOCALIZED_PAGES, type LocaleCode } from "@/lib/i18n-landing";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { Embers } from "./fx/Embers";
import { Reel } from "./fx/Reel";
import { FunnelView } from "./FunnelBeacon";
import { Crew, DayTimeline, Fact, Marquee, NewCard, Split } from "./HomeArt";
import { GeoHomePricingGrid, HomePricingGrid, type HomePricingCopy } from "./HomePricingCards";
import { JsonLd } from "./JsonLd";
import { LanguageLink } from "./LanguageSwitcher";
import { NotchDemo } from "./NotchDemo";
import { DesktopStage, Icon, SceneCard } from "./SiteArt";
import { VoiceDemo } from "./SiteArt";
import { Band, CtaBand, Faq, PrimaryLink, SecondaryLink, SectionMark, TextLink, stagger } from "./SiteUI";
import { StoreButton } from "./StoreButton";

const FEATURED_SCENES = ["campfire", "pookie", "rain", "synthwave", "aurora", "sakura"] as const;

export function LocalizedLanding({ locale }: { locale: LocaleCode }) {
  const c = LOCALIZED_PAGES[locale];
  const path = `/${c.code}`;
  const url = `${SITE.url}${path}`;

  const appJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "KALKI",
    operatingSystem: SITE.os,
    applicationCategory: "ProductivityApplication",
    softwareVersion: SITE.version,
    inLanguage: c.code,
    isAccessibleForFree: true,
    url,
    installUrl: SITE.storeUrl,
    downloadUrl: `${SITE.url}/download`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: c.code === "hi" ? "INR" : "USD",
      availability: "https://schema.org/InStock",
    },
  };

  const sceneNames = Object.fromEntries(
    Object.entries(c.sceneCards).map(([k, v]) => [k, v.name]),
  );

  const pricingCopy: HomePricingCopy = {
    mostPopular: c.pricingCardCopy.mostPopular,
    forever: c.pricingCardCopy.forever,
    perMonth: c.pricingCardCopy.perMonth,
    outsideIndia: (usd) => `${usd} ${c.pricingCardCopy.outsideIndiaLabel}`,
    inIndia: (inr) => `${inr} ${c.pricingCardCopy.inIndiaLabel}`,
    comparePlans: c.pricingCardCopy.comparePlans,
    planLines: c.pricingCardCopy.planLines,
    planLabels: c.planLabels,
  };

  return (
    <main lang={c.code}>
      <FunnelView event="landing_view" />
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: c.homeLabel, path: "/" },
            { name: c.breadcrumbName, path },
          ]),
          faqJsonLd(c.faqs),
          appJsonLd,
        ]}
      />

      {/* ───────── Hero ───────── */}
      <section className="relative isolate -mt-16 overflow-hidden pt-16">
        <Embers className="absolute inset-0 -z-10 size-full" />
        <div
          className="absolute inset-0 -z-20 bg-[radial-gradient(70rem_40rem_at_65%_45%,rgb(240_162_79/0.16),transparent_65%),radial-gradient(40rem_30rem_at_10%_10%,rgb(185_164_255/0.08),transparent_70%)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-20 mx-auto flex max-w-7xl justify-between px-6"
          aria-hidden="true"
        >
          <span className="kl-mono-label kl-rise" style={stagger(0)}>
            KALKI — v{SITE.version}
          </span>
          <span className="kl-mono-label kl-rise hidden sm:block" style={stagger(1)}>
            {c.heroStatusRight}
          </span>
        </div>
        <div className="mx-auto grid min-h-[calc(100svh-4rem)] max-w-7xl items-center gap-12 px-6 pb-20 pt-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Link
              href="/changelog"
              className="kl-rise group inline-flex items-center gap-2 rounded-full border border-sun/25 bg-sun/[0.07] py-1 pl-1 pr-3 text-[12.5px] text-sun-soft backdrop-blur-md transition-colors hover:border-sun/45"
              style={stagger(1)}
            >
              <span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-semibold text-[#1a0f04]">
                {SITE.version}
              </span>
              {c.heroBadgeText}
              <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </Link>
            <h1 className="kl-display mt-7 text-[52px] text-white sm:text-[84px] xl:text-[104px]">
              <Split text={c.heroTitleStart} />
              <br />
              <span className="kl-split-word inline-block" style={stagger(13)}>
                <span className="kl-shine">{c.heroTitleAccent}</span>
              </span>
            </h1>
            <p
              className="kl-rise mt-7 max-w-xl text-pretty text-[17.5px] leading-relaxed text-neutral-300"
              style={stagger(4)}
            >
              {c.heroIntro}
            </p>
            <div className="kl-rise mt-9 flex flex-wrap items-center gap-3" style={stagger(5)}>
              <PrimaryLink href="/download">{c.ctaDownload}</PrimaryLink>
              <StoreButton compact prefix={c.storePrefix} comingSoon={c.storeComingSoon} />
              <SecondaryLink href="#reel">{c.ctaWatchReel}</SecondaryLink>
            </div>
            <p className="kl-rise mt-5 text-[13px] text-neutral-500" style={stagger(6)}>
              {c.heroSubnote}
            </p>
          </div>
          <div className="kl-rise" style={stagger(4)}>
            <div className="kl-tilt">
              <DesktopStage
                ariaLabel={c.stageAriaLabel}
                pillLabels={c.notchPill}
                sceneNames={sceneNames}
                planLabels={c.planLabels}
              />
            </div>
          </div>
        </div>
        <a
          href="#reel"
          className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 md:flex"
          aria-label={c.ctaWatchReel}
        >
          <span className="kl-mono-label">{c.scrollLabel}</span>
          <span className="h-10 w-px overflow-hidden bg-white/10">
            <span className="kl-scroll-cue block h-full w-full bg-sun" />
          </span>
        </a>
      </section>

      <Marquee words={[...c.marqueeWords]} />

      {/* ───────── Showreel ───────── */}
      <section id="reel" className="scroll-mt-20 px-4 pb-8 pt-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div data-reveal className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <SectionMark index={0}>{c.reelEyebrow}</SectionMark>
              <h2 className="kl-display text-[40px] text-white sm:text-[66px]">
                {c.reelTitleStart}
                <span className="kl-shine">{c.reelTitleAccent}</span>
              </h2>
            </div>
            <p className="max-w-sm text-[15px] leading-relaxed text-neutral-400">{c.reelIntro}</p>
          </div>
          <Reel copy={c.reelCopy} />
        </div>
      </section>

      {/* ───────── Numbers (all real) ───────── */}
      <section className="px-6 py-20">
        <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {c.facts.map((f, i) => (
            <Fact key={f.label} i={i} n={f.n} label={f.label} note={f.note} />
          ))}
        </div>
      </section>

      {/* ───────── New in {SITE.version} ───────── */}
      <Band
        index={1}
        eyebrow={c.newEyebrow}
        title={
          <>
            {c.newTitleStart}
            <span className="kl-shine">{c.newTitleAccent}</span>
            {c.newTitleEnd}
          </>
        }
        intro={c.newIntro}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {c.newItems.map((n, i) => (
            <NewCard key={n.title} n={i + 1} i={i} title={n.title} badgePrefix={c.newBadgePrefix}>
              {n.text}
            </NewCard>
          ))}
        </div>
        <p className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2" data-reveal>
          <TextLink href="/changelog">{c.newLinkChangelog}</TextLink>
          <TextLink href="/features#shield">{c.newLinkProofs}</TextLink>
        </p>
      </Band>

      {/* ───────── Voice ───────── */}
      <Band
        index={2}
        className="overflow-hidden"
        eyebrow={c.voiceEyebrow}
        title={
          <>
            {c.voiceTitleStart}
            <span className="kl-shine">{c.voiceTitleAccent}</span>
            {c.voiceTitleEnd}
          </>
        }
      >
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div data-reveal>
            <p className="max-w-lg text-pretty text-[16px] leading-relaxed text-neutral-400">{c.voiceIntro}</p>
            <ul className="mt-6 space-y-2.5 text-[14.5px] text-neutral-300">
              {c.voiceBullets.map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-sun" />
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
              <TextLink href="/ai-voice-assistant">{c.voiceLinkGlobal}</TextLink>
              <TextLink href="/hindi-voice-assistant">{c.voiceLinkHindi}</TextLink>
            </p>
          </div>
          <div data-reveal="scale" style={stagger(1)}>
            <VoiceDemo holdToTalkLabel={c.voiceHoldToTalk} lines={c.voiceDemoLines} />
          </div>
        </div>
      </Band>

      {/* ───────── Notch ───────── */}
      <Band
        index={3}
        eyebrow={c.notchEyebrow}
        title={
          <>
            {c.notchTitleStart}
            <span className="kl-shine">{c.notchTitleAccent}</span>
            {c.notchTitleEnd}
          </>
        }
        intro={c.notchIntro}
      >
        <div data-reveal="scale">
          <NotchDemo
            copy={{
              ...c.notchDemo,
              planLabels: {
                Free: c.planLabels.free,
                Pro: c.planLabels.pro,
                Ultra: c.planLabels.ultra,
              },
            }}
          />
        </div>
        <p className="mt-8" data-reveal>
          <TextLink href="/windows-notch">{c.notchLink}</TextLink>
        </p>
      </Band>

      {/* ───────── A day with KALKI ───────── */}
      <Band
        index={4}
        eyebrow={c.dayEyebrow}
        title={
          <>
            {c.dayTitleStart}
            <span className="kl-shine">{c.dayTitleAccent}</span>
          </>
        }
        intro={c.dayIntro}
      >
        <DayTimeline moments={[...c.moments]} />
      </Band>

      {/* ───────── Scenes ───────── */}
      <Band
        index={5}
        eyebrow={c.scenesEyebrow}
        title={
          <>
            {c.scenesTitleStart}
            <span className="kl-shine">{c.scenesTitleAccent}</span>
          </>
        }
        intro={c.scenesIntro}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED_SCENES.map((id, i) => {
            const card = c.sceneCards[id];
            return (
              <SceneCard
                key={id}
                id={id}
                i={i}
                title={card?.name}
                blurb={card?.blurb}
              />
            );
          })}
        </div>
        <p data-reveal className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-neutral-500">
          <span>
            {c.scenesMorePrefix} {c.scenesMoreNames}
          </span>
          <TextLink href="/features#looks">{c.scenesLink}</TextLink>
        </p>
      </Band>

      {/* ───────── Pets ───────── */}
      <Band
        index={6}
        eyebrow={c.petsEyebrow}
        title={
          <>
            {c.petsTitleStart}
            <span className="kl-shine">{c.petsTitleAccent}</span>
          </>
        }
        intro={c.petsIntro}
      >
        <div data-reveal="scale">
          <Crew petNames={c.petNames} planLabels={c.planLabels} />
        </div>
        <p className="mt-8" data-reveal>
          <TextLink href="/desktop-pets">{c.petsLink}</TextLink>
        </p>
      </Band>

      {/* ───────── Everyday ───────── */}
      <Band index={7} eyebrow={c.everydayEyebrow} title={c.everydayTitle}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {c.everyday.map((f, i) => (
            <div key={f.title} data-reveal style={stagger(i)} className="kl-card kl-spot kl-lift rounded-2xl p-6">
              <div className="grid size-10 place-items-center rounded-xl bg-sun/10 text-sun ring-1 ring-inset ring-sun/20">
                <Icon name={f.icon} />
              </div>
              <p className="mt-4 font-medium text-neutral-100">{f.title}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-neutral-400">{f.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-8" data-reveal>
          <TextLink href="/features">{c.everydayLink}</TextLink>
        </p>
      </Band>

      {/* ───────── Pricing teaser ───────── */}
      <Band
        index={8}
        eyebrow={c.pricingEyebrow}
        title={
          <>
            {c.pricingTitleStart}
            <span className="kl-shine">{c.pricingTitleAccent}</span>
            {c.pricingTitleEnd}
          </>
        }
        intro={c.pricingIntro}
      >
        <Suspense fallback={<HomePricingGrid currency={c.code === "hi" ? "INR" : "USD"} copy={pricingCopy} />}>
          <GeoHomePricingGrid copy={pricingCopy} />
        </Suspense>
      </Band>

      {/* ───────── Questions ───────── */}
      <Band index={9} eyebrow={c.faqEyebrow} title={c.faqTitle}>
        <Faq items={[...c.faqs]} />
        <p className="mt-8 text-sm text-neutral-400">
          {c.faqMorePrefix}
          <Link href="/faq" className="text-sun-soft hover:underline">
            {c.faqLinkLabel}
          </Link>
          {c.faqMoreMid}
          <Link href="/support" className="text-sun-soft hover:underline">
            {c.supportLinkLabel}
          </Link>
          {c.faqMoreSuffix}
        </p>
        <div className="mt-10 border-t border-white/[0.07] pt-6">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-neutral-500">{c.languagesTitle}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {LANGUAGE_LINKS.map((l) => (
              <li key={l.code}>
                <LanguageLink
                  href={l.href}
                  code={l.code}
                  className={`inline-block rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                    l.code === c.code
                      ? "border-sun/60 bg-sun/10 text-sun-soft"
                      : "border-white/10 text-neutral-300 hover:border-white/25 hover:text-white"
                  }`}
                >
                  {l.label}
                </LanguageLink>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      {/* ───────── Closing CTA ───────── */}
      <CtaBand
        title={
          <>
            {c.ctaTitleStart}
            <span className="kl-shine">{c.ctaTitleAccent}</span>
          </>
        }
        intro={c.ctaIntro}
        scene="campfire"
      >
        <PrimaryLink href="/download">{c.ctaDownload}</PrimaryLink>
        <SecondaryLink href="/pricing">{c.ctaPlans}</SecondaryLink>
      </CtaBand>
    </main>
  );
}
