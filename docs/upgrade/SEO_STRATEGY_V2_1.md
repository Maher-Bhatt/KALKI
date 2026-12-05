# SEO strategy (v2.1)

## Problem

Searching "Kalki" returns the film and mythology results. The site had one thin page (an account portal) with the title "KALKI Account", no sitemap, no structured data and no product pages. No ranking is guaranteed. The goal is to make it unambiguous to search engines that KALKI at getkalki.xyz is Windows software.

## Done in v2.1 (in code)

- **Titles say what the product is.** "KALKI: AI desktop assistant for Windows | GetKalki", and every page follows "… · KALKI for Windows".
- **Real content pages:** Features, Pricing, Download, Docs, FAQ, Support, About, Changelog. The FAQ and About pages each say once, plainly, that KALKI isn't connected to the film.
- **JSON-LD** on every page: an `Organization` (with alternateName "GetKalki", and a sameAs link to GitHub) and a `SoftwareApplication` (category ProductivityApplication, operatingSystem Windows 10/11, offers, version, download URL).
- `sitemap.xml` (17 public URLs) and `robots.txt` (blocks /api, /account, /admin, /upgrade and the sign-in pages).
- **Per-page canonicals.** /upgrade (used by the app) is canonicalised to /pricing and set to noindex.
- Semantic headings, descriptive link text, and a skip link.

## Owner actions (Google Search Console)

1. Go to <https://search.google.com/search-console> → Add property → **Domain** → `getkalki.xyz`.
2. Add the TXT record it shows at your DNS provider, then click Verify.
3. Sitemaps → submit `https://getkalki.xyz/sitemap.xml`.
4. URL inspection → request indexing for `/`, `/features`, `/pricing` and `/download`.
5. Do the same in Bing Webmaster Tools (you can import from Search Console).

## Keyword strategy (no stuffing)

- **Brand + category:** "KALKI app", "GetKalki", "KALKI desktop assistant", "KALKI for Windows".
- **Category:** "AI assistant for Windows", "voice assistant for Windows PC", "desktop pet for Windows", "Dynamic Island for Windows".
- **Language niche:** "Hindi voice assistant for PC", "Hinglish voice commands Windows".

## Brand consistency

- **GitHub:** repo description "KALKI: AI desktop assistant for Windows · getkalki.xyz", website field set, topics `windows`, `desktop-assistant`, `voice-assistant`.
- **Social profiles:** use the handle and name "GetKalki", link to getkalki.xyz, and use the same one-line description.
- **App metadata:** installer publisher and product name "KALKI", and a description that matches the site.

## Content and backlink opportunities (real ones only)

- Listings: Microsoft Store (the MSIX exists), AlternativeTo, Product Hunt launch, a Show HN post, and Indian dev communities.
- How-to posts that are genuinely useful: "control Windows volume by voice in Hindi", "a Dynamic Island-style notch on Windows".
- Changelog posts for each release.

## Checklist

- [x] Titles and descriptions · [x] canonicals · [x] sitemap and robots · [x] JSON-LD · [x] content pages
- [ ] Search Console and Bing verified (owner) · [ ] OG image (1200×630) · [ ] Store listing · [ ] GitHub repo description
