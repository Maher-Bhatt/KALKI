import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Hero, Prose } from "../SiteUI";
import { TourButton } from "../fx/Reel";
import { BookDownload, GuidedTour } from "../ProductBook";

export const metadata: Metadata = pageMetadata({
  path: "/docs",
  title: "Getting started",
  description: "Try the KALKI product tour or download the illustrated PDF. Set up Windows voice controls, the desktop notch, focus timers and Live Copilot.",
});

const TOC = [
  ["install", "Install and sign in"],
  ["voice", "Talking to KALKI"],
  ["commands", "Commands to try"],
  ["vision", "Screen Vision (Pro & Ultra)"],
  ["live-copilot", "Live Copilot"],
  ["notch", "The notch"],
  ["music", "Music and Study Mode"],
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
      <Hero eyebrow="Docs" title="Getting started with KALKI" intro="Follow the tour here or keep the illustrated Product Book. Explore 14 chapters in the 80-page English edition, then try the exercises and print the separate setup worksheet.">
        <TourButton />
        <BookDownload primary />
        <a className="dk-try" href="#tour">Start the product tour ↓</a>
      </Hero>
      <GuidedTour />
      <div className="dk-width guide">
      <nav aria-label="On this page">
        {TOC.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-white/[0.08] px-3 py-1 text-[13px] text-neutral-400 hover:border-white/25 hover:text-white">{label}</a>
        ))}
      </nav>
      <Prose>
        <h2 id="install">Install and sign in</h2>
        <p>For beta instructions, choose <Link href="/download/macos">KALKI for macOS</Link> or <Link href="/download/linux">KALKI for Linux</Link>. The steps below cover the stable Windows version.</p>
        <p>Choose the Microsoft Store on the <Link href="/download">download page</Link> for a signed installation and Store updates. For a direct Windows install, pick EXE for a personal PC or MSI for a managed installation. Both files are unsigned. <a href="https://github.com/Maher-Bhatt/kalki-releases/blob/main/INSTALL.md">Check the SHA-256 value</a> for your file before opening it.</p>
        <p>When KALKI launches, sign in with Google, Microsoft, GitHub or email. Your browser opens to finish signing in and sends you straight back to the app via <code>kalki://</code>. New accounts automatically receive a one-time <strong>3-day Ultra trial</strong>, and the first 100 paid subscribers unlock a Founders Circle call with the creator.</p>
        <p>Follow Bolt’s setup to choose your name, language, theme, voice, talk key and microphone. Allow microphone access when prompted. Returning accounts restore their own preferences. Reopen <strong>What’s New</strong> from Help Centre for a tour after an update.</p>

        <h2 id="voice">Talking to KALKI</h2>
        <p>Hold your talk key, say “Open File Explorer” and release it. Change the shortcut or microphone in Settings → Voice. Many PC actions run locally. Transcription and voice replies can use online services depending on your settings. The Free plan includes hosted English voice within its daily allowance.</p>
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
        <p>On Pro and Ultra (or during your 3-day Ultra trial), ask &ldquo;what&apos;s on my screen?&rdquo; and KALKI sends one screenshot for cloud analysis and logs the check in Activities. Hide private information first.</p>

        <h2 id="live-copilot">Live Copilot</h2>
        <p>For follow-up questions and hands-free actions, select Live Copilot on Home with Pro or Ultra. Close sensitive windows first. Live uses your microphone and can share your primary screen with the cloud. It can open apps, click controls, type and send a requested message without another prompt. Use Stop sharing to hide your screen, or Stop Live to end the session. See <Link href="/live-copilot">how to use Live Copilot on Windows</Link> for a walkthrough.</p>

        <h2 id="notch">The notch</h2>
        <p>Hover over the pill at the top of your screen to open it. You&apos;ll find what&apos;s playing (with synced lyrics and per-app volume), timers, quick toggles, clipboard history and the file shelf. Drop files onto it to keep them, or drag them out to use them. In notch settings, choose Always, Only on hover or Off. If the notch stays open, check whether it is pinned or an input field still has focus.</p>

        <h2 id="music">Music and Study Mode</h2>
        <p>Ask for “play lo-fi” or name a player, such as “play lo-fi on Spotify”. The built-in library has 17 offline recordings. Study Mode starts a timer and shuffles six tracks at lower volume. Control playback from Music or the notch. External players may need a separate account and internet connection.</p>

        <h2 id="bolt">Pets &amp; live themes</h2>
        <p>Drag Bolt anywhere on your desktop or drop him on the notch to dock him. He dances when music plays and naps after a couple of idle minutes. All 15 built-in colour palettes are free, and you can install 71 live shader themes and 26 collectible companions from the <Link href="/marketplace">Marketplace</Link> directly into Settings → General.</p>

        <h2 id="planner">Planner, focus and routines</h2>
        <p>Open Planner in the sidebar to add tasks and see your day. Focus mode turns on Windows do-not-disturb for the session. Routines chain actions together and run on a schedule or by voice.</p>

        <h2 id="shield">Shield</h2>
        <p>Open System &amp; Security to run a Microsoft Defender sweep, check a suspicious link, see what the clipboard guard caught, and manage quarantined files. Review the number of checks that completed. An unavailable monitor or a failed scan leaves that check unresolved. Retry when the service is available.</p>

        <h2 id="privacy">Privacy controls</h2>
        <p>Settings lets you turn sync off, clear history, exclude apps or clear automatic Screen Time tracking in Analytics, and review every screen capture in Activities. Memory shows everything KALKI remembers, and you can edit or delete any of it. The <Link href="/privacy">privacy policy</Link> explains what leaves your PC.</p>

        <h2 id="plan">Your plan</h2>
        <p>The Plan page in the app shows your plan, today&apos;s usage and when it renews. Free accounts include hosted English voice, 30 AI messages and 15 voice turns every day. To subscribe, download receipts or cancel, use <Link href="/account/billing">Account → Plan &amp; billing</Link> on this site. The app picks up changes when you switch back to it.</p>

        <h2 id="trouble">Troubleshooting</h2>
        <ul>
          <li><strong>KALKI doesn&apos;t hear me:</strong> open Windows microphone privacy settings. Enable microphone access and allow desktop apps. Return to Settings → Voice and select the default input if your headset disconnected.</li>
          <li><strong>Offline / robotic voice:</strong> confirm you are signed in and Settings → Voice → TTS Engine is set to Neural HD. If the online voice is unavailable, you may hear the local fallback.</li>
          <li><strong>&ldquo;Service stopped&rdquo; in the sidebar:</strong> use the Fix button next to it, or restart KALKI from the tray icon.</li>
          <li><strong>Daily limit reached:</strong> offline PC commands keep working; cloud limits reset at midnight UTC.</li>
          <li><strong>Still stuck:</strong> use Help Centre → Report a bug or <Link href="/support">contact support</Link>. Include the version and installer type. Remove private details before sending.</li>
        </ul>
      </Prose>
      </div>
    </main>
  );
}
