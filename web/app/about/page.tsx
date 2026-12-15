import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { JsonLd } from "../JsonLd";
import { Hero, Prose } from "../SiteUI";

export const metadata: Metadata = pageMetadata({
  path: "/about",
  title: "About",
  description: "KALKI is an independent Windows desktop assistant built in Gujarat, India.",
});

export default function AboutPage() {
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }])} />
      <Hero world="afterglow" eyebrow="About" title="Built in Gujarat for Windows users everywhere." intro="KALKI is an independent desktop app. Here’s who makes it and how it handles your everyday commands." />
      <Prose>
        <p>
          KALKI started from a simple idea: the computer you sit at all day should be able to do the small things for you
          when you ask, without sending everything you do to the cloud. So KALKI does what it can on your PC (volume,
          apps, music, timers, notes, focus, power) and uses the cloud only for questions that need real thinking.
        </p>
        <p>
          Around that grew the pieces that make a desktop feel alive: the notch for what you reach for all day, Bolt for
          company, a planner, screen time, and Shield for everyday security check-ups.
        </p>
        <h2>Who makes it</h2>
        <p>
          KALKI is an independent product made and run by {LEGAL.operator} in Gujarat, India. It isn&apos;t affiliated with
          any film, company or other product named Kalki.
        </p>
        <h2>How we work</h2>
        <ul>
          <li>Local first: if it can run on your PC, it does.</li>
          <li>Nothing hidden: every screen capture and action is listed in the app, and you can delete what KALKI remembers.</li>
          <li>The free plan includes offline commands and the notch. Paid plans expand voice and AI limits and add more companions and scenes. Some marketplace packs are sold separately.</li>
        </ul>
        <p>Questions or ideas? <Link href="/support">Get in touch</Link>.</p>
      </Prose>
    </main>
  );
}
