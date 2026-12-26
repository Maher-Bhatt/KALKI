import Link from "next/link";
import { Suspense } from "react";
import { DEFAULT_LIMITS, PRICES } from "@/lib/billing/core";
import { type ChromeLocale, type LocaleCode, LOCALIZED_PAGES, CHROME_COPY } from "@/lib/i18n-landing";
import { install } from "@/lib/i18n/install";
import { studio } from "@/lib/i18n/studio";
import { PETS, PLAN_LOOKS, SCENES, SITE } from "@/lib/site";
import { homePath, sitePath } from "@/lib/studioRoutes";
import { breadcrumbJsonLd, faqJsonLd, productPageJsonLd, sectionAlternates } from "@/lib/seo";
import { Band, Faq, Hero, PrimaryLink, SecondaryLink } from "./SiteUI";
import { FunnelView } from "./FunnelBeacon";
import { RelicArt } from "./PixelJourney";
import { PetImg, VoiceDemo, SceneImg } from "./SiteArt";
import { ComparisonSection, PricingPerksStrip } from "./TrustSections";
import { UpgradeClient } from "./upgrade/UpgradeClient";
import { sections } from "@/lib/i18n/sections";
import { PixelType } from "./PixelType";
import { Reel } from "./fx/Reel";
import { JsonLd } from "./JsonLd";
import { DeskPreview } from "./DeskPreview";
import { featured } from "./FeaturedScenes";

type Section = "download" | "pricing" | "faq" | "features";
const searchCopy = {
  de: {
    features: "Steuere Musik, Lautstärke und Fokuszeiten über die Windows-Notch. Probiere Sprachbefehle aus und entdecke Live-Themes für deinen PC.",
    pricing: "Vergleiche KALKI Free, Pro und Ultra für Windows. Sieh dir Preise, tägliche KI- und Sprachlimits sowie die enthaltenen Begleiter an.",
    faq: "Antworten zu KALKI für Windows, Sprachbefehlen, Datenschutz, Installation und Abonnements. So erreichst du den Support.",
  },
  es: {
    features: "Controla música, volumen y temporizadores desde la muesca de Windows. Prueba los comandos de voz y descubre los temas animados de KALKI.",
    pricing: "Compara los precios de KALKI Free, Pro y Ultra, los límites diarios de voz e IA y los compañeros que incluye cada plan para Windows.",
    faq: "Resuelve dudas sobre la instalación de KALKI en Windows, los comandos de voz, la privacidad y los planes. Encuentra ayuda del equipo.",
  },
  fr: {
    features: "Contrôlez la musique, le volume et le minuteur depuis l’encoche Windows. Essayez les commandes vocales et explorez les thèmes animés.",
    pricing: "Comparez les tarifs de KALKI Free, Pro et Ultra pour Windows, les quotas quotidiens de voix et d’IA et les compagnons inclus.",
    faq: "Consultez les réponses aux questions sur KALKI pour Windows, les commandes vocales, la confidentialité et les abonnements.",
  },
  hi: {
    features: "Windows में KALKI नॉच से संगीत, आवाज़ और फ़ोकस टाइमर नियंत्रित करें। हिंदी वॉइस कमांड और लाइव थीम आज़माएँ।",
    pricing: "KALKI Free, Pro और Ultra की कीमतें, रोज़ की AI और वॉइस सीमाएँ और हर प्लान में मिलने वाले साथी देखें।",
    faq: "Windows पर KALKI इंस्टॉल करने, वॉइस कमांड, गोपनीयता और प्लान से जुड़े सामान्य सवालों के जवाब और सहायता पाएँ।",
  },
  ja: {
    features: "Windows のノッチで音楽、音量、集中タイマーを操作。KALKI の音声コマンドやライブテーマも試せます。",
    pricing: "Windows 版 KALKI の Free、Pro、Ultra の料金、音声と AI の利用上限、各プランのコンパニオンを比較できます。",
    faq: "Windows 版 KALKI のインストール、音声操作、プライバシー、プランに関するよくある質問とサポート情報です。",
  },
  nl: {
    features: "Bedien muziek, volume en je focustimer vanuit de Windows-notch. Probeer spraakopdrachten en ontdek de bewegende thema’s van KALKI.",
    pricing: "Vergelijk KALKI Free, Pro en Ultra voor Windows. Bekijk de prijzen, dagelijkse limieten voor AI en spraak en de inbegrepen metgezellen.",
    faq: "Vind antwoorden op vragen over KALKI voor Windows, de installatie, spraakopdrachten, privacy en abonnementen. Neem contact op met support.",
  },
} as const;

function details(locale: ChromeLocale, section: Section) {
  const t = studio[locale];
  const c = locale === "en" ? null : searchCopy[locale];
  const nav = CHROME_COPY[locale].nav;
  return {
    download: [install[locale].title, install[locale].intro],
    features: [nav.features + " · KALKI", c?.features || t.intro],
    pricing: [nav.pricing + " · KALKI", c?.pricing || t.marketIntro],
    faq: [t.faq + " · KALKI", c?.faq || t.intro],
  }[section];
}
export function internationalDetails(locale: ChromeLocale, section: Section) {
  const [title, description] = details(locale, section);
  return { title, description,
    locale: locale === "en" ? "en_US" : LOCALIZED_PAGES[locale].ogLocale,
    languages: sectionAlternates(section) };
}
function Crumbs({locale, section}: { locale: ChromeLocale; section: Section }) {
  return <JsonLd data={breadcrumbJsonLd([{name:"KALKI", path:homePath(locale)},
    {name:details(locale,section)[0], path:sitePath(locale, "/" + section)}])}/>;
}

export function Download({ locale }: { locale: ChromeLocale }) {
  const copy = install[locale];
  const info = locale === "en" ? null : sections[locale];
  const {nav, footer} = CHROME_COPY[locale];
  return <main lang={locale} className="install">
    <JsonLd data={productPageJsonLd(sitePath(locale, "/download"), locale, copy.title)} />
    <Crumbs locale={locale} section="download"/>
    <Hero world="launch" locale={locale} eyebrow={"Windows 10 + 11  /  x64"} title={copy.title} intro={copy.intro}>
      {SITE.storeUrl && <PrimaryLink href={SITE.storeUrl} track="store_click">Microsoft Store</PrimaryLink>}
      <SecondaryLink href={SITE.downloadUrl} track="download_click">{copy.alternate} ↓</SecondaryLink>
      <p className="install-caution">{copy.warning}</p>
    </Hero>
    <div className="package dk-width">
        <PetImg id="bolt" size={104} className="w-20"/>
        <div><p>KALKI {SITE.version}</p><span>Windows 10 + 11 · 64-bit</span></div>
        <div className="package-links">
          <a href="/download/windows?format=msi">MSI ↗</a>
          <a href="/download/windows?file=checksums">SHA-256 ↗</a>
          <Link href="/changelog">{copy.release} ↗</Link>
          <Link href="/privacy">{footer.links["/privacy"] || "Privacy"} ↗</Link>
          <Link href="/support">{nav.support} ↗</Link>
        </div>
    </div>
    <Band title={copy.setup}>
      <ol className="steps">{copy.steps.map((text, i) => <li key={text}><span><PixelType text={String(i+1).padStart(2,"0")}/></span>{text}</li>)}</ol>
      <div className="dk-actions">
        <Link className="dk-try" href={sitePath(locale,"/faq")}>{studio[locale].faq} →</Link>
        <Link className="dk-try" href={sitePath(locale,"/pricing")}>{nav.pricing} →</Link>
        <Link className="dk-try" href={sitePath(locale,"/features")}>{nav.features} →</Link>
        <Link className="dk-try" href="/docs">{nav.docs} →</Link>
        <Link className="dk-try" href={sitePath(locale,"/marketplace")}>{nav.marketplace} →</Link>
      </div>
    </Band>
    {info ? <Band title={info.requirements}>
      <div className="steps"><p>{info.disk}</p><p>{info.network}</p><p>{info.updates}</p></div>
      <div className="dk-width mt-8"><PricingPerksStrip locale={locale} /></div>
    </Band> : <Band eyebrow="Before you install" title="What you’ll need">
      <div className="steps">
        <p>Allow about 1 GB of free space on a 64-bit Windows 10 (22H2+) or Windows 11 PC. Voice commands use any microphone.</p>
        <p>Open apps, control music, and adjust volume or brightness offline. Sign-in, online voices, purchases and cloud AI need internet. Choose English, Hindi, Spanish, French, German, Japanese, Dutch or Hinglish in Settings.</p>
        <p>Recommended: install from Microsoft Store (listing live; 2.5.0.0 MSIX submitted with Store auto-updates). Direct v2.5.0 Windows installers (.exe / .msi) and SHA256SUMS.txt are served via getkalki.xyz and kalki-releases with built-in app auto-updates (currently unsigned).</p>
      </div>
      <div className="mt-8"><PricingPerksStrip locale="en" /></div>
    </Band>}
  </main>;
}

function LocalizedPricingFallback({ locale }: { locale: LocaleCode }) {
  const c = LOCALIZED_PAGES[locale];
  const t = studio[locale];
  const info = sections[locale];
  const currency = locale === "hi" ? "INR" : "USD";
  const format = (amount: number) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
  const names = { free: "Free", pro: "Pro", ultra: "Ultra" } as const;
  return (
    <section className="local-plans">
      <div className="plan-notes"><p>{info.trial}</p><p>{info.founder}</p></div>
      <div className="plan-grid">
        {(["free", "pro", "ultra"] as const).map((plan) => {
          const price = plan === "free" ? 0 : PRICES[currency][plan].monthly;
          return (
            <section className="kl-card" key={plan}>
              <h2>{names[plan]}</h2>
              <strong>{format(price)}</strong>
              <p>{plan === "free" ? c.pricingCardCopy.forever : info.monthly}</p>
              <ul>{c.pricingCardCopy.planLines[plan].map((line) => <li key={line}>{line}</li>)}</ul>
              {plan === "free"
                ? <Link href={sitePath(locale, "/download")} className="outline-link">{t.get}</Link>
                : <Link href="/account/billing" className="outline-link">{t.billing} →</Link>}
            </section>
          );
        })}
      </div>
      <p className="plan-terms">{info.terms}</p>
      <div className="limit-scroll">
        <table>
          <caption>{info.daily}</caption>
          <thead><tr><th scope="col">{info.daily}</th>{(["free", "pro", "ultra"] as const).map((p) => <th key={p} scope="col">{names[p]}</th>)}</tr></thead>
          <tbody>
            {(["messages", "voice", "tokens"] as const).map((k) => (
              <tr key={k}>
                <th scope="row">{info[k]}</th>
                {(["free", "pro", "ultra"] as const).map((p) => <td key={p}>{DEFAULT_LIMITS[p][k].toLocaleString(locale)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function InternationalPage({locale, section}: {locale: LocaleCode; section: Exclude<Section,"download">}) {
  const c = LOCALIZED_PAGES[locale];
  const t = studio[locale];
  const nav = CHROME_COPY[locale].nav;
  const info = sections[locale];
  const help = info.help.map(([q,a])=>({q,a}));
  const faq = [...c.faqs, ...help];
  const market = sitePath(locale, "/marketplace");
  return <main lang={locale}>
    <Crumbs locale={locale} section={section}/>
    {section === "features" && <>
      <Hero world="arcade" locale={locale} eyebrow={nav.features} title={c.notchTitleStart + " " + c.notchTitleAccent + " " + c.notchTitleEnd}
        intro={c.notchIntro} aside={<DeskPreview t={t} scenes={featured}/>}>
        <PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink>
        <SecondaryLink href={sitePath(locale,"/marketplace")}>{nav.marketplace}</SecondaryLink>
      </Hero>
      <nav className="dk-width question-links" aria-label={nav.features}>
        <a href="#voice">{c.voiceEyebrow}</a><a href="#themes">{t.themes}</a>
        <a href="#pets">{t.pets}</a><a href="#daily">{t.features}</a>
      </nav>
      <Band id="voice" eyebrow={c.voiceEyebrow} title={c.voiceTitleStart+c.voiceTitleAccent+c.voiceTitleEnd} intro={c.voiceIntro}>
        <div className="demo-pair">
          <VoiceDemo holdToTalkLabel={c.voiceHoldToTalk} lines={c.voiceDemoLines}/>
          <Reel copy={c.reelCopy}/>
        </div>
        <ul className="steps">{c.voiceBullets.map(item=><li key={item}>{item}</li>)}</ul>
      </Band>
      <Band id="themes" eyebrow={t.themes} title={c.scenesTitleStart+c.scenesTitleAccent} intro={c.scenesIntro}>
        <div className="scene-strip">
          {SCENES.map(scene=><figure key={scene.id}>
            <SceneImg id={scene.id}/>
            <figcaption><strong>{c.sceneCards[scene.id]?.name ?? scene.name}</strong>
            <span>{c.planLabels[scene.plan]}</span></figcaption>
            {c.sceneCards[scene.id]?.blurb && <p>{c.sceneCards[scene.id].blurb}</p>}
          </figure>)}
        </div>
        <div className="dk-actions"><PrimaryLink href={market+"?kind=theme"}>{t.themes}</PrimaryLink>
          <SecondaryLink href="/themes">{t.palette}</SecondaryLink></div>
      </Band>
      <Band id="pets" eyebrow={t.pets} title={c.petsTitleStart+c.petsTitleAccent} intro={c.petsIntro}>
        <div className="pet-strip">{PETS.map(pet=><figure key={pet.id}>
          <PetImg id={pet.id} size={156}/><figcaption>{c.petNames[pet.id] || pet.name}<small>{c.planLabels[pet.plan]}</small></figcaption>
        </figure>)}</div>
        <div className="dk-actions"><PrimaryLink href={market+"?kind=pet"}>{t.choose}</PrimaryLink></div>
      </Band>
      <Band id="daily" title={c.everydayTitle}><div className="play-deck">{c.everyday.map(f=><div key={f.icon}><RelicArt icon={f.icon}/><div>
        <h3>{f.icon==="lock" ? install[locale].trust : f.title}</h3><p>{f.text}</p>
      </div></div>)}</div>
        <div className="dk-actions"><PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink>
        <SecondaryLink href={sitePath(locale,"/pricing")}>{nav.pricing}</SecondaryLink></div>
      </Band>
    </>}
    {section === "pricing" && <>
      <FunnelView event="pricing_view"/>
      <Hero world="summit" center locale={locale} eyebrow={nav.pricing} title={c.pricingTitleStart+" "+c.pricingTitleAccent+" "+c.pricingTitleEnd} intro={c.pricingIntro}/>
      <div className="dk-width pb-12">
        <Suspense fallback={<LocalizedPricingFallback locale={locale} />}>
          <UpgradeClient extras={false} defaultPeriod="monthly" translated={{
            locale, words:info, studio:t, prices:c.pricingCardCopy, signIn:nav.signIn
          }}/>
        </Suspense>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {(["free", "pro", "ultra"] as const).map((p) => (
            <div key={p} className="kl-card rounded-2xl p-5 text-sm">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sun-soft">{c.planLabels[p]}</p>
              <p className="mt-2 font-medium text-white">{DEFAULT_LIMITS[p].messages} {info.messages} · {DEFAULT_LIMITS[p].voice} {info.voice}</p>
              <p className="mt-1 text-neutral-300">{PLAN_LOOKS[p].pets} {t.pets} · {PLAN_LOOKS[p].scenes} {t.themes} · {PLAN_LOOKS[p].palettes} {t.palette}</p>
            </div>
          ))}
        </div>
        <div className="dk-actions"><PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink>
          <SecondaryLink href={sitePath(locale,"/faq")}>{t.faq}</SecondaryLink></div>
      </div>
      <ComparisonSection locale={locale} />
      <Band title={t.faq}><Faq items={help} /></Band>
    </>}
    {section === "faq" && <>
      <JsonLd data={faqJsonLd(faq)}/>
      <Hero locale={locale} eyebrow="KALKI" title={c.faqTitle}/>
      <nav className="dk-width question-links" aria-label={t.faq}>
        <a href="#kalki">KALKI</a><a href="#help">{nav.support}</a>
      </nav>
      <Band id="kalki" title="KALKI"><Faq items={c.faqs.map(({q,a})=>({q,a}))}/></Band>
      <Band id="help" title={nav.support}><Faq items={help}/>
        <div className="dk-actions"><SecondaryLink href={market}>{nav.marketplace}</SecondaryLink><SecondaryLink href="/account/billing">{t.billing}</SecondaryLink></div>
        <div className="dk-actions"><PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink><SecondaryLink href="/support">{nav.support}</SecondaryLink></div>
      </Band>
    </>}
  </main>;
}
