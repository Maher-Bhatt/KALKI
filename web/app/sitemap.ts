import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, SITE } from "@/lib/site";

const PRIORITY: Record<string, number> = {
  "/": 1,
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

const LAST_MODIFIED = new Date("2026-12-07T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({
    url: `${SITE.url}${path === "/" ? "" : path}`,
    lastModified: LAST_MODIFIED,
    changeFrequency: path === "/" || path === "/changelog" || path === "/download" ? "weekly" : "monthly",
    priority: PRIORITY[path] ?? 0.3,
  }));
}
