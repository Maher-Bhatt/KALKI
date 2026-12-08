import Link from "next/link";
import { LANGUAGE_LINKS, LOCALIZED_PAGES, type LocaleCode } from "@/lib/i18n-landing";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { FunnelView } from "./FunnelBeacon";
import { JsonLd } from "./JsonLd";
import { LanguageLink } from "./LanguageSwitcher";
import { Icon } from "./SiteArt";
import { Band, CtaBand, Faq, FeatureGrid, Hero, PrimaryLink, SecondaryLink, stagger } from "./SiteUI";
import { StoreButton } from "./StoreButton";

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

      <Hero
        eyebrow={c.eyebrow}
        title={
          <>
            {c.heroTitleStart}
            <span className="kl-gradient-text">{c.heroTitleAccent}</span>
          </>
        }
        intro={c.heroIntro}
      >
        <StoreButton />
        <PrimaryLink href="/download">{c.ctaDownload}</PrimaryLink>
        <SecondaryLink href="/pricing">{c.ctaPricing}</SecondaryLink>
      </Hero>

      <Band eyebrow={c.commandsEyebrow} title={c.commandsTitle} intro={c.commandsIntro}>
        <div className="grid gap-4 md:grid-cols-2">
          {c.commands.map((cmd, i) => (
            <div key={cmd.say} data-reveal style={stagger(i)} className="kl-card kl-spot rounded-2xl p-6">
              <p className="font-mono text-sm text-sun-soft">{cmd.say}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-neutral-300">{cmd.result}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band eyebrow={c.featuresEyebrow} title={c.featuresTitle}>
        <FeatureGrid
          items={c.features.map((f) => ({
            icon: <Icon name={f.icon} />,
            title: f.title,
            text: f.text,
          }))}
        />
      </Band>

      <Band eyebrow={c.pricingEyebrow} title={c.pricingTitle} intro={c.pricingIntro}>
        <div className="grid gap-4 md:grid-cols-3">
          {c.plans.map((p, i) => (
            <Link
              key={p.name}
              href="/pricing"
              data-reveal
              style={stagger(i)}
              className={`kl-card kl-spot kl-lift block rounded-2xl p-6 ${p.name === "Pro" ? "kl-glow-border" : ""}`}
            >
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-sun">{p.name}</p>
              <p className="mt-3 text-2xl font-semibold text-white">{p.price}</p>
              <p className="mt-2 text-[14px] leading-relaxed text-neutral-400">{p.detail}</p>
            </Link>
          ))}
        </div>
      </Band>

      <Band eyebrow={c.faqEyebrow} title={c.faqTitle}>
        <Faq items={[...c.faqs]} />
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

      <CtaBand title={c.ctaTitle} intro={c.ctaIntro} scene="golden">
        <PrimaryLink href="/download">{c.ctaDownload}</PrimaryLink>
        <SecondaryLink href="/pricing">{c.ctaPricing}</SecondaryLink>
      </CtaBand>
    </main>
  );
}
