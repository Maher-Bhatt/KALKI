import type { Metadata } from "next";
import Link from "next/link";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Hero, Prose } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/docs",
  title: "Getting started",
  description: "How to install KALKI on Windows, sign in, set your talk key, use voice commands, the notch, Bolt, Planner and Shield, and manage your plan.",
});

const TOC = [
  ["install", "Install and sign in"],
  ["voice", "Talking to KALKI"],
  ["commands", "Commands to try"],
  ["notch", "The notch"],
  ["bolt", "Bolt"],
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
      <nav aria-label="On this page" className="mx-auto mb-6 flex w-full max-w-3xl flex-wrap gap-2 px-6">
        {TOC.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-white/[0.08] px-3 py-1 text-[13px] text-neutral-400 hover:border-white/25 hover:text-white">{label}</a>
        ))}
      </nav>
      <Prose>
        <h2 id="install">Install and sign in</h2>
        <p>Download KALKI from the <Link href="/download">download page</Link> and run the installer. When KALKI opens, sign in with Google, Microsoft, GitHub or email. The browser opens to finish signing in, then sends you back to the app.</p>
        <p>On a new account, Bolt walks you through setup: what to call you, a personality (buddy, savage or calm), how long replies should be, and your talk key. Returning accounts skip setup and get their settings back.</p>

        <h2 id="voice">Talking to KALKI</h2>
        <p>Hold your talk key, speak, and let go. You can change the key in Settings. Short commands run on your PC immediately; anything that needs thinking goes to KALKI Cloud and the answer is spoken back.</p>
        <p>KALKI understands English, Hinglish and Hindi. To change the language KALKI listens for, go to Settings → Voice.</p>

        <h2 id="commands">Commands to try</h2>
        <ul>
          <li>&ldquo;volume 40&rdquo;, &ldquo;mute&rdquo;, &ldquo;brightness up&rdquo;</li>
          <li>&ldquo;open Spotify&rdquo;, &ldquo;close Chrome&rdquo;, &ldquo;play some lo-fi&rdquo;, &ldquo;next song&rdquo;</li>
          <li>&ldquo;set a timer for 10 minutes&rdquo;, &ldquo;note: call the bank tomorrow&rdquo;</li>
          <li>&ldquo;start focus mode&rdquo;, &ldquo;plan my day&rdquo;</li>
          <li>&ldquo;what&apos;s on my screen?&rdquo;, &ldquo;research the best budget monitors&rdquo;</li>
          <li>&ldquo;undo&rdquo; after a change you didn&apos;t mean</li>
          <li>&ldquo;shut down&rdquo; (then &ldquo;yes&rdquo;, or &ldquo;cancel the shutdown&rdquo; during the countdown)</li>
          <li>Hinglish: &ldquo;awaaz 40 kar do&rdquo;, &ldquo;brightness badhao&rdquo;, &ldquo;focus mode chalu karo&rdquo;</li>
        </ul>

        <h2 id="notch">The notch</h2>
        <p>Hover over the pill at the top of your screen to open it. You&apos;ll find what&apos;s playing, timers, quick toggles, clipboard history and the file shelf. Drop files onto it to keep them, drag them out to use them. It hides while an app is fullscreen; you can turn that off in Settings.</p>

        <h2 id="bolt">Bolt</h2>
        <p>Drag Bolt anywhere on your desktop or drop him on the notch to dock him. He dances when music plays and naps after a couple of idle minutes. You can hide him in Settings.</p>

        <h2 id="planner">Planner, focus and routines</h2>
        <p>Open Planner in the sidebar to add tasks and see your day. Focus mode turns on Windows do-not-disturb for the session. Routines chain actions together and can run on a schedule.</p>

        <h2 id="shield">Shield</h2>
        <p>Open System &amp; Security. From there you can run a Defender scan, check a link, see what the clipboard guard caught, and manage quarantined files. A link KALKI couldn&apos;t reach is shown as &ldquo;Couldn&apos;t check&rdquo;, not as dangerous.</p>

        <h2 id="privacy">Privacy controls</h2>
        <p>Settings lets you turn sync off, clear history, and see every screen capture in Activities. Memory shows everything KALKI remembers, and you can edit or delete any of it. The <Link href="/privacy">privacy policy</Link> explains what leaves your PC.</p>

        <h2 id="plan">Your plan</h2>
        <p>The Plan page in the app shows your plan, today&apos;s usage and when it renews. To subscribe, change or cancel, use <Link href="/account/billing">Account → Plan &amp; billing</Link> on this site. The app picks up the change when you switch back to it.</p>

        <h2 id="trouble">Troubleshooting</h2>
        <ul>
          <li><strong>KALKI doesn&apos;t hear me:</strong> check the microphone in Settings → Voice and Windows&apos; microphone privacy settings.</li>
          <li><strong>&ldquo;Service stopped&rdquo; in the sidebar:</strong> use the Fix button next to it, or restart KALKI from the tray icon.</li>
          <li><strong>Daily limit reached:</strong> local commands keep working; cloud features come back at midnight UTC.</li>
          <li><strong>Still stuck:</strong> Help Centre → Report a bug sends us the details we need, with keys and passwords removed.</li>
        </ul>
      </Prose>
    </main>
  );
}
