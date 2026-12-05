import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { Band, Hero, PrimaryLink, SecondaryLink } from "../SiteUI";

export const metadata: Metadata = {
  title: "Download KALKI for Windows",
  description: "Download the KALKI desktop assistant for Windows 10 and 11 (64-bit). Free to install and use.",
  alternates: { canonical: "/download" },
};

export default function DownloadPage() {
  return (
    <main>
      <Hero
        eyebrow="Download"
        title="KALKI for Windows"
        intro="Free to download and use. The installer sets up KALKI and keeps it up to date by itself."
      >
        <PrimaryLink href={SITE.downloadUrl}>Download the latest version</PrimaryLink>
        <SecondaryLink href="/docs">Setup guide</SecondaryLink>
      </Hero>

      <Band title="Before you install">
        <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
          <Item title="System requirements">Windows 10 or 11, 64-bit. About 1 GB of free space. A microphone for voice; speakers or headphones for spoken replies.</Item>
          <Item title="Which file?">On the release page, download <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[13px]">KALKI-…-win-x64.exe</code>. The <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[13px]">.msi</code> is for managed installs.</Item>
          <Item title="If Windows shows a warning">KALKI&apos;s installer isn&apos;t code-signed yet, so Windows SmartScreen may say it doesn&apos;t recognise the app. Download only from this page or the official GitHub release, then choose More info → Run anyway.</Item>
          <Item title="Updates">KALKI checks for new versions and installs them when you close the app. Your settings, chats and memories are kept.</Item>
        </dl>
      </Band>

      <Band title="After installing">
        <ol className="max-w-2xl list-decimal space-y-3 pl-5 text-neutral-300 marker:text-neutral-500">
          <li>Open KALKI and sign in with Google, Microsoft, GitHub or email. You can create an account in the same step.</li>
          <li>Bolt walks you through the setup: your name, a personality, and your talk key.</li>
          <li>Hold the talk key and say &ldquo;what can you do?&rdquo;.</li>
        </ol>
        <p className="mt-6 text-sm text-neutral-400">Stuck? See the <Link href="/docs" className="text-orange-300 hover:underline">getting started guide</Link> or the <Link href="/support" className="text-orange-300 hover:underline">support page</Link>.</p>
      </Band>
    </main>
  );
}

function Item({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-white/[0.08] pt-4">
      <dt className="font-medium text-neutral-100">{title}</dt>
      <dd className="mt-1.5 text-[14.5px] leading-relaxed text-neutral-400">{children}</dd>
    </div>
  );
}
