import type { Metadata } from "next";
import { SITE } from "./site.ts";

/**
 * Shared SEO metadata and Schema.org builders so every public page gets distinct OpenGraph,
 * Twitter, canonical URL, keyword coverage, BreadcrumbList, and FAQPage structured data.
 */
export const CORE_KEYWORDS: readonly string[] = [
  "KALKI app",
  "GetKalki",
  "KALKI desktop assistant",
  "AI assistant for Windows",
  "AI voice assistant for Windows 11",
  "Windows 11 AI assistant",
  "Windows 10 AI assistant",
  "Jarvis alternative for Windows",
  "voice assistant for Windows",
  "hold to talk AI assistant",
  "Windows desktop notch",
  "Dynamic Island for Windows 11",
  "desktop pet for Windows",
  "multilingual AI assistant Windows",
  "Hindi voice assistant Windows",
  "offline Windows voice commands",
  "productivity app Windows",
  "Microsoft Store AI assistant",
];

const OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "KALKI — AI desktop assistant for Windows with macOS and Linux betas",
} as const;

/** Bidirectional hreflang alternates across English and the 6 native-language landing pages. */
export const LANGUAGE_ALTERNATES: Record<string, string> = {
  en: "/",
  hi: "/hi",
  es: "/es",
  de: "/de",
  fr: "/fr",
  ja: "/ja",
  nl: "/nl",
  "x-default": "/",
};

// Use a language code once per translation, with English as the unmatched fallback.
export const REGIONAL_ALTERNATES = LANGUAGE_ALTERNATES;
export function sectionAlternates(section: string) {
  return Object.fromEntries(Object.entries(LANGUAGE_ALTERNATES).map(([language, prefix]) =>
    [language, (prefix === "/" ? "" : prefix) + "/" + section],
  ));
}
export const MARKET_ALTERNATES = sectionAlternates("marketplace");

const BRAND_SUFFIX: Record<string,string> = {
  hi_IN: "Windows के लिए KALKI", de_DE: "KALKI für Windows", es_ES: "KALKI para Windows",
  fr_FR: "KALKI pour Windows", ja_JP: "KALKI Windows 版", nl_NL: "KALKI voor Windows",
};

const ALL_OG_LOCALES = ["en_US", "hi_IN", "es_ES", "de_DE", "fr_FR", "ja_JP", "nl_NL"] as const;

export function pageMetadata({
  path,
  title,
  description,
  keywords = [],
  locale = "en_US",
  languages,
}: {
  path: string;
  title: string;
  description: string;
  keywords?: readonly string[];
  locale?: string;
  languages?: Record<string, string>;
}): Metadata {
  const suffix = /\bWindows\b/i.test(title) ? "KALKI" : BRAND_SUFFIX[locale] ?? "KALKI for Windows";
  const fullTitle = /kalki/i.test(title) ? title : `${title} · ${suffix}`;
  const url = path === "/" ? SITE.url : `${SITE.url}${path}`;
  return {
    title: { absolute: fullTitle },
    description,
    keywords: [...new Set(locale === "en_US" ? [...CORE_KEYWORDS, ...keywords] : ["KALKI", ...keywords])],
    alternates: {
      canonical: path,
      ...(languages ? { languages: Object.fromEntries(Object.entries(languages).map(([lang, href]) =>
        [lang, new URL(href, SITE.url).href],
      )) } : {}),
    },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      url,
      title: fullTitle,
      description,
      locale,
      ...(languages ? { alternateLocale: ALL_OG_LOCALES.filter((l) => l !== locale) } : {}),
      ...(path === "/" ? {} : { images: [OG_IMAGE] }),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      ...(path === "/" ? {} : { images: [OG_IMAGE] }),
    },
  };
}

/** Connect localized landing and download pages to the shared software entity. */
export function productPageJsonLd(path: string, language: string, name: string) {
  const url = new URL(path, SITE.url).href;
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url + "#page",
    url,
    name,
    inLanguage: language,
    isPartOf: { "@id": SITE.url + "/#website" },
    mainEntity: { "@id": SITE.url + "/#app" },
  };
}

export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.path === "/" ? SITE.url : `${SITE.url}${item.path}`,
    })),
  };
}

export function faqJsonLd(items: ReadonlyArray<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: {
        "@type": "Answer",
        text: a,
      },
    })),
  };
}
