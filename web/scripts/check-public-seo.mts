/** Check the HTML that Next actually built. Run after npm run build. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PUBLIC_PAGES, SITE } from "../lib/site.ts";
import { pageLocale } from "../lib/studioRoutes.ts";

const artifact = (file: string) => readFileSync(new URL("../.next/server/app/" + file, import.meta.url), "utf8");
const absolute = (path: string) => new URL(path, SITE.url).href;
const urls = [...artifact("sitemap.xml.body").matchAll(/<url>([\s\S]+?)<\/url>/g)];
const locations = urls.map(([, xml]) => xml.match(/<loc>([^<]+)<\/loc>/)?.[1]);
assert.deepEqual(locations.sort(), PUBLIC_PAGES.map(absolute).sort(), "Unexpected or missing sitemap URL");
const titles = new Set<string>();
const descriptions = new Set<string>();
const links = new Map<string, string[]>();
const attr = (tag: string, key: string) => tag.match(new RegExp('\\s' + key + '="([^"]*)"', 'i'))?.[1];

for (const [, xml] of urls) {
  const url = xml.match(/<loc>([^<]+)<\/loc>/)![1];
  const path = new URL(url).pathname;
  const doc = artifact((path === "/" ? "index" : path.slice(1)) + ".html");
  // Exclude serialized React payloads so hidden copies cannot satisfy a check.
  const html = doc.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  const meta = html.match(/<meta\b[^>]*>/gi) ?? [];
  const get = (key: string) => attr(meta.find(t => (attr(t, "name") ?? attr(t, "property")) === key) ?? "", "content");
  assert.equal(attr(html.match(/<html\b[^>]*>/i)?.[0] ?? "", "lang"), pageLocale(path), path);
  assert.equal(html.match(/<h1\b/gi)?.length, 1, path + " heading");
  const title = html.match(/<title>([^<]+)<\/title>/i)?.[1];
  const description = get("description");
  assert.ok(title && !titles.has(title), path + " missing or duplicate title");
  assert.ok(description && !descriptions.has(description), path + " missing or duplicate description");
  titles.add(title);
  descriptions.add(description);
  assert.doesNotMatch(get("robots") ?? "", /noindex|none/i, path);
  const headLinks = html.match(/<link\b[^>]*>/gi) ?? [];
  const canonical = headLinks.filter(t => attr(t, "rel") === "canonical");
  assert.equal(canonical.length, 1, path);
  assert.equal(absolute(attr(canonical[0], "href") ?? "missing"), url, path);
  assert.equal(absolute(get("og:url") ?? "missing"), url, path);
  assert.ok(get("og:image") && get("twitter:image"), path + " social images");
  const translations = (tags: string[]) => tags.filter(t => attr(t, "hreflang")).map(t =>
    attr(t, "hreflang") + "=" + absolute(attr(t, "href") ?? "missing")).sort();
  assert.deepEqual(translations(headLinks), translations(xml.match(/<xhtml:link\b[^>]*>/g) ?? []), path);
  for (const [, data] of doc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(data);
  links.set(path, (html.match(/<a\b[^>]*>/gi) ?? []).map(a => attr(a, "href") ?? "").filter(h => h.startsWith("/")).map(h => new URL(h, SITE.url).pathname));
}
const reachable = new Set(["/"]);
for (const path of reachable) {
  for (const target of links.get(path) ?? []) if (links.has(target)) reachable.add(target);
}
assert.deepEqual([...reachable].sort(), [...PUBLIC_PAGES].sort(), "Unreachable page");
console.log("Checked sitemap and rendered SEO for " + reachable.size + " public pages.");
