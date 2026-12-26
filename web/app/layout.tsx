import { WelcomeVisit } from "@/components/WelcomeVisit";
import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { PRICES } from "@/lib/billing/core";
import { LEGAL } from "@/lib/legal";
import { LANGUAGE_LINKS } from "@/lib/i18n-landing";
import { CORE_KEYWORDS } from "@/lib/seo";
import { FOOTER, NAV, SITE, SOCIAL_LINKS } from "@/lib/site";
import { JsonLd } from "./JsonLd";
import { LocalLink, LanguageLink } from "./LanguageSwitcher";
import { ChromeFooterColumn, ChromeFooterLink, ChromeFooterText, ChromeNavLabel } from "./LocalizedChrome";
import { Logo } from "./Logo";
import { MotionRoot } from "./MotionRoot";
import { SocialIcon } from "./SiteArt";
import "./globals.css";
import "./studio.css";
import "./edition.css";
import "./horizon.css";
import "./journey.css";
import "./crossing.css";
import { Crossing } from "./PixelJourney";
import { PixelType } from "./PixelType";
import { FooterGroup } from "./FooterGroup";
import { SiteHeader } from "./SiteHeader";


const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "KALKI: AI desktop assistant for Windows",
    template: "%s · KALKI for Windows",
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [...CORE_KEYWORDS],
  ...((googleVerification || bingVerification)
    ? {
        verification: {
          ...(googleVerification ? { google: googleVerification } : {}),
          ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
        },
      }
    : {}),
  openGraph: {
    type: "website",
    siteName: "KALKI",
    url: SITE.url,
    title: "KALKI: AI desktop assistant for Windows",
    description: SITE.description,
    locale: "en_US",

  },
  twitter: { card: "summary_large_image", title: "KALKI: AI desktop assistant for Windows", description: SITE.description },
  robots: { index: true, follow: true },
  icons: {
    icon: [
      { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48 256x256", type: "image/x-icon" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = { themeColor: "#101415", colorScheme: "dark" };

/** KALKI's look for Clerk's screens: warm charcoal with the golden-hour accent. */
const appearance = {
  variables: {
    colorPrimary: "#ffae7d",
    colorPrimaryForeground: "#1a0f04",
    colorBackground: "#13100e",
    colorForeground: "#f8efe2",
    colorMutedForeground: "#a39a8f",
    colorInput: "#101415",
    colorInputForeground: "#f8efe2",
    colorNeutral: "#f8efe2",
    colorBorder: "rgba(255,255,255,0.1)",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-geist-sans)",
  },
};

/** Organization + WebSite + SoftwareApplication so search engines clearly identify KALKI as Windows software. */
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE.url}/#org`,
      name: "KALKI",
      alternateName: ["GetKalki", "KALKI for Windows"],
      url: SITE.url,
      logo: `${SITE.url}/icon.png`,
      email: LEGAL.email,
      founder: { "@type": "Person", name: LEGAL.operator },
      description:
        "Independent Windows 10 and Windows 11 voice assistant, top-screen notch, and desktop companion software by Maher Hardik Bhatt at getkalki.xyz (not affiliated with any social network or film).",
      sameAs: [SITE.repoUrl, SITE.storeUrl].filter(Boolean),
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: LEGAL.email,
        url: `${SITE.url}/support`,
        availableLanguage: ["English", "Hindi", "Spanish", "French", "German", "Japanese", "Dutch"],
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      name: "KALKI",
      alternateName: ["GetKalki", "KALKI for Windows"],
      url: `${SITE.url}/`,
      inLanguage: ["en","hi","de","es","fr","nl","ja"],
      publisher: { "@id": `${SITE.url}/#org` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE.url}/#app`,
      name: "KALKI",
      alternateName: ["GetKalki", "KALKI desktop assistant"],
      applicationCategory: "ProductivityApplication",
      applicationSubCategory: "AI Desktop Assistant",
      operatingSystem: SITE.os,
      softwareRequirements: "Windows 10 or Windows 11 (64-bit)",
      softwareVersion: SITE.version,
      inLanguage: ["en-IN", "hi-IN", "hi-Latn", "es-ES", "fr-FR", "de-DE", "ja-JP", "nl-NL"],
      isAccessibleForFree: true,
      description: SITE.description,
      url: SITE.url,
      downloadUrl: `${SITE.url}${SITE.downloadUrl}`,
      softwareHelp: { "@type": "WebPage", url: `${SITE.url}/docs` },
      installUrl: SITE.storeUrl,
      releaseNotes: `${SITE.url}/changelog`,
      screenshot: `${SITE.url}/reel/kalki-reel-poster.jpg`,
      image: `${SITE.url}/opengraph-image`,
      sameAs: [SITE.repoUrl, SITE.storeUrl].filter(Boolean),
      featureList: [
        "Hold-to-talk AI voice assistant across English, Spanish, French, German, Japanese, Dutch, Hindi, and Hinglish",
        "Interactive desktop notch with music playback, synced lyrics, timers, clipboard history, file shelf, and quick toggles",
        "Animated desktop pets and 12 live atmospheric scenes",
        "Offline Windows voice control for volume, brightness, apps, focus mode, and power",
        "Daily planner, reminders, routines, and private on-device screen time",
        "Shield link safety checks, clipboard scam guard, and Windows Defender scans",
      ],
      author: { "@type": "Person", name: LEGAL.operator },
      publisher: { "@id": `${SITE.url}/#org` },
      offers: [
        { "@type": "Offer", name: "Free (Global USD)", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/download` },
        { "@type": "Offer", name: "Free (India INR)", price: "0", priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/download` },
        { "@type": "Offer", name: "Pro (monthly USD)", price: String(PRICES.USD.pro.monthly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Pro (yearly USD)", price: String(PRICES.USD.pro.yearly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Pro (monthly INR)", price: String(PRICES.INR.pro.monthly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Pro (yearly INR)", price: String(PRICES.INR.pro.yearly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Ultra (monthly USD)", price: String(PRICES.USD.ultra.monthly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Ultra (yearly USD)", price: String(PRICES.USD.ultra.yearly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Ultra (monthly INR)", price: String(PRICES.INR.ultra.monthly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
        { "@type": "Offer", name: "Ultra (yearly INR)", price: String(PRICES.INR.ultra.yearly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
      ],
    },
  ],
};

/** Non-JS / pre-stream static header fallback so crawlers and initial paint always have all nav links. */
function StaticHeaderFallback() {
  return (
    <header className="dk-header">
      <div className="dk-width">
        <Link href="/" className="dk-brand"><Logo className="size-8" /><PixelType text="KALKI" /></Link>
        <nav className="dk-wide" aria-label="KALKI">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href}>{item.label}</Link>
          ))}
        </nav>
        <div className="dk-user">
          <div className="account-slot"><span className="auth-placeholder" aria-busy="true" /></div>
          <Link className="dk-download" href="/download">Download ↓</Link>
        </div>
      </div>
    </header>
  );
}

/** Non-JS / pre-stream static language links so all 7 locale links exist in initial HTML. */
function FooterLanguagesFallback() {
  return (
    <nav aria-label="Languages" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {LANGUAGE_LINKS.map((l) => (
        <Link key={l.code} href={l.href} hrefLang={l.code} lang={l.code} className="transition-colors hover:text-sun-soft">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="kalki-bg flex min-h-full flex-col text-neutral-200">
        <div className="kl-progress-bar" aria-hidden="true" />
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden" aria-hidden="true">
          <div className="kl-cursor" />
        </div>
        <MotionRoot />
        <JsonLd data={structuredData} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-black">
          <Suspense fallback="Skip to content"><ChromeNavLabel k="skipToContent" fallback="Skip to content"/></Suspense>
        </a>
        <ClerkProvider appearance={appearance} signInFallbackRedirectUrl="/marketplace" signUpFallbackRedirectUrl="/marketplace">
          <WelcomeVisit />
          <Suspense fallback={<StaticHeaderFallback />}><SiteHeader /></Suspense>
          <div id="main" className="flex flex-1 flex-col">
            {children}
          </div>
          <Crossing/>
          <footer className="colophon">
            <div className="dk-width grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-[1.5fr_2fr_1fr_1fr_1.2fr]">
              <div className="col-span-full lg:col-span-1">
                <Link href="/" className="flex items-center gap-2.5"><Logo /><PixelType text="KALKI"/></Link>
                <p className="mt-3 max-w-xs leading-relaxed">
                  <Suspense fallback={`${SITE.tagline}. Made in India for Windows 10 and 11.`}>
                    <ChromeFooterText part="tagline" fallback={`${SITE.tagline}. Made in India for Windows 10 and 11.`} />
                  </Suspense>
                </p>
                <LocalLink href="/download" className="group mt-5 inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-[12.5px] text-neutral-200 transition-colors hover:border-white/30 hover:text-white">
                  <Suspense fallback={`Download KALKI ${SITE.version}`}>
                    <ChromeFooterText part="downloadVersion" fallback={`Download KALKI ${SITE.version}`} version={SITE.version} />
                  </Suspense>
                </LocalLink>
                {SOCIAL_LINKS.some((s) => Boolean(s.href)) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="KALKI">
                    <Link href="/contact" className="inline-flex min-h-10 items-center rounded-lg border border-white/15 px-3 text-sm">
                      <Suspense fallback="Contact"><ChromeFooterLink href="/contact" label="Contact" /></Suspense>
                    </Link>
                    {SOCIAL_LINKS.filter((s) => Boolean(s.href)).map((s) => (
                      <a
                        key={s.key}
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`KALKI on ${s.label}`}
                        title={s.label}
                        className="inline-flex min-h-10 gap-2 px-3 items-center justify-center rounded-lg border border-white/15 bg-white/[0.03] text-neutral-300 transition-colors hover:border-sun/45 hover:text-sun-soft"
                      >
                        <SocialIcon name={s.key} /> {s.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
              {FOOTER.map((col) => (
                <nav key={col.title} aria-label={col.title}>
                  <FooterGroup title={
                    <Suspense fallback={col.title}>
                      <ChromeFooterColumn title={col.title} />
                    </Suspense>
                  }>
                    <ul className={col.links.length > 8 ? "lg:columns-2" : undefined}>
                      {col.links.map((l) => (
                        <li key={l.href}>
                          {l.href.startsWith("http")
                            ? (
                              <a href={l.href} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-sun-soft">
                                <Suspense fallback={l.label}>
                                  <ChromeFooterLink href={l.href} label={l.label} />
                                </Suspense>
                              </a>
                            )
                            : (
                              <LocalLink href={l.href} className="transition-colors hover:text-sun-soft">
                                <Suspense fallback={l.label}>
                                  <ChromeFooterLink href={l.href} label={l.label} />
                                </Suspense>
                              </LocalLink>
                            )}
                        </li>
                      ))}
                    </ul>
                  </FooterGroup>
                </nav>
              ))}
            </div>
            <div className="dk-width mt-6 flex flex-col gap-4 border-t border-white/[0.05] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p>
                © 2026 {LEGAL.brand} · {LEGAL.operator}.{" "}
                <Suspense fallback="KALKI is an independent software product.">
                  <ChromeFooterText part="copyright" fallback="KALKI is an independent software product." />
                </Suspense>
              </p>
              <Suspense fallback={<FooterLanguagesFallback />}><nav aria-label="Languages" className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {LANGUAGE_LINKS.map((l) => (
                  <LanguageLink key={l.code} href={l.href} code={l.code} className="transition-colors hover:text-sun-soft">
                    {l.label}
                  </LanguageLink>
                ))}
              </nav></Suspense>
            </div>
          </footer>
        </ClerkProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
