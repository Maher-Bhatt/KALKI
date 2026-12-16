import type { Metadata } from "next";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Hero } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/changelog",
  title: "Changelog",
  description: "What's new in each version of the KALKI desktop assistant for Windows.",
});

const RELEASES: { version: string; date: string; items: string[] }[] = [
  {
    version: "2.5.0",
    date: "December 2026",
    items: [
      "Added opt-in KALKI Live Copilot powered by Gemini 3.8 Live with ephemeral single-use token provisioning on Pro/Ultra, barge-in cancellation, context window compression, and seamless session resumption.",
      "Rebuilt Windows Screen Intelligence natively: in-process COM UI Automation tree mapping, multi-anchor Show Numbers badges (1–48), multi-locale Windows WinRT OCR for both light and dark UIs, and zero-LLM local follow-ups ('more', 'a little more') for scrolling, volume, and brightness.",
      "Added ControlGuard safety verification before automated clicks (fullscreen/window drift checks, physical mouse movement/hotkey takeover pauses, click suppression, and explicit Approvals queue integration).",
      "Launched transactional PDF payment receipts and invoices by email, HMAC-signed 1-click RFC 8058 unsubscribe preferences, an Admin email campaign console, and a 3-day in-app desktop review milestone.",
      "Hardened Windows Electron packaging with stripped non-Windows native prebuilds and locked Electron security fuses.",
    ],
  },
  {
    version: "2.4.5",
    date: "December 2026",
    items: [
      "Fixed offline Windows SAPI voice reading XML/SSML code aloud on offline alerts such as \"Internet connection lost.\" (fixed SVSFIsXML flag handling and accelerated offline TTS failover).",
      "Hardened Cloud AI standby credential failover, rate-limit cooldown recovery, and large multi-step tool-turn context preservation across both the desktop assistant and hosted API.",
      "Unified the 7-locale website and storefronts (English, Hindi, Spanish, German, French, Japanese, Dutch) with localized Marketplace, Features, Pricing, FAQ, Download, and Windows Notch showcase pages.",
      "Fixed Admin trial user classification so active 3-day Ultra trials never count as Paid or Cancelling, and added automatic live Razorpay Orders/Payments reconciliation for Marketplace purchases and PDF receipts.",
    ],
  },
  {
    version: "2.4.4",
    date: "December 2026",
    items: [
      "Fixed light-theme Dynamic Notch legibility (readable dark labels on light theme glass surfaces like Kyoto Blossom Glass) and unified crisp range sliders across music seek, volume, brightness, and voice settings.",
      "Clamped the What's New and app tour dialogs safely within narrow viewports and upgraded light-theme contrast across sidebar badges, popovers, and borders.",
      "Integrated Marketplace theme, pet, outfit, and bundle purchases across /admin Overview, /admin/payments, /account/invoices, and downloadable View & PDF receipts.",
    ],
  },
  {
    version: "2.4.3",
    date: "December 2026",
    items: [
      "Restored expressive Neural HD (edge-tts) & Hybrid voice synthesis as the default audio pipeline with automatic fallback, keeping emotion/anger prosody and multi-voice support intact.",
      "Simplified Settings > General Appearance back to built-in Palettes & scenes and Wallpaper-Engine My Library (downloaded/synced themes and custom wallpapers), keeping the 71-theme & 26-pet store cleanly on getkalki.xyz/marketplace.",
    ],
  },
  {
    version: "2.4.2",
    date: "December 2026",
    items: [
      "Restored expressive Neural HD voices, emotion controls, and uncapped Savage mode replies across supported languages.",
      "Wallpaper-Engine Live Theme Workshop with 15 free palettes, 71 live animated shader themes, and 26 collectible desktop companions (plus Bolt and plan pets).",
      "Automatic screen-time tracking with 24h activity heatmap and category trends, plus hardened Windows hardware capability and Defender Shield sweep controls.",
      "Reconciled Razorpay Marketplace checkout, offline/bundle entitlement sync, and direct kalki:// theme and pet installation.",
    ],
  },
  {
    version: "2.4.1",
    date: "December 2026",
    items: [
      "Updated on the Microsoft Store (v2.4.1) with Store sign-in handback and signed automatic Windows updates.",
      "Faster local engine startup with lazy telemetry imports, single server boot, and graceful cold-start waiting while Windows scans a fresh install.",
      "Onboarding queues setup answers cleanly if the engine is still warming up, and the sidebar Alerts popover no longer clips behind frosted glass.",
      "Pixel-themed PDF receipts, web receipt pages, and Invoices table matching the Plan & Billing pixel card — with real customer names and plan titles on admin receipts.",
    ],
  },
  {
    version: "2.4",
    date: "December 2026",
    items: [
      "Say “play … on YouTube, Spotify or Apple Music” and KALKI uses that app.",
      "A spoken tour of every page with your pet, for new users (replay it from Settings).",
      "Updates show what's new, a download bar and one notification when they're ready.",
      "A reminder before your plan ends, and if a payment fails.",
      "The website scanner, deep scan and attack-surface brief give a graded report with what to fix first.",
      "The link check catches fake brand names, short links and brand-new domains.",
      "Savage mode swears when you push it. Replies vary more.",
      "The notch and pet recover by themselves if they stop taking clicks, and notch buttons work while it opens.",
      "Signing in from the Microsoft Store version returns you to the app.",
      "Starting a routine that's already on no longer opens everything again.",
      "Smoother notch animations.",
    ],
  },
  {
    version: "2.3",
    date: "December 2026",
    items: [
      "Pets get outfits: a hoodie in seven colours, goggles, a watch and sneakers, set per pet in Settings > Companion.",
      "Pulling a pet out of the notch works again.",
      "Northern Lights, Deep Space and Sakura Dusk redrawn in detail, with a soft cinematic finish on every scene.",
      "A new theme picker with live previews of every scene and palette.",
      "With a scene on, the notch shows it behind frosted tiles.",
      "A new Invoices page on your account: a numbered receipt for every payment, as a PDF.",
      "KALKI is on the Microsoft Store.",
    ],
  },
  {
    version: "2.2",
    date: "December 2026",
    items: [
      "Faster speech: KALKI gets its voice ready while you're still talking, so spoken replies start sooner, and every sentence is spoken.",
      "Themes for every plan: Free now includes the Campfire Night scene and the Graphite and Rose Quartz palettes.",
      "A new Pookie Pink scene, and seven scenes redrawn.",
      "The notch follows your palette, accent and scene, and always shows the song that's playing.",
      "The Plan page shows your subscription: months paid, total paid, start date, current period, next billing date and every payment.",
      "KALKI no longer fails to start on PCs with Smart App Control on.",
    ],
  },
  {
    version: "2.1",
    date: "December 2026",
    items: [
      "Your plan is now read the same way everywhere in the app: Ultra subscribers no longer see Free or “Get Pro”, and a new plan shows up when you switch back to KALKI.",
      "Shield's link check no longer warns about well-known sites like Instagram or Microsoft because of how they configure their servers. It still flags insecure, lookalike and badly certified links, and says “Couldn't check” when a site can't be reached.",
      "Safer quarantine: a file is only deleted when you choose delete.",
      "New account pages on getkalki.xyz: your plan, renewal date, payment history with printable receipts, a clear cancel flow, and profile and security settings.",
      "A new website with features, pricing, docs, FAQ and support pages, plus subscription, acceptable use and cookie policies.",
    ],
  },
  {
    version: "2.0",
    date: "December 2026",
    items: [
      "Free, Pro and Ultra plans with Razorpay payments.",
      "A compact notch with app scenes, fullscreen auto-hide, clipboard history, a file shelf and quick toggles.",
      "Music: beat-synced Bolt and notch, synced lyrics and liked-song playlists.",
      "Real power control (shut down, restart, sleep, lock) with a cancellable countdown, and Undo.",
      "Voice commands in English, Hinglish and Hindi.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Changelog", path: "/changelog" }])} />
      <Hero world="launch" eyebrow="Changelog" title="What’s new in KALKI" intro="Find the latest Windows fixes and see what changed in earlier versions.">
        <a className="dk-primary" href="/download">Get KALKI {RELEASES[0].version} ↓</a>
      </Hero>
      <div className="dk-width release-list">
        {RELEASES.map((r) => (
          <section id={"v"+r.version} key={r.version} className="border-t border-white/[0.08] py-10">
            <h2 className="text-xl font-semibold text-white">KALKI {r.version}</h2>
            <p className="mt-1 text-sm text-neutral-500">{r.date}</p>
            <ul className="mt-5 list-disc space-y-2.5 pl-5 text-[15px] leading-relaxed text-neutral-300 marker:text-neutral-600">
              {r.items.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
