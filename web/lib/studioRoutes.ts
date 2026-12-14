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
