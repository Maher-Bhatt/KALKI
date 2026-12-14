import { REGIONAL_ALTERNATES, MARKET_ALTERNATES } from "@/lib/seo";
import { PUBLIC_PAGES, SITE } from "@/lib/site";

const PRIORITY: Record<string, string> = {
  "/": "1.0",
  "/hi": "0.9",
  "/es": "0.9",
  "/de": "0.9",
  "/fr": "0.9",
  "/ja": "0.9",
  "/nl": "0.9",
  "/download": "0.95",
  "/features": "0.9",
  "/pricing": "0.9",
  "/windows-notch": "0.85",
  "/ai-voice-assistant": "0.9",
  "/hindi-voice-assistant": "0.85",
  "/desktop-pets": "0.85",
  "/docs": "0.8",
  "/faq": "0.8",
  "/changelog": "0.7",
  "/about": "0.6",
  "/support": "0.6",
};

const LAST_MODIFIED = "2026-12-13T00:00:00.000Z";
const MULTILINGUAL = new Set(["/", "/hi", "/es", "/de", "/fr", "/ja", "/nl"]);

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
    const freq = path === "/" || path === "/changelog" || path === "/download" ? "weekly" : "monthly";
    const pri = PRIORITY[path] ?? "0.3";
    const alts = path.endsWith("/marketplace") ? "\n" + alternateLines(MARKET_ALTERNATES) : MULTILINGUAL.has(path) ? `\n${alternateLines(REGIONAL_ALTERNATES)}` : "";
    return `  <url>\n    <loc>${esc(fullUrl(path))}</loc>${alts}\n    <lastmod>${LAST_MODIFIED}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${pri}</priority>\n  </url>`;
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
