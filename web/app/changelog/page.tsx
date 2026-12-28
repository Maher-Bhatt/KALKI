import Link from "next/link";
import type { Metadata } from "next";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Hero } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/changelog",
  title: "KALKI Release Notes | Windows, macOS & Linux",
  description: "See the KALKI 2.5.1 release preview and current 2.5.0 Windows release notes. Find the public macOS and Linux beta downloads and earlier desktop updates.",
});

const RELEASE_PREVIEW = {
  version: "2.5.1",
  date: "December 28, 2026",
  status: "Release candidate · installers not published",
  items: [
    "Live Copilot better matches common voice requests, handles microphone recovery more clearly and keeps multi-step actions tied to the request that started them.",
    "Bolt and the other companions get more expressive idle, listening and music motion. Notch open, close and activity transitions are clearer, with reduced-motion and low-end settings respected.",
    "Study Mode keeps its offline focus queue. The music library now includes artist-published recordings with bundled source and license credits, and music search gives the words you asked for priority over broad mood matches.",
    "Shield reports checks that actually completed. Unavailable or failed scans stay visible as failures, and saved settings are confirmed before the interface reports success.",
  ],
} as const;

const RELEASES: { version: string; date: string; items: string[] }[] = [
  {
    version: "2.5.0",
    date: "December 26, 2026",
    items: [
      "Explore ten interactive previews after setup or an update. Assign Talk and Live shortcuts, try a feature, or reopen the guide in Help Centre.",
      "Choose your language, theme and voice during setup. New profiles start with Glacier Glass. Switching accounts keeps each person’s name, appearance and setup progress separate.",
      "Try the refreshed Bolt companion and notch controls. New profiles on PCs with 8 GB of memory or less start in Low-End PC Mode.",
      "Start Live Copilot on eligible plans. You control when to share the screen. Pause guided actions or take over with the mouse.",
      "Find saved purchases and PDF receipts in your account. Abandoned checkouts are marked cancelled after 24 hours once payment status is verified.",
    ],
  },
  {
    version: "2.4.6",
    date: "December 16, 2026",
    items: [
      "Enforced a clear sign-in screen on launch when signed out (Google, Microsoft, GitHub, or Email via getkalki.xyz) so fresh installs never bypass authentication or miss their 3-day Ultra trial.",
      "Restored expressive Neural HD speech by default for voice replies, bundled frozen SSL certificates for reliable online Edge Neural TTS, and added hosted cloud TTS fallback ahead of local Windows SAPI.",
      "Unlocked hosted English voice on the Free plan as well (within Free's 15 daily voice turns and raised daily cloud usage allowance) across both getkalki.xyz and the desktop app.",
      "Published validated direct Windows installers (KALKI-2.4.6-win-x64.exe, .msi, SHA256SUMS.txt) on GitHub Releases and submitted the 2.4.6.0 Microsoft Store MSIX update.",
    ],
  },
  {
    version: "2.4.5",
    date: "December 15, 2026",
    items: [
      "Fixed offline Windows SAPI voice reading XML/SSML code aloud on offline alerts such as \"Internet connection lost.\" (fixed SVSFIsXML flag handling and accelerated offline TTS failover).",
      "Hardened Cloud AI standby credential failover, rate-limit cooldown recovery, and large multi-step tool-turn context preservation across both the desktop assistant and hosted API.",
      "Unified the 7-locale website and storefronts (English, Hindi, Spanish, German, French, Japanese, Dutch) with localized Marketplace, Features, Pricing, FAQ, Download, and Windows Notch showcase pages.",
      "Fixed Admin trial user classification so active 3-day Ultra trials never count as Paid or Cancelling, and added automatic live Razorpay Orders/Payments reconciliation for Marketplace purchases and PDF receipts.",
    ],
  },
  {
    version: "2.4.4",
    date: "December 14, 2026",
    items: [
      "Fixed light-theme Dynamic Notch legibility (readable dark labels on light theme glass surfaces like Kyoto Blossom Glass) and unified crisp range sliders across music seek, volume, brightness, and voice settings.",
      "Clamped the What's New and app tour dialogs safely within narrow viewports and upgraded light-theme contrast across sidebar badges, popovers, and borders.",
      "Integrated Marketplace theme, pet, outfit, and bundle purchases across /admin Overview, /admin/payments, /account/invoices, and downloadable View & PDF receipts.",
    ],
  },
  {
    version: "2.4.3",
    date: "December 14, 2026",
    items: [
      "Restored expressive Neural HD (edge-tts) & Hybrid voice synthesis as the default audio pipeline with automatic fallback, keeping emotion/anger prosody and multi-voice support intact.",
      "Simplified Settings > General Appearance back to built-in Palettes & scenes and Wallpaper-Engine My Library (downloaded/synced themes and custom wallpapers), keeping the 71-theme & 26-pet store cleanly on getkalki.xyz/marketplace.",
    ],
  },
  {
    version: "2.4.2",
    date: "December 14, 2026",
    items: [
      "Restored expressive Neural HD voices, emotion controls, and uncapped Savage mode replies across supported languages.",
      "Wallpaper-Engine Live Theme Workshop with 15 free palettes, 71 live animated shader themes, and 26 collectible desktop companions (plus Bolt and plan pets).",
      "Automatic screen-time tracking with 24h activity heatmap and category trends, plus hardened Windows hardware capability and Defender Shield sweep controls.",
      "Reconciled Razorpay Marketplace checkout, offline/bundle entitlement sync, and direct kalki:// theme and pet installation.",
    ],
  },
  {
    version: "2.4.1",
    date: "December 6, 2026",
    items: [
      "Updated on the Microsoft Store (v2.4.1) with Store sign-in handback and signed automatic Windows updates.",
      "Faster local engine startup with lazy telemetry imports, single server boot, and graceful cold-start waiting while Windows scans a fresh install.",
      "Onboarding queues setup answers cleanly if the engine is still warming up, and the sidebar Alerts popover no longer clips behind frosted glass.",
      "Pixel-themed PDF receipts, web receipt pages, and Invoices table matching the Plan & Billing pixel card — with real customer names and plan titles on admin receipts.",
    ],
  },
  {
    version: "2.4",
    date: "December 6, 2026",
    items: [
      "Say “play … on YouTube, Spotify or Apple Music” and KALKI uses that app.",
      "A spoken tour of every page with your pet, for new users (replay it from Settings).",
      "Updates show what's new, a download bar and one notification when they're ready.",
      "A reminder before your plan ends, and if a payment fails.",
      "The website scanner, deep scan and attack-surface brief give a graded report with what to fix first.",
      "The link check catches fake brand names, short links and brand-new domains.",
      "Savage mode swears when you push it. Replies vary more.",
      "The notch and pet recover by themselves if they stop taking clicks, after sleep or a display change.",
      "Signing in from the Microsoft Store version returns you to the app.",
      "Starting a routine that's already on no longer opens everything again.",
      "Smoother notch animations.",
    ],
  },
  {
    version: "2.3",
    date: "December 5, 2026",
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
    date: "December 5, 2026",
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
    date: "December 5, 2026",
    items: [
      "Your plan is now read the same way everywhere in the app: Ultra subscribers no longer see Free or “Get Pro”, and a new plan shows up when you switch back to KALKI.",
      "Shield's link check no longer warns about well-known sites like Instagram or Microsoft because of how they configure their servers.",
      "Safer quarantine: a file is only deleted when you choose delete.",
      "New account pages on getkalki.xyz: your plan, renewal date, payment history with printable receipts, a clear cancel flow, and profile and security settings.",
    ],
  },
  {
    version: "2.0",
    date: "December 4, 2026",
    items: [
      "A new desktop app built around voice, a top-of-screen notch and Bolt the pet.",
      "Hold any key or mouse button to talk; simple PC commands run offline.",
      "Accounts on getkalki.xyz with KALKI Cloud AI and encrypted chat and memory sync across PCs — no API keys needed.",
      "Now playing controls and synced lyrics in the notch, Focus mode with Windows do-not-disturb, a planner, and clipboard history and file shelf in the notch.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Changelog", path: "/changelog" }])} />
      <Hero eyebrow="Changelog" title="What changed in KALKI" intro="Windows is the stable release. macOS and Linux are available for beta testing." />
      <div className="dk-width changelog-list">
        <article className="changelog-item" aria-labelledby="release-preview-heading">
          <header>
            <h2 id="release-preview-heading">v{RELEASE_PREVIEW.version} · Release preview</h2>
            <span>{RELEASE_PREVIEW.date}</span>
          </header>
          <p className="mb-4 text-sm text-neutral-300">{RELEASE_PREVIEW.status}. The Windows download page continues to serve the published v2.5.0 installers until the 2.5.1 packages are released.</p>
          <ul>
            {RELEASE_PREVIEW.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p className="mt-4 text-sm text-neutral-300">The release still needs signed package and clean-install/upgrade checks on Windows hardware. These preview notes describe the local candidate; they are not a claim that the release is available.</p>
        </article>
        <article className="changelog-item">
          <header><h2>v2.5.0 · Public beta</h2><span>December 27, 2026</span></header>
          <ul>
            <li><Link className="text-sun-soft underline" href="/download/macos">macOS</Link> has separate disk images for Apple Silicon and Intel. The beta is ad hoc signed and has no Apple notarization.</li>
            <li><Link className="text-sun-soft underline" href="/download/linux">Linux x64</Link> has a Debian package and a portable AppImage. Startup was tested on Ubuntu 22.04.</li>
            <li>These downloads are separate from Windows updates. Voice, screen sharing and desktop controls need testing on individual devices.</li>
          </ul>
        </article>
        {RELEASES.map((r) => (
          <article key={r.version} className="changelog-item">
            <header>
              <h2>v{r.version}</h2>
              <span>{r.date}</span>
            </header>
            <ul>
              {r.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </article>
        ))}
      </div>
    </main>
  );
}
