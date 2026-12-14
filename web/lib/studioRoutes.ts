import { isSiteLocale, type SiteLocale } from "./localeDetect.ts";

export function pageLocale(path: string | null): SiteLocale {
  const segment = path?.split("/")[1];
  return isSiteLocale(segment) ? segment : "en";
}
export function homePath(locale: SiteLocale) {
  return locale === "en" ? "/" : "/" + locale;
}
export function marketPath(locale: SiteLocale) {
  return locale === "en" ? "/marketplace" : "/" + locale + "/marketplace";
}
// Carry only product selections, never login parameters.
export function marketDestination(locale: SiteLocale, params: URLSearchParams) {
  const clean = new URLSearchParams();
  for (const key of ["item", "kind", "view", "q", "category", "free"]) {
    const value = params.get(key);
    if (value) clean.set(key, value.slice(0, 100));
  }
  return marketPath(locale) + (clean.size ? "?" + clean : "");
}

export const translatedSections = ["features", "pricing", "faq", "download", "marketplace"] as const;
export type TranslatedSection = (typeof translatedSections)[number];
export function sitePath(locale: SiteLocale, path: string) {
  if (path === "/") return homePath(locale);
  return translatedSections.some(section => path === "/" + section) && locale !== "en"
    ? "/" + locale + path : path;
}
export function languagePath(path: string, locale: SiteLocale) {
  const current = pageLocale(path);
  const base = current === "en" ? path : path.slice(3);
  return translatedSections.some(section => base === "/" + section)
    ? sitePath(locale, base) : homePath(locale);
}
