import { LANGUAGE_ALTERNATES, sectionAlternates } from "@/lib/seo";
import { PUBLIC_PAGES, SITE } from "@/lib/site";

import { translatedSections } from "@/lib/studioRoutes";

const MULTILINGUAL = new Set(Object.values(LANGUAGE_ALTERNATES));

function esc(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function fullUrl(path: string): string {
  return path === "/" ? `${SITE.url}/` : `${SITE.url}${path}`;
}

export function GET() {
  const alternateLines = (map: Record<string, string>) => Object.entries(map)
    .map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${esc(lang)}" href="${esc(fullUrl(href))}" />`)
    .join("\n");

  const urls = PUBLIC_PAGES.map((path) => {
    const section = translatedSections.find(name => path.endsWith("/" + name));
    const languages = section ? sectionAlternates(section) : MULTILINGUAL.has(path) ? LANGUAGE_ALTERNATES : null;
    const alts = languages ? "\n" + alternateLines(languages) : "";
    return `  <url>\n    <loc>${esc(fullUrl(path))}</loc>${alts}\n  </url>`;
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
    },
  });
}
