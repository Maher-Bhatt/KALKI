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
  "Windows 11 AI assistant",
  "Windows 10 AI assistant",
  "Windows voice assistant",
  "hold to talk AI assistant",
  "Windows desktop notch",
  "Dynamic Island for Windows",
  "desktop pet for Windows",
  "Hindi voice assistant Windows",
  "Hinglish AI assistant",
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

export function pageMetadata({
  path,
  title,
  description,
  keywords = [],
}: {
  path: string;
  title: string;
  description: string;
  keywords?: readonly string[];
}): Metadata {
  const fullTitle = path === "/" ? title : `${title} · KALKI for Windows`;
  const url = path === "/" ? SITE.url : `${SITE.url}${path}`;
  return {
    title: path === "/" ? { absolute: title } : title,
    description,
    keywords: [...CORE_KEYWORDS, ...keywords],
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      url,
      title: fullTitle,
      description,
      locale: "en_IN",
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
