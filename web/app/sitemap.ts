import type { MetadataRoute } from "next";
import { LANGUAGE_ALTERNATES } from "@/lib/seo";
import { PUBLIC_PAGES, SITE } from "@/lib/site";

const PRIORITY: Record<string, number> = {
  "/": 1,
  "/hi": 0.85,
  "/es": 0.85,
  "/de": 0.85,
  "/fr": 0.85,
  "/ja": 0.85,
  "/nl": 0.85,
  "/download": 0.95,
  "/features": 0.9,
  "/pricing": 0.9,
  "/windows-notch": 0.85,
  "/ai-voice-assistant": 0.9,
  "/hindi-voice-assistant": 0.85,
  "/desktop-pets": 0.85,
  "/docs": 0.8,
  "/faq": 0.8,
  "/changelog": 0.7,
  "/about": 0.6,
  "/support": 0.6,
};

const LAST_MODIFIED = new Date("2026-12-08T00:00:00.000Z");
const MULTILINGUAL = new Set(["/", "/hi", "/es", "/de", "/fr", "/ja", "/nl"]);
const SITEMAP_LANGUAGES = Object.fromEntries(
  Object.entries(LANGUAGE_ALTERNATES).map(([k, v]) => [k, `${SITE.url}${v === "/" ? "" : v}`]),
);

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({
    url: `${SITE.url}${path === "/" ? "" : path}`,
    lastModified: LAST_MODIFIED,
    changeFrequency: path === "/" || path === "/changelog" || path === "/download" ? "weekly" : "monthly",
    priority: PRIORITY[path] ?? 0.3,
    ...(MULTILINGUAL.has(path) ? { alternates: { languages: SITEMAP_LANGUAGES } } : {}),
  }));
}
