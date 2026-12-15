import Link from "next/link";
import { Suspense } from "react";
import { CHROME_COPY, LOCALIZED_PAGES, type ChromeLocale } from "@/lib/i18n-landing";
import { studio } from "@/lib/i18n/studio";
import { marketPath } from "@/lib/studioRoutes";
import { featured } from "./FeaturedScenes";
import { install } from "@/lib/i18n/install";
import { sitePath } from "@/lib/studioRoutes";
import { faqJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { LiveShaderArt } from "@/components/marketplace/LiveShaderScenes";
import { FunnelView, TrackedLink } from "./FunnelBeacon";
import { GeoHomePricingGrid, HomePricingGrid, type HomePricingCopy } from "./HomePricingCards";
import { JsonLd } from "./JsonLd";
import { DeskPreview } from "./DeskPreview";
import { Icon } from "./SiteArt";
import { Faq } from "./SiteUI";
import { Reel } from "./fx/Reel";

const tasks = [
  { icon: "calendar", title: "Plan a session", text: "Write down one task, set a reminder and start a focus timer." },
  { icon: "shield", title: "Check a link", text: "Use Shield to inspect a suspicious link before opening it." },
  { icon: "clock", title: "Review screen time", text: "See which apps took up your afternoon, grouped by category." },
  { icon: "bolt", title: "Speak a command", text: "Say “open Calculator” or “turn the volume down”. Everyday PC commands work offline." },
  { icon: "music", title: "Keep listening", text: "Follow synced lyrics and control music without covering your work." },
] as const;

const FAQ = [
  { q: "What can I do for free?", a: "Use the notch, keep Bolt on your desktop, switch between all 15 palettes and run offline PC commands. Some marketplace packs cost extra." },
  { q: "Which computers can run KALKI?", a: "KALKI runs on 64-bit Windows 10 and Windows 11." },
  { q: "What works without internet?", a: "Open apps and change the volume offline. Account services, purchases and optional cloud AI need a connection." },
  { q: "Do I need an AI key?", a: "No. KALKI Cloud handles questions within your plan’s limits." },
];

export function LocalizedLanding({ locale }: { locale: ChromeLocale }) {
  const c = locale === "en" ? null : LOCALIZED_PAGES[locale];
  const t = studio[locale];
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
      <JsonLd data={faqJsonLd(faq)} />
      <section className="dk-hero dk-width">
        <div>
          <p className="dk-tag"><Icon name="windows"/> Windows 10 + 11 · x64</p>
          <h1>{t.title} <em>{t.accent}</em></h1>
          <p className="dk-intro">{t.intro}</p>
          <div className="dk-actions">
            <TrackedLink href={sitePath(locale,"/download")} event="download_click" className="dk-primary"><Icon name="download"/>{t.get}</TrackedLink>
            <a href="#notch" className="dk-try">{t.tryDemo} <span aria-hidden>↗</span></a>
          </div>
          <p className="dk-note">{install[locale].trust}</p>
        </div>
        <DeskPreview t={t} scenes={featured}/>
      </section>
      <nav className="proof dk-width" aria-label="KALKI">
        {SITE.storeUrl && <TrackedLink href={SITE.storeUrl} event="store_click" external><Icon name="windows"/>Microsoft Store ↗</TrackedLink>}
        <Link href="/changelog"><Icon name="clock"/>KALKI {SITE.version} · {install[locale].release}</Link>
        <Link href="/privacy"><Icon name="shield"/>{CHROME_COPY[locale].footer.links["/privacy"] || "Privacy"}</Link>
        <Link href="/support"><Icon name="user"/>{nav.support}</Link>
      </nav>
      <section className="dk-rail" id="features">
        <div className="dk-width dk-row"><span className="dk-tag">01 / {nav.features}</span><h2>{t.features}</h2></div>
        <div className="dk-features dk-width">
          <div><Reel copy={c?.reelCopy}/><p className="mt-3 text-sm text-neutral-400">{t.video} · Windows</p></div>
          <div className="dk-tools">
            {features.map(f => <div key={f.icon}><Icon name={f.icon} className="size-5"/><div><h3>{f.title}</h3><p>{f.text}</p></div></div>)}
            <Link className="dk-try" href={sitePath(locale,"/features")}>{nav.features} →</Link>
          </div>
        </div>
      </section>
      <section className="dk-width dk-gallery">
        <span className="dk-tag">02 / {nav.marketplace}</span>
        <div className="dk-row"><h2>{t.personal}</h2><p>{t.marketIntro}</p></div>
        <div className="dk-trio">
          {featured.slice(1).map(({id,name,live}) => <Link href={market + "?item=" + id} key={id} className="kl-market-card">
            <LiveShaderArt spec={live} mini className="aspect-video w-full overflow-hidden rounded-2xl"/>
            <span>{name} <span>↗</span></span>
          </Link>)}
        </div>
        <div className="dk-actions"><Link className="dk-primary" href={market}>{t.choose} →</Link>
          <Link className="dk-try" href={market + "?kind=pet"}>{t.pets}</Link>
          <Link className="dk-try" href="/themes">{t.palette}</Link>
        </div>
      </section>
      <section className="dk-rail" id="pricing">
        <div className="dk-width">
          <h2>{nav.pricing}</h2>
          <Suspense fallback={<HomePricingGrid href={sitePath(locale,"/pricing")} copy={pricingCopy} currency={locale === "hi" ? "INR" : "USD"}/>}>
            <GeoHomePricingGrid href={sitePath(locale,"/pricing")} copy={pricingCopy}/>
          </Suspense>
          <div className="dk-faq"><div><h2>{t.faq}</h2><Link className="dk-try" href={sitePath(locale,"/faq")}>{c?.faqLinkLabel || "All questions"} →</Link></div><Faq items={faq.map(({q,a}) => ({q,a}))}/></div>
        </div>
      </section>
    </main>
  );
}
