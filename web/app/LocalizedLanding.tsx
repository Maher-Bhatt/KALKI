import { PlatformMark } from "./PlatformMark";
import { BookSpotlight } from "./ProductBook";
import { downloads } from "@/lib/i18n/downloads";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CHROME_COPY, LOCALIZED_PAGES, type ChromeLocale } from "@/lib/i18n-landing";
import { studio } from "@/lib/i18n/studio";
import { homePath, marketPath, sitePath } from "@/lib/studioRoutes";
import { featured } from "./FeaturedScenes";
import { install } from "@/lib/i18n/install";
import { faqJsonLd, productPageJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { NearbyCamp, NearbyCrossing, NearbyDesktop, NearbyRelic, NearbyScene } from "./Nearby";
import { FunnelView, TrackedLink } from "./FunnelBeacon";
import { PlansPlaceholder } from "./PlansPlaceholder";
import { GeoHomePricingGrid, type HomePricingCopy } from "./HomePricingCards";
import { SoftwareDetails } from "./SoftwareDetails";
import { JsonLd } from "./JsonLd";
import { Icon } from "./SiteArt";
import { PixelVista, PixelSigil } from "./PixelVista";
import { Arrow, Faq } from "./SiteUI";
import { PixelSky } from "./PixelSky";
import { TourButton } from "./fx/Reel";
import { PixelType } from "./PixelType";
import { ComparisonSection, MakerStorySection, ProofStrip, ProofStripMarkup, TestimonialsSection, VoiceAndSystemBand } from "./TrustSections";
import { betaName } from "@/lib/beta";
import { horizon } from "@/lib/i18n/horizon";

const tasks = [
  { icon: "calendar", title: "Plan a session", text: "Write down one task, set a reminder and start a focus timer." },
  { icon: "shield", title: "Check a link", text: "Use Shield to inspect a suspicious link before opening it." },
  { icon: "clock", title: "Review screen time", text: "See which apps took up your afternoon, grouped by category." },
  { icon: "bolt", title: "Speak a command", text: "Say “open Calculator” or “turn the volume down”. Everyday PC commands work offline." },
  { icon: "lock", title: "Choose what stays offline", text: "Use PC commands without a cloud AI key. Turn to the cloud for questions when you choose." },
  { icon: "music", title: "Keep listening", text: "Follow synced lyrics and control music without covering your work." },
] as const;

const FAQ = [
  { q: "Which languages does KALKI support?", a: "Choose English, Hindi, Spanish, French, German, Japanese or Dutch during setup or in Settings. Hinglish mixes Hindi and English. Voice availability and offline commands vary by language." },
  { q: "What can I do for free?", a: "Use the notch, keep Bolt on your desktop, switch between all 15 palettes and run offline PC commands. Some marketplace packs cost extra." },
  { q: "Which computers can run KALKI?", a: "Windows 10 and 11 (64-bit) are stable. Public betas are available for Apple Silicon and Intel Macs, and for x86-64 Linux." },
  { q: "What works without internet?", a: "Open apps and change the volume offline. Account services, purchases and optional cloud AI need a connection." },
  { q: "Do I need an AI key?", a: "No. KALKI Cloud handles questions within your plan’s limits." },
];

export function LocalizedLanding({ locale }: { locale: ChromeLocale }) {
  const c = locale === "en" ? null : LOCALIZED_PAGES[locale];
  const t = studio[locale];
  const hero = horizon[locale];
  const nav = CHROME_COPY[locale].nav;
  const market = marketPath(locale);
  const faq = c?.faqs ?? FAQ;
  const pricingCopy: HomePricingCopy | undefined = c ? {
    ...c.pricingCardCopy, planLabels: c.planLabels,
    outsideIndia: usd => usd + " " + c.pricingCardCopy.outsideIndiaLabel,
    inIndia: inr => inr + " " + c.pricingCardCopy.inIndiaLabel,
  } : undefined;
  const features = c ? c.everyday.map(f => f.icon === "lock" ? {...f,title:install[locale].trust} : f) : tasks;
  return (
    <main lang={locale} className="dk-home">
      <FunnelView event="landing_view"/>
      <SoftwareDetails />
      <JsonLd data={productPageJsonLd(homePath(locale), locale, `KALKI · ${hero.first} ${hero.second} ${hero.accent}`)} />
      <JsonLd data={faqJsonLd(faq)} />
      <section className="px-hero">
        <PixelSky play={hero.play} pause={hero.pause}/>
        <div className="dk-width px-content">
          <p className="dk-tag">
            <svg width="29" height="22" fill="currentColor" viewBox="0 0 29 22" aria-hidden>
              {[6,14,22,10,16,6].map((h,i)=><rect key={i} x={i*5} y={11-h/2} width="3" height={h}/>)}
            </svg>{hero.label}
          </p>
          <h1>{hero.first} <span className="px-line">{hero.second} <em><PixelType text={hero.accent}/></em></span></h1>
          <p className="dk-intro">{hero.description}</p>
          <div className="dk-actions">
            <TrackedLink href={sitePath(locale,"/download")} event="download_click" className="dk-primary">
              <Icon name="download"/>{t.get}
            </TrackedLink>
            <TourButton locale={locale} />
          </div>
          <nav className="px-byline platform-row" aria-label={downloads[locale].available}>
            <Link prefetch={false} href={sitePath(locale,"/download") + "#windows"}><PlatformMark id="windows"/>Windows</Link>
            <Link prefetch={false} href="/download/macos" hrefLang="en"><PlatformMark id="macos"/>macOS <small>{betaName[locale]}</small></Link>
            <Link prefetch={false} href="/download/linux" hrefLang="en"><PlatformMark id="linux"/>Linux <small>{betaName[locale]}</small></Link>
          </nav>
          <div className="release-row">
            <Link href="/changelog" prefetch={false}>v{SITE.version} ↗</Link>
            <a href="#live-copilot">Live Copilot ↓</a>
            {locale === "en" && <Link href="/docs#tour" prefetch={false}>Product tour →</Link>}
          </div>
          <Suspense fallback={<ProofStripMarkup locale={locale} stars={null} />}>
            <ProofStrip locale={locale} />
          </Suspense>
        </div>
      </section>
      <section id="live-copilot" className="dk-width live-preview" aria-labelledby="live-title">
        <div>
          <p className="dk-tag">Live Copilot · {SITE.version}</p>
          <h2 id="live-title">{hero.liveTitle}</h2>
          <p>{hero.liveText}</p>
          <div className="dk-actions">
            <TourButton locale={locale} live />
            {locale === "en" && <Link className="dk-try" href="/live-copilot">How Live Copilot works →</Link>}
            <Link className="dk-try" href={sitePath(locale, "/pricing")}>{nav.pricing} →</Link>
          </div>
        </div>
        <a href="/live-copilot-preview.png" target="_blank" rel="noopener noreferrer">
          <Image src="/live-copilot-preview.png" width={2160} height={1440} sizes="(max-width: 850px) 92vw, 45vw"
            loading="lazy" fetchPriority="low" alt={hero.liveTitle + " · KALKI Live Copilot"} />
        </a>
      </section>
      <section className="harbour" id="features">
        <NearbyCrossing city/>
        <div className="dk-width px-lab">
        <div className="px-brief" data-reveal>
          <a className="dk-tag" href="#notch">{t.tryDemo} ↓</a>
          <h2>{hero.notch}</h2>
          <dl>
            <div><dt><Icon name="bolt"/>{hero.offline}</dt><dd>{hero.localExample}</dd></div>
            <div><dt><Icon name="chat"/>{hero.cloud}</dt><dd>{hero.cloudExample}</dd></div>
          </dl>
          <Link className="dk-try" href="/privacy">{CHROME_COPY[locale].footer.links["/privacy"] || "Privacy"} ↗</Link>
        </div>
        <NearbyDesktop t={t} scenes={featured}/>
        </div>
      </section>
      <section className="dk-rail px-use">
        <div className="dk-width">
          <div className="dk-row"><h2>{hero.daily}</h2>
            <Link className="dk-try" href={sitePath(locale,"/features")}>{nav.features} →</Link></div>
          <div className="play-deck">
            {features.map((f,i) => <Link prefetch={false} data-reveal key={f.icon} href={sitePath(locale,"/features") + "#" +
              (locale === "en" ? ["productivity","shield","pc","voice","sync","notch"][i] : f.icon === "bolt" ? "voice" : "daily")}>
              <NearbyRelic icon={f.icon}/><div><h3>{f.title}<span aria-hidden>↗</span></h3><p>{f.text}</p></div>
            </Link>)}
          </div>
        </div>
      </section>
      <section className="dk-width dk-gallery">
        <div className="arcade-head vista-frame">
          <PixelVista locale={locale} world="arcade" lazy/>
          <div className="dk-tag"><PixelSigil/>{nav.marketplace}</div>
          <h2>{t.personal}</h2><p>{t.marketIntro}</p>
        </div>
        <div className="dk-trio" data-reveal>
          {featured.slice(1).map(({id,name,live}) => <Link prefetch={false} href={market + "?item=" + id} key={id} className="kl-market-card">
            <NearbyScene spec={live} mini className="aspect-video w-full overflow-hidden rounded-2xl"/>
            <span>{name} <span>↗</span></span>
          </Link>)}
        </div>
        <div className="dk-actions">
          <Link className="dk-primary" href={market}>{t.choose} →</Link>
          <Link className="dk-try dk-gallery-link group" href={market + "?kind=pet"}>{t.pets}<Arrow /></Link>
          <Link className="dk-try dk-gallery-link group" href="/themes">{t.palette}<Arrow /></Link>
        </div>
      </section>
      <VoiceAndSystemBand locale={locale} />
      {locale === "en" && <BookSpotlight />}
      <ComparisonSection locale={locale} />
      <MakerStorySection locale={locale} />
      <TestimonialsSection locale={locale} />
      <section className="dk-rail" id="pricing">
        <div className="dk-width">
          <div className="dk-row"><h2>{nav.pricing}</h2><Link className="dk-try" href={sitePath(locale,"/pricing")}>{c?.pricingCardCopy.comparePlans || "Compare all plans"} →</Link></div>
          <Suspense fallback={<PlansPlaceholder />}>
            <GeoHomePricingGrid href={sitePath(locale,"/pricing")} freeHref={sitePath(locale,"/download")} copy={pricingCopy}/>
          </Suspense>
          <div className="dk-faq"><div><h2>{t.faq}</h2><Link className="dk-try" href={sitePath(locale,"/faq")}>{c?.faqLinkLabel || "All questions"} →</Link><NearbyCamp/></div><Faq items={faq.map(({q,a}) => ({q,a}))}/></div>
        </div>
      </section>
      <section className="px-end vista-frame">
        <PixelVista locale={locale} world="launch" lazy/>
        <div className="dk-width">
          <h2>{t.get}</h2>
          <p>{install[locale].trust}</p>
          <div className="dk-actions">
            <TrackedLink href={sitePath(locale,"/download")} className="dk-primary" event="download_click"><Icon name="download"/>{nav.download}</TrackedLink>
            <Link className="outline-link" href="/support">{nav.support} ↗</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
