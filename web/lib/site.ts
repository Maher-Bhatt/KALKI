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
    "Get KALKI for Windows in English, Hindi, Spanish, French, German, Japanese or Dutch, plus Hinglish. Try the desktop assistant beta for Mac or Linux.",
  version: "2.5.1",
  downloadUrl: "/download/windows",
  /** KALKI's Microsoft Store listing (product 9P6HJPQZBGFQ). NEXT_PUBLIC_KALKI_STORE_URL overrides it. */
  storeUrl: (process.env.NEXT_PUBLIC_KALKI_STORE_URL || "https://apps.microsoft.com/detail/9P6HJPQZBGFQ").trim(),
  repoUrl: "https://github.com/Maher-Bhatt/kalki-releases",
  os: "Windows 10, Windows 11",
} as const;

export type SocialKey = "github" | "x" | "instagram" | "youtube" | "discord";

/**
 * Community & social links rendered in the footer.
 * Entries with an empty `href` stay hidden until their real URL is added.
 */
export const SOCIAL_LINKS: readonly { key: SocialKey; label: string; href: string }[] = [
  { key: "github", label: "GitHub", href: SITE.repoUrl },
  // TODO: Add verified X (Twitter) profile URL (e.g. "https://x.com/...")
  { key: "x", label: "X", href: "" },
  // TODO: Add verified Instagram profile URL (e.g. "https://instagram.com/...")
  { key: "instagram", label: "Instagram", href: "" },
  // TODO: Add verified YouTube channel URL (e.g. "https://youtube.com/@...")
  { key: "youtube", label: "YouTube", href: "" },
  // TODO: Add verified Discord community invite URL (e.g. "https://discord.gg/...")
  { key: "discord", label: "Discord", href: "" },
];

export const NAV = [
  { href: "/features", label: "Features" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
  { href: "/support", label: "Support" },
] as const;

export const FOOTER = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/ai-voice-assistant", label: "AI Voice Assistant" },
      { href: "/windows-notch", label: "Windows Notch" },
      { href: "/hindi-voice-assistant", label: "Hindi & Hinglish" },
      { href: "/desktop-pets", label: "Desktop Pets" },
      { href: "/themes", label: "Themes" },
      { href: "/marketplace", label: "Marketplace" },
      { href: "/pricing", label: "Pricing" },
      { href: "/download", label: "Download" },
      ...(SITE.storeUrl ? [{ href: SITE.storeUrl, label: "Microsoft Store" }] : []),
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
  "/", "/hi", "/es", "/de", "/fr", "/ja", "/nl",
  "/features", "/live-copilot", "/ai-voice-assistant", "/windows-notch", "/hindi-voice-assistant", "/desktop-pets",
  "/hi/features", "/es/features", "/de/features", "/fr/features", "/ja/features", "/nl/features",
  "/hi/pricing", "/es/pricing", "/de/pricing", "/fr/pricing", "/ja/pricing", "/nl/pricing",
  "/hi/faq", "/es/faq", "/de/faq", "/fr/faq", "/ja/faq", "/nl/faq",
  "/hi/download", "/es/download", "/de/download", "/fr/download", "/ja/download", "/nl/download",
  "/hi/marketplace", "/es/marketplace", "/de/marketplace", "/fr/marketplace", "/ja/marketplace", "/nl/marketplace",
  "/themes", "/marketplace", "/pricing", "/download", "/download/macos", "/download/linux", "/docs", "/faq", "/support", "/about", "/changelog",
  "/contact", "/terms", "/privacy", "/refunds", "/subscription-terms", "/acceptable-use", "/cookies", "/delivery",
] as const;

export type SitePlan = "free" | "pro" | "ultra";
export const PLAN_LABEL: Record<SitePlan, string> = { free: "Free", pro: "Pro", ultra: "Ultra" };

/**
 * The live scenes, as the app defines them (`desktop/src/shared/theme.ts` SCENES). The art in
 * `public/art/scenes` is exported from the app's own drawings (marketing/website-2.2). Keep the
 * names and plans in step with the app: `tests/site.test.ts` checks them.
 */
export const SCENES: readonly { id: string; name: string; plan: SitePlan; blurb: string; accent: string }[] = [
  { id: "campfire", name: "Campfire Night", plan: "free", blurb: "Pixel-art night, a full moon and a crackling fire.", accent: "#f59e42" },
  { id: "pookie", name: "Pookie Pink", plan: "pro", blurb: "Candy-pink sky, drifting clouds, floating hearts and sparkles.", accent: "#ff6fb5" },
  { id: "synthwave", name: "Neon Drive", plan: "pro", blurb: "A striped sun setting over an endless neon grid.", accent: "#ff4fd8" },
  { id: "rain", name: "Midnight Rain", plan: "pro", blurb: "Soft diagonal rainfall and glowing city reflections.", accent: "#38bdf8" },
  { id: "golden", name: "Amber Horizon", plan: "pro", blurb: "Warm sunset haze over misty hills and drifting fireflies.", accent: "#fbbf24" },
  { id: "aurora", name: "Northern Lights", plan: "ultra", blurb: "Aurora ribbons drifting over snowy peaks.", accent: "#5eead4" },
  { id: "space", name: "Deep Space", plan: "ultra", blurb: "Nebula clouds, a ringed planet and shooting stars.", accent: "#a78bfa" },
  { id: "sakura", name: "Sakura Dusk", plan: "ultra", blurb: "Pink dusk, a quiet mountain and falling petals.", accent: "#ff8fab" },
  { id: "ocean", name: "Bioluminescent Sea", plan: "ultra", blurb: "Deep abyssal currents lit by drifting sea-glow.", accent: "#2dd4bf" },
  { id: "matrix", name: "Cyber Matrix", plan: "ultra", blurb: "Cascading emerald code streams over obsidian circuitry.", accent: "#22c55e" },
  { id: "volcano", name: "Obsidian Forge", plan: "ultra", blurb: "Pulsing magma fissures and rising volcanic sparks.", accent: "#ff5a5f" },
  { id: "blizzard", name: "Frost Cabin", plan: "ultra", blurb: "Moonlit snow drifts, frosted pines and a warm window.", accent: "#7dd3fc" },
];

/** The desktop pets (`desktop/src/shared/pets.ts`), with the pose each one is pictured in. */
export const PETS: readonly { id: string; name: string; plan: SitePlan; pose: string; blurb: string }[] = [
  { id: "bolt", name: "Bolt", plan: "free", pose: "wave", blurb: "The desk robot who started it all." },
  { id: "cat", name: "Cat", plan: "pro", pose: "happy", blurb: "A tabby with opinions." },
  { id: "dog", name: "Dog", plan: "pro", pose: "celebrate", blurb: "A floppy-eared pup, always pleased to see you." },
  { id: "fox", name: "Fox", plan: "ultra", pose: "dance", blurb: "Quick, curious and very proud of its tail." },
  { id: "bunny", name: "Bunny", plan: "ultra", pose: "laugh", blurb: "Soft, bouncy and all ears." },
  { id: "panda", name: "Panda", plan: "ultra", pose: "idle", blurb: "Calm, round and very good at sitting." },
];

/** What each plan unlocks in the app's look and company (`desktop/src/shared/theme.ts`, `pets.ts`). */
export const PLAN_LOOKS: Record<SitePlan, { palettes: number; scenes: number; pets: number }> = {
  free: { palettes: 15, scenes: 1, pets: 1 },
  pro: { palettes: 15, scenes: 5, pets: 3 },
  ultra: { palettes: 15, scenes: 12, pets: 6 },
};

/** The display price of each plan, as the app's Plan page shows it (`PlanPage.tsx`). */
export const PLAN_PRICE: Record<SitePlan, { inr: string; usd: string }> = {
  free: { inr: "₹0", usd: "$0" },
  pro: { inr: "₹299", usd: "$6.99" },
  ultra: { inr: "₹799", usd: "$24.99" },
};
