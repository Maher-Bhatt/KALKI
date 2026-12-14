import Link from "next/link";
import { Suspense } from "react";
import { type ChromeLocale, type LocaleCode, LOCALIZED_PAGES, CHROME_COPY } from "@/lib/i18n-landing";
import { install } from "@/lib/i18n/install";
import { studio } from "@/lib/i18n/studio";
import { SITE } from "@/lib/site";
import { homePath, sitePath } from "@/lib/studioRoutes";
import { breadcrumbJsonLd, faqJsonLd, sectionAlternates } from "@/lib/seo";
import { Band, Faq, Hero, PrimaryLink, SecondaryLink } from "./SiteUI";
import { FunnelView } from "./FunnelBeacon";
import { PetImg, Icon } from "./SiteArt";
import { GeoHomePricingGrid, HomePricingGrid } from "./HomePricingCards";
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
  const {nav, footer} = CHROME_COPY[locale];
  return <main lang={locale} className="install">
    <Crumbs locale={locale} section="download"/>
    <Hero eyebrow={"Windows 10 + 11  /  x64"} title={copy.title} intro={copy.intro}
      aside={<div className="package">
        <PetImg id="bolt" size={192} priority className="w-32"/>
        <div><p>KALKI {SITE.version}</p><span>Windows 10 + 11 · 64-bit</span></div>
        <div className="package-links">
          <Link href="/changelog">{copy.release} ↗</Link>
          <Link href="/privacy">{footer.links["/privacy"] || "Privacy"} ↗</Link>
          <Link href="/support">{nav.support} ↗</Link>
        </div>
      </div>}>
      {SITE.storeUrl && <PrimaryLink href={SITE.storeUrl} track="store_click">Microsoft Store</PrimaryLink>}
      <SecondaryLink href={SITE.downloadUrl} track="download_click">{copy.alternate} ↗</SecondaryLink>
      <p className="install-caution">{copy.warning}</p>
    </Hero>
    <Band title={copy.setup}>
      <ol className="steps">{copy.steps.map((text, i) => <li key={text}><span>0{i+1}</span>{text}</li>)}</ol>
      <div className="dk-actions">
        <Link className="dk-try" href={sitePath(locale,"/faq")}>{studio[locale].faq} →</Link>
        <Link className="dk-try" href="/docs">{nav.docs} →</Link>
        <Link className="dk-try" href={sitePath(locale,"/marketplace")}>{nav.marketplace} →</Link>
      </div>
    </Band>
    {locale === "en" && <Band eyebrow="Before you install" title="What you’ll need">
      <div className="steps">
        <p>Allow about 1 GB of free space on a 64-bit Windows 10 or 11 PC. Voice commands need a microphone.</p>
        <p>Open apps and adjust the volume offline. Sign-in, marketplace purchases and cloud AI need an internet connection.</p>
        <p>The GitHub releases page lists the standalone installer and release notes. If Smart App Control blocks installation, use the Microsoft Store.</p>
      </div>
    </Band>}
  </main>;
}

export function InternationalPage({locale, section}: {locale: LocaleCode; section: Exclude<Section,"download">}) {
  const c = LOCALIZED_PAGES[locale];
  const t = studio[locale];
  const nav = CHROME_COPY[locale].nav;
  const copy = { ...c.pricingCardCopy, planLabels:c.planLabels,
    outsideIndia:(usd:string)=>usd + " " + c.pricingCardCopy.outsideIndiaLabel,
    inIndia:(inr:string)=>inr + " " + c.pricingCardCopy.inIndiaLabel };
  return <main lang={locale}>
    <Crumbs locale={locale} section={section}/>
    {section === "features" && <>
      <Hero eyebrow={nav.features} title={c.notchTitleStart + " " + c.notchTitleAccent + " " + c.notchTitleEnd}
        intro={c.notchIntro} aside={<DeskPreview t={t} scenes={featured}/>}>
        <PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink>
        <SecondaryLink href={sitePath(locale,"/marketplace")}>{nav.marketplace}</SecondaryLink>
      </Hero>
      <Band eyebrow={c.voiceEyebrow} title={c.voiceTitleStart + " " + c.voiceTitleAccent + " " + c.voiceTitleEnd} intro={c.voiceIntro}>
        <ul className="steps">{c.voiceBullets.map(item=><li key={item}>{item}</li>)}</ul>
      </Band>
      <Band title={c.everydayTitle}><div className="dk-tools">{c.everyday.map(f=><div key={f.icon}><Icon name={f.icon}/><div><h3>{f.title}</h3><p>{f.text}</p></div></div>)}</div></Band>
    </>}
    {section === "pricing" && <>
      <FunnelView event="pricing_view"/>
      <Hero eyebrow={nav.pricing} title={c.pricingTitleStart+" "+c.pricingTitleAccent+" "+c.pricingTitleEnd} intro={c.pricingIntro}/>
      <div className="dk-width pb-20">
        <Suspense fallback={<HomePricingGrid copy={copy} currency={locale==="hi"?"INR":"USD"}/>}>
          <GeoHomePricingGrid copy={copy}/>
        </Suspense>
        <div className="dk-actions"><PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink><SecondaryLink href="/pricing">{copy.comparePlans} (EN)</SecondaryLink></div>
      </div>
    </>}
    {section === "faq" && <>
      <JsonLd data={faqJsonLd(c.faqs)}/>
      <Hero eyebrow="KALKI" title={c.faqTitle}/>
      <div className="dk-width pb-20"><Faq items={c.faqs.map(({q,a})=>({q,a}))}/>
        <div className="dk-actions"><PrimaryLink href={sitePath(locale,"/download")}>{t.get}</PrimaryLink><SecondaryLink href="/support">{nav.support}</SecondaryLink></div>
      </div>
    </>}
  </main>;
}
