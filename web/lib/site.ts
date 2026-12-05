/**
 * One place for the public site's names, links and descriptions, so the header, footer, page
 * metadata, sitemap and structured data never disagree.
 *
 * Brand note (SEO): "Kalki" alone is crowded by a film, so every title and description says what
 * KALKI is: a Windows desktop AI assistant. Never keyword-stuff; describe what it actually does.
 */
export const SITE = {
  name: "KALKI",
  url: "https://www.getkalki.xyz",
  tagline: "The AI assistant that lives on your Windows desktop",
  description:
    "KALKI is a desktop AI assistant for Windows 10 and 11: a voice assistant you hold-to-talk to, a notch with your music, timers and quick toggles, Bolt the desktop pet, a planner, screen time and Shield security checks. Free on your PC, with Pro and Ultra for more cloud AI.",
  version: "2.1",
  downloadUrl: "https://github.com/Maher-Bhatt/KALKI/releases/latest",
  repoUrl: "https://github.com/Maher-Bhatt/KALKI",
  os: "Windows 10, Windows 11",
} as const;

export const NAV = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
  { href: "/support", label: "Support" },
] as const;

export const FOOTER = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
      { href: "/download", label: "Download" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/docs", label: "Getting started" },
      { href: "/faq", label: "FAQ" },
      { href: "/support", label: "Support" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/account", label: "Your account" },
      { href: "https://github.com/Maher-Bhatt/KALKI", label: "GitHub" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
      { href: "/refunds", label: "Cancellation & refunds" },
      { href: "/subscription-terms", label: "Subscription terms" },
      { href: "/acceptable-use", label: "Acceptable use" },
      { href: "/cookies", label: "Cookies" },
      { href: "/delivery", label: "Delivery" },
    ],
  },
] as const;

/** Every public page, for the sitemap. */
export const PUBLIC_PAGES = [
  "/", "/features", "/pricing", "/download", "/docs", "/faq", "/support", "/about", "/changelog",
  "/contact", "/terms", "/privacy", "/refunds", "/subscription-terms", "/acceptable-use", "/cookies", "/delivery",
] as const;
