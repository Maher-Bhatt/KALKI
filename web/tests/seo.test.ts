import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { breadcrumbJsonLd, CORE_KEYWORDS, faqJsonLd, LANGUAGE_ALTERNATES, pageMetadata } from "../lib/seo.ts";
import { BETA_CHECKSUMS, BETA_RELEASE, BETA_TAG, betaAsset, betaPackages } from "../lib/beta.ts";
import { isAllowedReleaseAsset } from "../lib/releases.ts";
import { PUBLIC_PAGES, SITE } from "../lib/site.ts";

const webPath = (p: string) => new URL(`../${p}`, import.meta.url);

test("pageMetadata produces distinct canonical, OpenGraph and Twitter fields", () => {
  const home = pageMetadata({ path: "/", title: "KALKI: AI desktop assistant for Windows | GetKalki", description: "Home desc" });
  assert.equal(home.alternates?.canonical, "/");
  assert.equal(home.openGraph?.url, SITE.url);
  assert.equal(home.openGraph?.title, "KALKI: AI desktop assistant for Windows | GetKalki");

  const pricing = pageMetadata({ path: "/pricing", title: "Pricing", description: "Plans", keywords: ["free tier"] });
  assert.equal(pricing.alternates?.canonical, "/pricing");
  assert.equal(pricing.openGraph?.url, `${SITE.url}/pricing`);
  assert.equal(pricing.openGraph?.title, "Pricing · KALKI for Windows");
  assert.equal(pricing.twitter?.title, "Pricing · KALKI for Windows");
  assert.equal(pricing.openGraph?.locale, "en_US");
  assert.ok(Array.isArray(pricing.openGraph?.images) && pricing.openGraph.images.length === 1);
  assert.ok(Array.isArray(pricing.twitter?.images) && pricing.twitter.images.length === 1);
  assert.ok(Array.isArray(pricing.keywords) && pricing.keywords.length === CORE_KEYWORDS.length + 1);
});

test("every public page keeps descriptions under 160 chars and uses stable public favicons", () => {
  for (const icon of ["public/favicon-48x48.png", "public/favicon-96x96.png", "public/favicon-192x192.png", "public/favicon.ico", "public/icon.png"]) {
    assert.ok(existsSync(webPath(icon)), `${icon} must exist`);
  }
  const siteSrc = readFileSync(webPath("lib/site.ts"), "utf8");
  const siteDesc = siteSrc.match(/description:\s*\n\s*"([^"]+)"/)?.[1] ?? "";
  assert.ok(siteDesc.length > 50 && siteDesc.length <= 160, `SITE.description length=${siteDesc.length}`);

  const legal = new Set(["/contact", "/terms", "/privacy", "/refunds", "/subscription-terms", "/acceptable-use", "/cookies", "/delivery"]);
  for (const path of PUBLIC_PAGES) {
    const file = path === "/" ? "app/page.tsx" : legal.has(path) ? `app/(legal)${path}/page.tsx` : `app${path}/page.tsx`;
    const src = readFileSync(webPath(file), "utf8");
    const m = src.match(/description:\s*(?:\n\s*)?"([^"]+)"/);
    if (m) assert.ok(m[1].length <= 160, `${file} description too long (${m[1].length} chars)`);
  }
});

test("llms.txt and product Schema.org declare global languages, Store installUrl, and USD offers", () => {
  assert.ok(existsSync(webPath("public/llms.txt")), "public/llms.txt must exist");
  const llms = readFileSync(webPath("public/llms.txt"), "utf8");
  assert.match(llms, /9P6HJPQZBGFQ/);
  assert.match(llms, /\$6\.99\/mo/);
  const layout = readFileSync(webPath("app/SoftwareDetails.tsx"), "utf8");
  assert.match(layout, /installUrl: SITE.storeUrl/);
  assert.match(layout, /inLanguage:/);
  assert.match(layout, /priceCurrency:\s*"USD"/);
});

test("beta downloads are discoverable and never enter the Windows update feed", () => {
  assert.equal(BETA_RELEASE, SITE.repoUrl + "/releases/tag/" + BETA_TAG);
  assert.ok(BETA_CHECKSUMS.endsWith("/" + BETA_TAG + "/SHA256SUMS.txt"));
  const files = new Set<string>();
  for (const [platform, packages] of Object.entries(betaPackages)) {
    assert.ok(PUBLIC_PAGES.some(path => path === "/download/" + platform));
    assert.equal(packages.length, 2);
    for (const pkg of packages) {
      assert.match(pkg.sha256, /^[0-9a-f]{64}$/);
      assert.ok(!isAllowedReleaseAsset(pkg.file));
      assert.equal(betaAsset(pkg.file), SITE.repoUrl + "/releases/download/" + BETA_TAG + "/" + pkg.file);
      files.add(pkg.file);
    }
  }
  assert.equal(files.size, 4);
  assert.equal(SITE.downloadUrl, "/download/windows");
});

test("localized Windows titles do not repeat the operating system", () => {
  const meta = pageMetadata({ path: "/de", title: "KI-Assistent für Windows 11", locale: "de_DE", description: "Desktop" });
  assert.equal(meta.openGraph?.title, "KI-Assistent für Windows 11 · KALKI");
  assert.equal(meta.twitter?.title, meta.openGraph?.title);
});

test("Live Copilot has a discoverable guide linked from purchase and setup pages", () => {
  assert.ok(PUBLIC_PAGES.includes("/live-copilot"));
  for (const file of ["LocalizedLanding.tsx", "features/page.tsx", "pricing/page.tsx", "docs/page.tsx"]) {
    assert.match(readFileSync(webPath("app/" + file), "utf8"), /href="\/live-copilot"/, file);
  }
});

test("breadcrumbJsonLd and faqJsonLd generate valid Schema.org payloads", () => {
  const crumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Features", path: "/features" },
  ]);
  assert.equal(crumbs["@type"], "BreadcrumbList");
  assert.equal(crumbs.itemListElement[0].item, SITE.url);
  assert.equal(crumbs.itemListElement[1].item, `${SITE.url}/features`);

  const faq = faqJsonLd([{ q: "Is it free?", a: "Yes." }]);
  assert.equal(faq["@type"], "FAQPage");
  assert.equal(faq.mainEntity[0].acceptedAnswer.text, "Yes.");
});

test("every public page has a canonical metadata entry and an OpenGraph image exists", () => {
  assert.ok(existsSync(webPath("app/opengraph-image.tsx")), "app/opengraph-image.tsx must exist");
  const legal = new Set(["/contact", "/terms", "/privacy", "/refunds", "/subscription-terms", "/acceptable-use", "/cookies", "/delivery"]);
  for (const path of PUBLIC_PAGES) {
    const file = path === "/" ? "app/page.tsx" : legal.has(path) ? `app/(legal)${path}/page.tsx` : `app${path}/page.tsx`;
    const src = readFileSync(webPath(file), "utf8");
    assert.match(src, /pageMetadata\(/, `${file} should use pageMetadata`);
    assert.ok(src.includes(`path: "${path}"`), `${file} should set path: "${path}"`);
  }
});

test("multilingual landing pages declare bidirectional hreflang alternates and native OG locales", () => {
  for (const code of ["en", "hi", "es", "de", "fr", "ja", "nl", "x-default"]) {
    assert.ok(LANGUAGE_ALTERNATES[code], `LANGUAGE_ALTERNATES missing ${code}`);
  }
  const es = pageMetadata({
    path: "/es",
    title: "Asistente de voz IA para Windows",
    description: "Descarga gratis",
    locale: "es_ES",
    languages: LANGUAGE_ALTERNATES,
  });
  assert.equal(es.openGraph?.locale, "es_ES");
  assert.equal((es.alternates?.languages as Record<string, string>)?.["x-default"], new URL("/", SITE.url).href);
  assert.equal((es.alternates?.languages as Record<string, string>)?.ja, new URL("/ja", SITE.url).href);
});

import { productPageJsonLd, sectionAlternates } from "../lib/seo.ts";
import { languagePath, sitePath, translatedSections } from "../lib/studioRoutes.ts";
import { install } from "../lib/i18n/install.ts";
import { anonymousLanding, isGuestPage } from "../lib/guestPages.ts";

test("guest loading keeps purchase, account and sign-in pages inside the authentication provider", () => {
  for (const locale of Object.keys(install) as (keyof typeof install)[]) {
    assert.equal(isGuestPage(sitePath(locale, "/")), true);
    assert.equal(isGuestPage(sitePath(locale, "/download")), true);
    assert.equal(isGuestPage(sitePath(locale, "/pricing")), false);
    assert.equal(isGuestPage(sitePath(locale, "/marketplace")), false);
  }
  for (const path of ["/account", "/sign-in", "/desktop/sign-in", "/upgrade", "/admin", "/unknown"]) {
    assert.equal(isGuestPage(path), false, path);
  }
});

test("localized product pages use canonical URLs and public installer links", () => {
  for (const locale of Object.keys(install) as (keyof typeof install)[]) {
    for (const path of [LANGUAGE_ALTERNATES[locale], sitePath(locale, "/download")]) {
      const page = productPageJsonLd(path, locale, install[locale].title);
      assert.equal(page.url, new URL(path, SITE.url).href);
      assert.equal(page.inLanguage, locale);
      assert.equal(page.mainEntity["@id"], SITE.url + "/#app");
      assert.ok(PUBLIC_PAGES.some(entry => entry === path));
    }
  }
  assert.equal(SITE.downloadUrl, "/download/windows");
  assert.equal(SITE.repoUrl, "https://github.com/Maher-Bhatt/kalki-releases");
});

test("every translated section has a reciprocal URL for all seven languages", () => {
  const pages = new Set<string>(PUBLIC_PAGES);
  assert.equal(pages.size, PUBLIC_PAGES.length);
  for (const section of translatedSections) {
    const urls = sectionAlternates(section);
    assert.equal(urls["x-default"], "/" + section);
    for (const locale of Object.keys(install) as (keyof typeof install)[]) {
      assert.equal(urls[locale], sitePath(locale, "/" + section));
      assert.ok(pages.has(urls[locale]));
      for (const path of Object.values(urls)) assert.equal(languagePath(path,locale),urls[locale]);
      assert.equal(install[locale].steps.length, 3);
    }
  }
  assert.equal(languagePath("/admin/users", "hi"),"/hi");
  assert.equal(sitePath("fr","/privacy"),"/privacy");
  assert.equal(sitePath("nl","/account"),"/account");
});

test("SEO & copy guardrails: exact shipped version, no 'free forever', 50-star threshold, and SSR chrome fallbacks", () => {
  assert.equal(SITE.version, "2.5.0");
  const trustSrc = readFileSync(webPath("app/TrustSections.tsx"), "utf8");
  assert.match(trustSrc, /MIN_GITHUB_STARS_TO_SHOW\s*=\s*50/);
  const layoutSrc = readFileSync(webPath("app/layout.tsx"), "utf8");
  assert.match(layoutSrc, /StaticHeaderFallback/);
  assert.match(layoutSrc, /FooterLanguagesFallback/);
  const pixelTypeSrc = readFileSync(webPath("app/PixelType.tsx"), "utf8");
  assert.ok(!pixelTypeSrc.includes('className="sr-only"'), "PixelType should keep text selectable in px-type-text");

  for (const rel of ["lib/site.ts", "lib/billing/core.ts", "app/LocalizedLanding.tsx", "app/InternationalPages.tsx", "app/pricing/page.tsx", "app/HomePricingCards.tsx"]) {
    const content = readFileSync(webPath(rel), "utf8");
    assert.ok(!/free forever/i.test(content), `${rel} must never contain 'free forever'`);
  }
});

test("2.5.1 release preview does not claim the unpublished installer is live", () => {
  const changelog = readFileSync(webPath("app/changelog/page.tsx"), "utf8");
  assert.match(changelog, /v\{RELEASE_PREVIEW\.version\} · Release preview/);
  assert.match(changelog, /Release candidate · installers not published/);
  assert.match(changelog, /published v2\.5\.0 installers/);
  assert.match(changelog, /signed package and clean-install\/upgrade checks/);
  assert.doesNotMatch(changelog, /KALKI-2\.5\.1-win-x64\.(?:exe|msi)/);
  assert.equal(SITE.version, "2.5.0", "The download fallback must stay on the actual public build until release assets exist");
});

test("each localized page links to itself, the other six languages and the English fallback", () => {
  for (const suffix of ["", "/features", "/pricing", "/download", "/faq", "/marketplace"]) {
    const variants = Object.fromEntries(Object.entries(LANGUAGE_ALTERNATES).map(([lang, path]) =>
      [lang, ((path === "/" ? "" : path) + suffix) || "/"]));
    for (const [lang, path] of Object.entries(variants)) {
      assert.ok(PUBLIC_PAGES.some(p => p === path));
      const meta = pageMetadata({ path, title: "Test", description: "Test", languages: variants });
      assert.equal((meta.alternates?.languages as Record<string, string>)?.[lang], new URL(path, SITE.url).href);
      assert.equal((meta.alternates?.languages as Record<string, string>)?.["x-default"], new URL(suffix || "/", SITE.url).href);
    }
  }
});

test("public language descriptions agree with setup and distinguish Hinglish", () => {
  const description = readFileSync(webPath("lib/site.ts"), "utf8");
  for (const name of ["English", "Hindi", "Spanish", "French", "German", "Japanese", "Dutch", "Hinglish"]) {
    assert.ok(description.includes(name), name);
  }
  const layout = readFileSync(webPath("app/SoftwareDetails.tsx"), "utf8");
  for (const code of ["en-IN", "hi-IN", "hi-Latn", "es-ES", "fr-FR", "de-DE", "ja-JP", "nl-NL"]) {
    assert.ok(layout.includes('"' + code + '"'), code);
  }
  for (const file of ["app/features/page.tsx", "app/ai-voice-assistant/page.tsx",
    ...["hi", "de", "es", "fr", "ja", "nl"].map(l => "lib/i18n/" + l + ".ts")]) {
    assert.doesNotMatch(readFileSync(webPath(file), "utf8"), /9\s*(languages|भाष|Sprachen|idiomas|langues|言語|talen)/i);
  }
});

test("emailed feedback opens without loading account controls for guests", () => {
  assert.equal(isGuestPage("/feedback"), true);
  assert.equal(isGuestPage("/admin/feedback"), false);
});

test("only the first public landing request can skip the account handshake", () => {
  function visit(path: string, query = "", headers: Record<string, string> = {}, method = "GET") {
    return anonymousLanding(method, path, new URLSearchParams(query), new Headers(headers));
  }
  assert.equal(visit("/"), true);
  assert.equal(visit("/hi", "utm_source=post"), true);
  for (const path of ["/account", "/api/desktop/me", "/admin", "/pricing", "/desktop/complete", "/fr/marketplace", "/admin/users"]) {
    assert.equal(visit(path), false);
  }
  for (const query of ["__clerk_handshake=test", "__clerk_status=complete", "code=demo", "state=demo"]) {
    assert.equal(visit("/", query), false);
  }
  assert.equal(visit("/", "", {cookie: "__session=demo"}), false);
  assert.equal(visit("/", "", {authorization: "Bearer demo"}), false);
  assert.equal(visit("/", "", {}, "POST"), false);
});
