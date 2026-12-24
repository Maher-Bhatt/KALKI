import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { JsonLd } from "../JsonLd";
import { Hero, Prose } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/about",
  title: "About KALKI for Windows",
  description:
    "KALKI (getkalki.xyz) is an independent Windows 10 & 11 voice assistant, top-screen notch, and desktop companion created by Maher Hardik Bhatt in Gujarat, India.",
});

export default function AboutPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }])} />
      <Hero
        world="afterglow"
        eyebrow="About KALKI"
        title="Built in Gujarat for Windows users everywhere."
        intro="KALKI (getkalki.xyz) is an independent desktop assistant for Windows 10 and 11 created by Maher Hardik Bhatt."
      />
      <Prose>
        <p>
          KALKI started from a practical goal: your Windows PC should handle everyday requests—volume, apps, music,
          timers, notes, Focus Do Not Disturb, and cancellable power actions—with a single key hold, without sending
          everything to a remote server. Deeper questions, hosted English voice, and cross-PC sync route through KALKI
          Cloud on <Link href="/">getkalki.xyz</Link> with zero third-party API key setup.
        </p>
        <p>
          Around that core sits a smoked-glass top-screen <Link href="/windows-notch">Windows notch</Link>,{" "}
          <Link href="/desktop-pets">Bolt and collectible desktop companions</Link>, a daily planner, private local
          screen time analytics, and Shield security check-ups built on Microsoft Defender.
        </p>

        <h2>Who builds KALKI</h2>
        <p>
          KALKI is independently developed and operated by <strong>{LEGAL.operator}</strong> in Gujarat, India. Official
          installers, release checksums, and updater metadata are published at{" "}
          <a href={SITE.repoUrl} target="_blank" rel="noopener noreferrer">
            github.com/Maher-Bhatt/kalki-releases
          </a>{" "}
          and distributed on the{" "}
          <a href={SITE.storeUrl} target="_blank" rel="noopener noreferrer">
            Microsoft Store (9P6HJPQZBGFQ)
          </a>{" "}
          and <Link href="/download">getkalki.xyz/download</Link> (latest release v{SITE.version}).
        </p>
        <p>
          <strong>Brand clarification:</strong> KALKI at <code>www.getkalki.xyz</code> is Windows desktop productivity
          and voice assistant software. It has no affiliation with any social networking app, mobile app, film, or other
          website sharing a similar name.
        </p>

        <h2>Design &amp; product principles</h2>
        <ul>
          <li>
            <strong>Local first for daily actions:</strong> Common Windows commands in English, Hindi, and Hinglish run
            locally on your PC.
          </li>
          <li>
            <strong>Nothing hidden:</strong> Every action and screen capture is logged locally in Activities, and synced
            memories or chats can be edited or deleted anytime.
          </li>
          <li>
            <strong>Transparent plans:</strong> Everyday PC tools, the notch, Bolt, all 15 palettes, and hosted English
            voice (within daily voice turns) are included in the Free plan; Pro and Ultra raise daily cloud limits and
            unlock additional pets and live scenes.
          </li>
        </ul>

        <h2>Helpful links</h2>
        <p>
          Explore <Link href="/features">all KALKI features</Link>, compare{" "}
          <Link href="/pricing">Free, Pro, and Ultra plans</Link>, read the{" "}
          <Link href="/docs">getting started guide</Link>, or <Link href="/support">contact support</Link>.
        </p>
      </Prose>
    </main>
  );
}
