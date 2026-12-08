import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { breadcrumbJsonLd, CORE_KEYWORDS, faqJsonLd, pageMetadata } from "../lib/seo.ts";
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

test("llms.txt and layout Schema.org declare global languages, Store installUrl, and USD offers", () => {
  assert.ok(existsSync(webPath("public/llms.txt")), "public/llms.txt must exist");
  const llms = readFileSync(webPath("public/llms.txt"), "utf8");
  assert.match(llms, /9P6HJPQZBGFQ/);
  assert.match(llms, /\$6\.99\/mo/);
  const layout = readFileSync(webPath("app/layout.tsx"), "utf8");
  assert.match(layout, /inLanguage:/);
  assert.match(layout, /priceCurrency:\s*"USD"/);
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
