import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Anton, Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import Script from "next/script";
import { Suspense } from "react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { PRICES } from "@/lib/billing/core";
import { LEGAL } from "@/lib/legal";
import { LANGUAGE_LINKS } from "@/lib/i18n-landing";
import { CORE_KEYWORDS } from "@/lib/seo";
import { FOOTER, NAV, SITE, SOCIAL_LINKS } from "@/lib/site";
import { Intro, INTRO_SCRIPT } from "./fx/Intro";
import { JsonLd } from "./JsonLd";
import { LanguageLink, LanguageSwitcher } from "./LanguageSwitcher";
import { ChromeFooterColumn, ChromeFooterLink, ChromeFooterText, ChromeNavLabel } from "./LocalizedChrome";
import { Logo } from "./Logo";
import { MotionRoot } from "./MotionRoot";
import { PageTransition } from "./PageTransition";
import { SocialIcon } from "./SiteArt";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const anton = Anton({ variable: "--font-anton", subsets: ["latin"], weight: "400" });

const NAV_KEYS = {
  "/features": "features",
  "/marketplace": "marketplace",
  "/pricing": "pricing",
  "/docs": "docs",
  "/support": "support",
  "/download": "download",
} as const;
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
    alternateLocale: ["en_GB", "en_IN"],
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

export const viewport: Viewport = { themeColor: "#0b0908", colorScheme: "dark" };

/** KALKI's look for Clerk's screens: warm charcoal with the golden-hour accent. */
const appearance = {
  variables: {
    colorPrimary: "#f0a24f",
    colorPrimaryForeground: "#1a0f04",
    colorBackground: "#13100e",
    colorForeground: "#f8efe2",
    colorMutedForeground: "#a39a8f",
    colorInput: "#0b0908",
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
      alternateName: "GetKalki",
      url: SITE.url,
      logo: `${SITE.url}/icon.png`,
      email: LEGAL.email,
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
      inLanguage: "en",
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
      inLanguage: ["en", "en-US", "en-GB", "es", "fr", "de", "ja", "nl", "hi"],
      isAccessibleForFree: true,
      description: SITE.description,
      url: SITE.url,
      downloadUrl: `${SITE.url}/download`,
      installUrl: SITE.storeUrl,
      releaseNotes: `${SITE.url}/changelog`,
      screenshot: `${SITE.url}/reel/kalki-reel-poster.jpg`,
      image: `${SITE.url}/opengraph-image`,
      featureList: [
        "Hold-to-talk AI voice assistant across English, Spanish, French, German, Japanese, Dutch, Hindi, and Hinglish",
        "Interactive desktop notch with music playback, synced lyrics, timers, and quick toggles",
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${anton.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="kalki-bg flex min-h-full flex-col text-neutral-200">
        <Script id="kl-intro" strategy="beforeInteractive">{INTRO_SCRIPT}</Script>
        <Intro />
        <div className="kl-progress-bar" aria-hidden="true" />
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden" aria-hidden="true">
          <div className="kl-cursor" />
        </div>
        <MotionRoot />
        <JsonLd data={structuredData} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-black">
          Skip to content
        </a>
        <ClerkProvider appearance={appearance}>
          <header className="kl-header sticky top-0 z-40">
            <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
              <Link href="/" className="group flex items-center gap-2.5" aria-label="KALKI home">
                <Logo className="size-6 transition-transform duration-300 group-hover:rotate-[-6deg]" />
                <span className="font-mono text-xs font-bold tracking-[0.26em] text-neutral-100">KALKI</span>
              </Link>
              <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
                {NAV.map((n) => (
                  <Link key={n.href} href={n.href} className="kl-navlink rounded-lg px-3 py-1.5 text-sm text-neutral-400 transition-colors hover:text-white">
                    <Suspense fallback={n.label}>
                      <ChromeNavLabel k={NAV_KEYS[n.href]} fallback={n.label} />
                    </Suspense>
                  </Link>
                ))}
              </nav>
              <div className="ml-auto flex items-center gap-2 text-sm">
                <Suspense fallback={<span className="inline-flex h-7 w-12 rounded-lg border border-white/[0.08] bg-white/[0.02]" aria-hidden="true" />}>
                  <LanguageSwitcher />
                </Suspense>
                <Suspense>
                  <Show when="signed-out">
                    <SignInButton>
                      <button type="button" className="rounded-lg px-3 py-1.5 text-neutral-300 transition-colors hover:text-white">
                        <ChromeNavLabel k="signIn" fallback="Sign in" />
                      </button>
                    </SignInButton>
                  </Show>
                  <Show when="signed-in">
                    <Link href="/account" className="rounded-lg px-3 py-1.5 text-neutral-300 transition-colors hover:text-white">
                      <ChromeNavLabel k="account" fallback="Account" />
                    </Link>
                    <UserButton />
                  </Show>
                </Suspense>
                <Link href="/download" className="kl-press hidden rounded-lg bg-sun px-3.5 py-1.5 font-semibold text-[#1a0f04] shadow-[0_6px_20px_-8px_rgba(240,162,79,0.6)] hover:bg-sun-soft sm:inline-block">
                  <Suspense fallback="Download">
                    <ChromeNavLabel k="download" fallback="Download" />
                  </Suspense>
                </Link>
                <details className="group relative md:hidden">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-neutral-300 hover:text-white [&::-webkit-details-marker]:hidden" aria-label="Menu">
                    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="M2.5 5h11M2.5 11h11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="origin-center transition-transform duration-200" /></svg>
                    <Suspense fallback="Menu">
                      <ChromeNavLabel k="menu" fallback="Menu" />
                    </Suspense>
                  </summary>
                  <nav aria-label="Main (mobile)" className="absolute right-0 mt-2 flex w-56 origin-top-right flex-col rounded-2xl border border-white/[0.08] bg-[#13100e] p-2 shadow-2xl">
                    {([...NAV, { href: "/download", label: "Download" }] as const).map((n) => (
                      <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2.5 text-neutral-300 transition-colors hover:bg-white/[0.05] hover:text-white">
                        <Suspense fallback={n.label}>
                          <ChromeNavLabel k={NAV_KEYS[n.href]} fallback={n.label} />
                        </Suspense>
                      </Link>
                    ))}
                  </nav>
                </details>
              </div>
            </div>
          </header>
          <div id="main" className="flex flex-1 flex-col">
            <Suspense fallback={<div className="flex flex-1 flex-col">{children}</div>}>
              <PageTransition>{children}</PageTransition>
            </Suspense>
          </div>
          <footer className="border-t border-[var(--hairline)] bg-[#0a0807] px-6 pb-10 pt-16 text-[13px] text-neutral-400">
            <div className="mx-auto grid max-w-6xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
              <div>
                <Link href="/" className="flex items-center gap-2.5"><Logo /><span className="font-mono text-xs font-bold tracking-[0.26em] text-neutral-200">KALKI</span></Link>
                <p className="mt-3 max-w-xs leading-relaxed">
                  <Suspense fallback={`${SITE.tagline}. Made in India for Windows 10 and 11.`}>
                    <ChromeFooterText part="tagline" fallback={`${SITE.tagline}. Made in India for Windows 10 and 11.`} />
                  </Suspense>
                </p>
                <Link href="/download" className="group mt-5 inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-[12.5px] text-neutral-200 transition-colors hover:border-white/30 hover:text-white">
                  <Suspense fallback={`Download KALKI ${SITE.version}`}>
                    <ChromeFooterText part="downloadVersion" fallback={`Download KALKI ${SITE.version}`} version={SITE.version} />
                  </Suspense>
                </Link>
                {SOCIAL_LINKS.some((s) => Boolean(s.href)) && (
                  <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Social links">
                    {SOCIAL_LINKS.filter((s) => Boolean(s.href)).map((s) => (
                      <a
                        key={s.key}
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`KALKI on ${s.label}`}
                        title={s.label}
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.03] text-neutral-300 transition-colors hover:border-sun/45 hover:text-sun-soft"
                      >
                        <SocialIcon name={s.key} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
              {FOOTER.map((col) => (
                <nav key={col.title} aria-label={col.title}>
                  <p className="mb-3 font-medium text-neutral-200">
                    <Suspense fallback={col.title}>
                      <ChromeFooterColumn title={col.title} />
                    </Suspense>
                  </p>
                  <ul className="space-y-2">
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
                            <Link href={l.href} className="transition-colors hover:text-sun-soft">
                              <Suspense fallback={l.label}>
                                <ChromeFooterLink href={l.href} label={l.label} />
                              </Suspense>
                            </Link>
                          )}
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
            <div className="mx-auto mt-12 flex max-w-6xl flex-col gap-4 border-t border-white/[0.05] pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p>
                © 2026 {LEGAL.brand} · {LEGAL.operator}.{" "}
                <Suspense fallback="KALKI is an independent software product.">
                  <ChromeFooterText part="copyright" fallback="KALKI is an independent software product." />
                </Suspense>
              </p>
              <nav aria-label="Languages" className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {LANGUAGE_LINKS.map((l) => (
                  <LanguageLink key={l.code} href={l.href} code={l.code} className="transition-colors hover:text-sun-soft">
                    {l.label}
                  </LanguageLink>
                ))}
              </nav>
            </div>
          </footer>
        </ClerkProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
