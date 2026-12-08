import assert from "node:assert/strict";
import test from "node:test";
import { isBotUserAgent, parseAcceptLanguage, resolveVisitorLocale } from "../lib/localeDetect.ts";

test("parseAcceptLanguage respects quality weights, region subtags, and tie order", () => {
  assert.deepEqual(parseAcceptLanguage("de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7"), ["de", "en"]);
  assert.deepEqual(parseAcceptLanguage("en-US;q=0.7,es-MX;q=0.9,fr;q=0.8"), ["es", "fr", "en"]);
  assert.deepEqual(parseAcceptLanguage("zh-CN,pt-BR;q=0.9,ja-JP;q=0.8,en;q=0.5"), ["ja", "en"]);
  assert.deepEqual(parseAcceptLanguage("hi-IN,hi;q=0.9,en-IN;q=0.8"), ["hi", "en"]);
  assert.deepEqual(parseAcceptLanguage("de;q=0,en;q=0.8"), ["en"]);
  assert.deepEqual(parseAcceptLanguage(""), []);
  assert.deepEqual(parseAcceptLanguage(undefined), []);
});

test("isBotUserAgent identifies search, AI, social crawlers and audit tools without flagging browsers", () => {
  assert.equal(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
  assert.equal(isBotUserAgent("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.0)"), true);
  assert.equal(isBotUserAgent("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"), true);
  assert.equal(isBotUserAgent("Mozilla/5.0 Chrome-Lighthouse"), true);
  assert.equal(
    isBotUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    ),
    false,
  );
});

test("resolveVisitorLocale routes root visitors by Accept-Language and IP country", () => {
  // Primary browser language wins even when visiting from another country
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "es-MX,es;q=0.9,en;q=0.8", country: "US" }),
    { locale: "es", redirectTo: "/es", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "hi-IN,hi;q=0.9,en;q=0.8", country: "IN" }),
    { locale: "hi", redirectTo: "/hi", persistCookie: null },
  );

  // Geo IP country routes visitors with English OS/browser to their local language
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "DE" }),
    { locale: "de", redirectTo: "/de", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "JP" }),
    { locale: "ja", redirectTo: "/ja", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "FR" }),
    { locale: "fr", redirectTo: "/fr", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "MX" }),
    { locale: "es", redirectTo: "/es", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "NL" }),
    { locale: "nl", redirectTo: "/nl", persistCookie: null },
  );

  // India with English browser stays on `/` (with INR pricing), US/GB/unknown stays on `/`
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-IN,en-US;q=0.9", country: "IN" }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "US" }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,en;q=0.9", country: "XX" }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );
});

test("resolveVisitorLocale handles multilingual countries, cookies, explicit ?lang=, bots, and non-root paths", () => {
  // Multilingual countries (CH, BE, CA)
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,fr-CH;q=0.8", country: "CH" }),
    { locale: "fr", redirectTo: "/fr", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-US,fr-BE;q=0.8", country: "BE" }),
    { locale: "fr", redirectTo: "/fr", persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", acceptLanguage: "en-CA,en;q=0.9", country: "CA" }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );

  // Saved user cookie overrides IP and Accept-Language
  assert.deepEqual(
    resolveVisitorLocale({
      pathname: "/",
      cookieLocale: "en",
      acceptLanguage: "de-DE,de;q=0.9",
      country: "DE",
    }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({
      pathname: "/",
      cookieLocale: "ja",
      acceptLanguage: "en-US,en;q=0.9",
      country: "US",
    }),
    { locale: "ja", redirectTo: "/ja", persistCookie: null },
  );

  // Explicit `?lang=` persists the choice and redirects cleanly
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", queryLang: "en", country: "DE" }),
    { locale: "en", redirectTo: "/", persistCookie: "en" },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/de", queryLang: "fr", country: "DE" }),
    { locale: "fr", redirectTo: "/fr", persistCookie: "fr" },
  );

  // Bots and prefetches never redirect
  assert.deepEqual(
    resolveVisitorLocale({
      pathname: "/",
      acceptLanguage: "de-DE",
      country: "DE",
      userAgent: "Googlebot/2.1 (+http://www.google.com/bot.html)",
    }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/", country: "JP", isPrefetch: true }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );

  // Subpages never redirect
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/pricing", acceptLanguage: "de-DE", country: "DE" }),
    { locale: "en", redirectTo: null, persistCookie: null },
  );
  assert.deepEqual(
    resolveVisitorLocale({ pathname: "/de", acceptLanguage: "en-US", country: "US" }),
    { locale: "de", redirectTo: null, persistCookie: null },
  );
});
