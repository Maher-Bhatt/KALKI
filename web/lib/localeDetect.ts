import { resolveCountryCode } from "./billing/core.ts";

/**
 * Pure visitor-locale detection for getkalki.xyz.
 * No Next.js runtime imports so unit tests can run directly under Node `--test`.
 */
export const SITE_LOCALES = ["en", "hi", "es", "de", "fr", "ja", "nl"] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];
export type TranslatedLocale = Exclude<SiteLocale, "en">;

export const TRANSLATED_LOCALES: readonly TranslatedLocale[] = ["hi", "es", "de", "fr", "ja", "nl"];
export const LOCALE_COOKIE = "kalki_lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const LOCALE_SET = new Set<string>(SITE_LOCALES);

/**
 * Countries whose primary web/OS audience maps cleanly to one of our 6 translated landing pages.
 * Multilingual countries (IN, CH, BE, CA) rely on `Accept-Language` first before any fallback.
 */
const COUNTRY_TO_LOCALE: Readonly<Record<string, TranslatedLocale>> = {
  // German
  DE: "de",
  AT: "de",
  LI: "de",
  // French
  FR: "fr",
  MC: "fr",
  // Japanese
  JP: "ja",
  // Dutch
  NL: "nl",
  SR: "nl",
  // Spanish
  ES: "es",
  MX: "es",
  AR: "es",
  CO: "es",
  CL: "es",
  PE: "es",
  VE: "es",
  EC: "es",
  GT: "es",
  CU: "es",
  BO: "es",
  DO: "es",
  HN: "es",
  PY: "es",
  SV: "es",
  NI: "es",
  CR: "es",
  PA: "es",
  UY: "es",
  GQ: "es",
  PR: "es",
};

/**
 * Search/AI/social crawlers and audit tools must always receive `/` (200 OK, `x-default` / `en`)
 * without geo or `Accept-Language` redirects so hreflang alternates index cleanly.
 */
const CRAWLER_UA_RE =
  /bot\b|crawl|spider|slurp|mediapartners|adsbot|google-inspectiontool|googleother|bingpreview|duckduck|yandex|baidu|sogou|exabot|facebot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|discordbot|slackbot|applebot|gptbot|oai-searchbot|chatgpt-user|claudebot|anthropic-ai|perplexity|bytespider|petalbot|semrush|ahrefs|mj12bot|lighthouse|pagespeed|ptst\//i;

export function isSiteLocale(value: unknown): value is SiteLocale {
  return typeof value === "string" && LOCALE_SET.has(value);
}

export function normalizeLocale(value: unknown): SiteLocale | null {
  if (typeof value !== "string") return null;
  const clean = value.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return isSiteLocale(clean) ? clean : null;
}

export function localePath(locale: SiteLocale): string {
  return locale === "en" ? "/" : `/${locale}`;
}

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return CRAWLER_UA_RE.test(userAgent);
}

/**
 * Parse an HTTP `Accept-Language` header (RFC 9110) into supported `SiteLocale` entries
 * ordered by quality factor descending (preserving header order on ties).
 */
export function parseAcceptLanguage(header: string | null | undefined): SiteLocale[] {
  if (!header) return [];
  const scored: { locale: SiteLocale; q: number; idx: number }[] = [];
  const parts = header.split(",");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]?.trim();
    if (!part) continue;
    const segments = part.split(";");
    const tag = segments[0]?.trim();
    const locale = normalizeLocale(tag);
    if (!locale) continue;
    let q = 1;
    for (let j = 1; j < segments.length; j++) {
      const param = segments[j]?.trim().toLowerCase() ?? "";
      if (param.startsWith("q=")) {
        const parsed = Number.parseFloat(param.slice(2));
        if (Number.isFinite(parsed)) q = Math.max(0, Math.min(1, parsed));
      }
    }
    if (q <= 0) continue;
    scored.push({ locale, q, idx: i });
  }
  scored.sort((a, b) => (b.q !== a.q ? b.q - a.q : a.idx - b.idx));
  const seen = new Set<SiteLocale>();
  const out: SiteLocale[] = [];
  for (const item of scored) {
    if (!seen.has(item.locale)) {
      seen.add(item.locale);
      out.push(item.locale);
    }
  }
  return out;
}

export interface VisitorLocaleInput {
  pathname: string;
  queryLang?: string | null;
  cookieLocale?: string | null;
  acceptLanguage?: string | null;
  country?: string | null;
  userAgent?: string | null;
  isPrefetch?: boolean;
}

export interface VisitorLocaleDecision {
  /** Target locale resolved for this request. */
  locale: SiteLocale;
  /** Destination path when a redirect is needed, or `null` to serve the requested path. */
  redirectTo: string | null;
  /** Cookie locale to persist (when `?lang=` was explicitly supplied), or `null`. */
  persistCookie: SiteLocale | null;
}

/**
 * Decide whether an incoming request to `/` should automatically open in a localized landing page
 * (`/hi`, `/es`, `/de`, `/fr`, `/ja`, `/nl`) or stay on `/`.
 */
export function resolveVisitorLocale(input: VisitorLocaleInput): VisitorLocaleDecision {
  // 1. Explicit `?lang=` query parameter works on `/` and localized landing routes to switch & remember.
  const explicitQuery = normalizeLocale(input.queryLang);
  if (explicitQuery && (input.pathname === "/" || TRANSLATED_LOCALES.some((l) => `/${l}` === input.pathname))) {
    const target = localePath(explicitQuery);
    return {
      locale: explicitQuery,
      redirectTo: target,
      persistCookie: explicitQuery,
    };
  }

  // 2. Only auto-route the root `/` landing page; keep all other routes canonical.
  if (input.pathname !== "/") {
    const pathLocale = normalizeLocale(input.pathname.slice(1));
    return {
      locale: pathLocale ?? "en",
      redirectTo: null,
      persistCookie: null,
    };
  }

  // 3. Never redirect crawlers, link previewers, or Next.js router prefetches.
  if (input.isPrefetch || isBotUserAgent(input.userAgent)) {
    return { locale: "en", redirectTo: null, persistCookie: null };
  }

  // 4. Respect the visitor's explicit saved language choice (`kalki_lang` cookie).
  const saved = normalizeLocale(input.cookieLocale);
  if (saved) {
    return {
      locale: saved,
      redirectTo: saved === "en" ? null : localePath(saved),
      persistCookie: null,
    };
  }

  // 5. Browser `Accept-Language`: if the visitor's top supported language is non-English, honor it.
  const browserLangs = parseAcceptLanguage(input.acceptLanguage);
  const topBrowser = browserLangs[0] ?? null;
  if (topBrowser && topBrowser !== "en") {
    return {
      locale: topBrowser,
      redirectTo: localePath(topBrowser),
      persistCookie: null,
    };
  }

  // 6. Visitor IP country (Vercel `x-vercel-ip-country` or local dev override).
  const country = resolveCountryCode(input.country);
  if (country) {
    // Multilingual countries: look for a secondary match before applying regional defaults.
    if (country === "CH") {
      const chLang = browserLangs.find((l) => l === "de" || l === "fr") ?? "de";
      return { locale: chLang, redirectTo: localePath(chLang), persistCookie: null };
    }
    if (country === "BE") {
      const beLang = browserLangs.find((l) => l === "nl" || l === "fr" || l === "de") ?? "nl";
      return { locale: beLang, redirectTo: localePath(beLang), persistCookie: null };
    }
    if (country === "LU") {
      const luLang = browserLangs.find((l) => l === "fr" || l === "de") ?? "fr";
      return { locale: luLang, redirectTo: localePath(luLang), persistCookie: null };
    }
    if (country === "CA") {
      // Canada only switches to French when browser explicitly asked for `fr` first (caught in step 5).
      return { locale: "en", redirectTo: null, persistCookie: null };
    }
    if (country === "IN") {
      // India defaults to `/` (English + INR pricing) unless browser's top language is Hindi (caught in step 5).
      return { locale: "en", redirectTo: null, persistCookie: null };
    }

    const mapped = COUNTRY_TO_LOCALE[country];
    if (mapped) {
      return {
        locale: mapped,
        redirectTo: localePath(mapped),
        persistCookie: null,
      };
    }
  }

  return { locale: "en", redirectTo: null, persistCookie: null };
}
