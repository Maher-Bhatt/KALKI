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
  alt: "KALKI — AI desktop assistant for Windows 10 and 11",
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

/** Extended hreflang map including regional locales (en-IN, en-US, en-GB, hi-IN, es-419, etc.). */
export const REGIONAL_ALTERNATES: Record<string, string> = {
  ...LANGUAGE_ALTERNATES,
  "en-IN": "/",
  "en-US": "/",
  "en-GB": "/",
  "hi-IN": "/hi",
  "es-ES": "/es",
  "es-419": "/es",
  "de-DE": "/de",
  "fr-FR": "/fr",
  "ja-JP": "/ja",
  "nl-NL": "/nl",
};

export const MARKET_ALTERNATES = Object.fromEntries(
  Object.entries(REGIONAL_ALTERNATES).map(([code, path]) => [code, (path === "/" ? "" : path) + "/marketplace"]),
);

const ALL_OG_LOCALES = ["en_US", "en_GB", "en_IN", "hi_IN", "es_ES", "de_DE", "fr_FR", "ja_JP", "nl_NL"] as const;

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
  const fullTitle = path === "/" ? title : `${title} · KALKI for Windows`;
  const url = path === "/" ? SITE.url : `${SITE.url}${path}`;
  return {
    title: path === "/" ? { absolute: title } : title,
    description,
    keywords: locale === "en_US" ? [...CORE_KEYWORDS, ...keywords] : [...keywords, ...CORE_KEYWORDS],
    alternates: {
      canonical: path,
      ...(languages ? { languages } : {}),
    },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      url,
      title: fullTitle,
      description,
      locale,
      alternateLocale: ALL_OG_LOCALES.filter((l) => l !== locale),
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
