import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { LEGAL } from "@/lib/legal";
import { FOOTER, NAV, SITE } from "@/lib/site";
import { Logo } from "./Logo";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "KALKI: AI desktop assistant for Windows",
    template: "%s · KALKI for Windows",
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: ["KALKI app", "GetKalki", "KALKI desktop assistant", "Windows AI assistant", "voice assistant for Windows", "desktop pet", "productivity app"],
  openGraph: {
    type: "website",
    siteName: "KALKI",
    url: SITE.url,
    title: "KALKI: AI desktop assistant for Windows",
    description: SITE.description,
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: "KALKI: AI desktop assistant for Windows", description: SITE.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#09090b", colorScheme: "dark" };

/** KALKI's look for Clerk's screens: near-black glass with the warm filament accent. */
const appearance = {
  variables: {
    colorPrimary: "#f97316",
    colorPrimaryForeground: "#090a0d",
    colorBackground: "#111318",
    colorForeground: "#f4f5f7",
    colorMutedForeground: "#8b919f",
    colorInput: "#090a0d",
    colorInputForeground: "#f4f5f7",
    colorNeutral: "#f4f5f7",
    colorBorder: "rgba(255,255,255,0.1)",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-geist-sans)",
  },
};

/** Organization + SoftwareApplication, so search engines know KALKI is software (not the film). */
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
      sameAs: [SITE.repoUrl],
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE.url}/#app`,
      name: "KALKI",
      alternateName: "KALKI desktop assistant",
      applicationCategory: "ProductivityApplication",
      operatingSystem: SITE.os,
      softwareVersion: SITE.version,
      description: SITE.description,
      url: SITE.url,
      downloadUrl: SITE.downloadUrl,
      publisher: { "@id": `${SITE.url}/#org` },
      offers: [
        { "@type": "Offer", name: "Free", price: "0", priceCurrency: "INR" },
        { "@type": "Offer", name: "Pro (monthly)", price: "299", priceCurrency: "INR" },
        { "@type": "Offer", name: "Ultra (monthly)", price: "799", priceCurrency: "INR" },
      ],
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="kalki-bg flex min-h-full flex-col text-neutral-200">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-black">
          Skip to content
        </a>
        <ClerkProvider appearance={appearance}>
          <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#09090b]/80 backdrop-blur-md">
            <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
              <Link href="/" className="flex items-center gap-2.5" aria-label="KALKI home">
                <Logo />
                <span className="font-mono text-xs font-bold tracking-[0.26em] text-neutral-100">KALKI</span>
              </Link>
              <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
                {NAV.map((n) => (
                  <Link key={n.href} href={n.href} className="rounded-lg px-3 py-1.5 text-sm text-neutral-400 transition hover:text-white">{n.label}</Link>
                ))}
              </nav>
              <div className="ml-auto flex items-center gap-2 text-sm">
                <Link href="/download" className="hidden rounded-lg bg-white/[0.06] px-3.5 py-1.5 font-medium text-neutral-100 transition hover:bg-white/[0.12] sm:inline-block">
                  Download
                </Link>
                <Suspense>
                  <Show when="signed-out">
                    <SignInButton>
                      <button type="button" className="rounded-lg px-3 py-1.5 text-neutral-300 transition hover:text-white">Sign in</button>
                    </SignInButton>
                  </Show>
                  <Show when="signed-in">
                    <Link href="/account" className="rounded-lg px-3 py-1.5 text-neutral-300 transition hover:text-white">Account</Link>
                    <UserButton />
                  </Show>
                </Suspense>
                <details className="relative md:hidden">
                  <summary className="cursor-pointer list-none rounded-lg px-2.5 py-1.5 text-neutral-300 hover:text-white" aria-label="Menu">Menu</summary>
                  <nav aria-label="Main (mobile)" className="absolute right-0 mt-2 flex w-48 flex-col rounded-xl border border-white/[0.08] bg-[#111318] p-2 shadow-xl">
                    {[...NAV, { href: "/download", label: "Download" }].map((n) => (
                      <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-neutral-300 hover:bg-white/[0.05] hover:text-white">{n.label}</Link>
                    ))}
                  </nav>
                </details>
              </div>
            </div>
          </header>
          <div id="main" className="flex flex-1 flex-col">{children}</div>
          <footer className="border-t border-white/[0.06] px-6 pb-10 pt-14 text-[13px] text-neutral-500">
            <div className="mx-auto grid max-w-6xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
              <div>
                <Link href="/" className="flex items-center gap-2.5"><Logo /><span className="font-mono text-xs font-bold tracking-[0.26em] text-neutral-200">KALKI</span></Link>
                <p className="mt-3 max-w-xs leading-relaxed">{SITE.tagline}. Made in India for Windows 10 and 11.</p>
              </div>
              {FOOTER.map((col) => (
                <nav key={col.title} aria-label={col.title}>
                  <p className="mb-3 font-medium text-neutral-300">{col.title}</p>
                  <ul className="space-y-2">
                    {col.links.map((l) => (
                      <li key={l.href}>
                        {l.href.startsWith("http")
                          ? <a href={l.href} target="_blank" rel="noopener noreferrer" className="transition hover:text-neutral-200">{l.label}</a>
                          : <Link href={l.href} className="transition hover:text-neutral-200">{l.label}</Link>}
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
            <p className="mx-auto mt-12 max-w-6xl border-t border-white/[0.05] pt-6">© 2026 {LEGAL.brand} · {LEGAL.operator}. KALKI is an independent software product.</p>
          </footer>
        </ClerkProvider>
      </body>
    </html>
  );
}
