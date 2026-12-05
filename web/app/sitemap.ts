import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, SITE } from "@/lib/site";

const PRIORITY: Record<string, number> = { "/": 1, "/features": 0.9, "/pricing": 0.9, "/download": 0.9, "/docs": 0.7, "/faq": 0.7 };

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({
    url: `${SITE.url}${path === "/" ? "" : path}`,
    changeFrequency: path === "/" || path === "/changelog" ? "weekly" : "monthly",
    priority: PRIORITY[path] ?? 0.4,
  }));
}
