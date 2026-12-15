import assert from "node:assert/strict";
import test from "node:test";
import { CHROME_COPY, LOCALIZED_PAGES } from "../lib/i18n-landing.ts";
import { isBotUserAgent, parseAcceptLanguage, resolveVisitorLocale, TRANSLATED_LOCALES } from "../lib/localeDetect.ts";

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

test("every translated landing page has full section and chrome parity with English", () => {
  assert.ok(CHROME_COPY.en.footer.tagline);
  for (const code of TRANSLATED_LOCALES) {
    const c = LOCALIZED_PAGES[code];
    assert.ok(c, `missing ${code}`);
    assert.equal(c.facts.length, 4, `${code} facts`);
    assert.equal(c.newItems.length, 4, `${code} newItems`);
    assert.equal(c.voiceBullets.length, 3, `${code} voiceBullets`);
    assert.equal(c.voiceDemoLines.length, 3, `${code} voiceDemoLines`);
    assert.equal(c.moments.length, 7, `${code} moments`);
    for (const sceneId of ["campfire", "pookie", "rain", "synthwave", "aurora", "sakura"]) {
      assert.ok(c.sceneCards[sceneId]?.name && c.sceneCards[sceneId]?.blurb, `${code} scene ${sceneId}`);
    }
    for (const petId of ["bolt", "cat", "dog", "fox", "bunny", "panda"]) {
      assert.ok(c.petNames[petId], `${code} pet ${petId}`);
    }
    assert.equal(c.everyday.length, 6, `${code} everyday`);
    assert.equal(c.faqs.length, 5, `${code} faqs`);
    assert.ok(CHROME_COPY[code].footer.tagline, `${code} chrome tagline`);
  }
});

import { studio } from "../lib/i18n/studio.ts";
import { homePath, marketDestination, marketPath, pageLocale } from "../lib/studioRoutes.ts";
import { MARKET_ALTERNATES } from "../lib/seo.ts";

test("each storefront has a localized home, matching switcher, and alternate URL", () => {
  for (const code of ["en", ...TRANSLATED_LOCALES] as const) {
    assert.equal(pageLocale(homePath(code)), code);
    assert.equal(pageLocale(marketPath(code)), code);
    assert.equal(MARKET_ALTERNATES[code], marketPath(code));
    assert.deepEqual(Object.keys(horizon[code]), Object.keys(horizon.en));
    assert.ok(Object.values(horizon[code]).every(value => value.trim()));
    assert.notEqual(horizon[code].pause, horizon[code].play);
    assert.deepEqual(Object.keys(studio[code]), Object.keys(studio.en));
    assert.ok(Object.values(studio[code]).every(s => s.trim().length > 0));
    assert.equal(studio[code].genres.split(",").length, 6);
  }
});

test("sign-in targets preserve catalog selections and exclude unrelated parameters", () => {
  const input = new URLSearchParams({kind:"pet", item:"pet-studio-manta", redirect_url:"/other", token:"test"});
  assert.equal(marketDestination("hi", input), "/hi/marketplace?item=pet-studio-manta&kind=pet");
  assert.equal(marketDestination("en", new URLSearchParams()), "/marketplace");
});

import { horizon } from "../lib/i18n/horizon.ts";
import { sections } from "../lib/i18n/sections.ts";
import { marketplaceDescription } from "../lib/i18n/marketplace.ts";
import { MARKETPLACE_CATALOG } from "../lib/marketplace.ts";

test("each translation includes setup, help, pricing and catalog details", () => {
  for (const locale of TRANSLATED_LOCALES) {
    const copy = sections[locale];
    assert.notEqual(studio[locale].title, studio.en.title);
    assert.ok(copy.help.length >= 4 && copy.help.every(([q,a]) => q && a));
    for (const label of Object.values(copy)) if (typeof label === "string") assert.ok(label.trim());
    for (const item of MARKETPLACE_CATALOG) {
      const text = marketplaceDescription(item, locale, studio[locale].genres);
      assert.ok(text.trim() && !text.includes("undefined") && text !== item.subtitle);
      assert.equal(marketplaceDescription(item, "en", studio.en.genres), item.subtitle);
    }
  }
});
