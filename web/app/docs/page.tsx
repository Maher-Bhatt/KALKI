import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Hero, Prose } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/docs",
  title: "Getting started",
  description: "How to install KALKI on Windows, sign in, set your talk key, use voice commands, screen vision, the notch, themes, Shield, and manage your plan.",
});

const TOC = [
  ["install", "Install and sign in"],
  ["voice", "Talking to KALKI"],
  ["commands", "Commands to try"],
  ["vision", "Screen Vision (Pro & Ultra)"],
  ["live-copilot", "Live Copilot"],
  ["notch", "The notch"],
  ["bolt", "Pets & live themes"],
  ["planner", "Planner, focus and routines"],
  ["shield", "Shield"],
  ["privacy", "Privacy controls"],
  ["plan", "Your plan"],
  ["trouble", "Troubleshooting"],
] as const;

export default function DocsPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Docs", path: "/docs" }])} />
      <Hero eyebrow="Docs" title="Getting started with KALKI" intro="Everything you need for the first day. For anything not covered here, see the FAQ or write to us from the support page." />
      <div className="dk-width guide">
      <nav aria-label="On this page">
        {TOC.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-white/[0.08] px-3 py-1 text-[13px] text-neutral-400 hover:border-white/25 hover:text-white">{label}</a>
        ))}
      </nav>
      <Prose>
        <h2 id="install">Install and sign in</h2>
        <p>For beta instructions, choose <Link href="/download/macos">KALKI for macOS</Link> or <Link href="/download/linux">KALKI for Linux</Link>. The steps below cover the stable Windows version.</p>
        <p>Install KALKI from the Microsoft Store or the Windows installer on the <Link href="/download">download page</Link>. (The Store package updates automatically and has no SmartScreen prompt; if downloading directly from GitHub, run the `.exe` installer rather than opening raw unsigned `.msix` packages directly.)</p>
        <p>When KALKI launches, sign in with Google, Microsoft, GitHub or email. Your browser opens to finish signing in and sends you straight back to the app (`kalki://`). New accounts automatically receive a one-time <strong>3-day Ultra trial</strong>, and the first 100 paid subscribers unlock a Founders Circle call with the creator.</p>
        <p>On first launch, Bolt walks you through setup: what to call you, a personality (buddy, savage or calm), your language, and your talk key. Returning accounts skip setup and restore their saved settings.</p>

        <h2 id="voice">Talking to KALKI</h2>
        <p>Hold your talk key, speak, and let go. You can change the key in Settings → Voice. Short PC commands run offline immediately; deeper questions go to KALKI Cloud and replies are spoken back in expressive Neural HD or hosted English voice — even on the <strong>Free plan</strong> (within your 15 daily voice turns).</p>
        <p>KALKI understands English, Hinglish and Hindi, with native voice support across English, Hindi, Spanish, French, German, Japanese, and Dutch.</p>

        <h2 id="commands">Commands to try</h2>
        <ul>
          <li>&ldquo;volume 40&rdquo;, &ldquo;mute&rdquo;, &ldquo;brightness up&rdquo;</li>
          <li>&ldquo;open Spotify&rdquo;, &ldquo;close Chrome&rdquo;, &ldquo;play some lo-fi on Apple Music&rdquo;, &ldquo;next song&rdquo;</li>
          <li>&ldquo;set a timer for 10 minutes&rdquo;, &ldquo;note: call the bank tomorrow&rdquo;</li>
          <li>&ldquo;start focus mode&rdquo;, &ldquo;plan my day&rdquo;</li>
          <li>&ldquo;what&apos;s on my screen?&rdquo;, &ldquo;research the best budget monitors&rdquo;</li>
          <li>&ldquo;more&rdquo; / &ldquo;a little more&rdquo; right after volume, brightness or scroll commands</li>
          <li>&ldquo;undo&rdquo; after a change you didn&apos;t mean</li>
          <li>&ldquo;shut down&rdquo; (then &ldquo;yes&rdquo;, or &ldquo;cancel the shutdown&rdquo; during the countdown)</li>
          <li>Hinglish: &ldquo;awaaz 40 kar do&rdquo;, &ldquo;brightness badhao&rdquo;, &ldquo;focus mode chalu karo&rdquo;</li>
        </ul>

        <h2 id="vision">Screen Vision (Pro &amp; Ultra)</h2>
        <p>On Pro and Ultra (or during your 3-day Ultra trial), ask &ldquo;what&apos;s on my screen?&rdquo; and KALKI looks once to answer what is visible, logs the check locally in Activities, and discards the image.</p>

        <h2 id="live-copilot">Live Copilot</h2>
        <p>For ongoing help, open Live Copilot from Home on Pro or Ultra. Close sensitive windows before starting. Use Stop sharing to hide your screen, or Stop Live to end the session. See <Link href="/live-copilot">how to use Live Copilot on Windows</Link> for a walkthrough.</p>

        <h2 id="notch">The notch</h2>
        <p>Hover over the pill at the top of your screen to open it. You&apos;ll find what&apos;s playing (with synced lyrics and per-app volume), timers, quick toggles, clipboard history and the file shelf. Drop files onto it to keep them, or drag them out to use them. It hides automatically during fullscreen games and videos.</p>

        <h2 id="bolt">Pets &amp; live themes</h2>
        <p>Drag Bolt anywhere on your desktop or drop him on the notch to dock him. He dances when music plays and naps after a couple of idle minutes. All 15 built-in colour palettes are free, and you can install 71 live shader themes and 26 collectible companions from the <Link href="/marketplace">Marketplace</Link> directly into Settings → General.</p>

        <h2 id="planner">Planner, focus and routines</h2>
        <p>Open Planner in the sidebar to add tasks and see your day. Focus mode turns on Windows do-not-disturb for the session. Routines chain actions together and run on a schedule or by voice.</p>

        <h2 id="shield">Shield</h2>
        <p>Open System &amp; Security to run a Microsoft Defender sweep, check a suspicious link, see what the clipboard guard caught, and manage quarantined files. A link KALKI couldn&apos;t reach is shown as &ldquo;Couldn&apos;t check&rdquo;, not as dangerous.</p>

        <h2 id="privacy">Privacy controls</h2>
        <p>Settings lets you turn sync off, clear history, exclude apps or clear automatic Screen Time tracking in Analytics, and review every screen capture in Activities. Memory shows everything KALKI remembers, and you can edit or delete any of it. The <Link href="/privacy">privacy policy</Link> explains what leaves your PC.</p>

        <h2 id="plan">Your plan</h2>
        <p>The Plan page in the app shows your plan, today&apos;s usage and when it renews. Free accounts include hosted English voice, 30 AI messages and 15 voice turns every day. To subscribe, download receipts or cancel, use <Link href="/account/billing">Account → Plan &amp; billing</Link> on this site. The app picks up changes when you switch back to it.</p>

        <h2 id="trouble">Troubleshooting</h2>
        <ul>
          <li><strong>KALKI doesn&apos;t hear me:</strong> check the microphone in Settings → Voice and Windows&apos; microphone privacy settings.</li>
          <li><strong>Offline / robotic voice:</strong> confirm you are signed in and Settings → Voice → TTS Engine is set to Neural HD (`edge`), not Windows SAPI.</li>
          <li><strong>&ldquo;Service stopped&rdquo; in the sidebar:</strong> use the Fix button next to it, or restart KALKI from the tray icon.</li>
          <li><strong>Daily limit reached:</strong> offline PC commands keep working; cloud limits reset at midnight UTC.</li>
          <li><strong>Still stuck:</strong> Help Centre → Report a bug sends diagnostic details with keys and passwords scrubbed out.</li>
        </ul>
      </Prose>
      </div>
    </main>
  );
}
