import Link from "next/link";
import { BETA_CHECKSUMS, BETA_RELEASE, BETA_VERSION, betaAsset, betaPackages, type BetaPlatform } from "@/lib/beta";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { JsonLd } from "../JsonLd";
import { Band, Faq } from "../SiteUI";
import { PixelVista } from "../PixelVista";

const platforms = {
  macos: {
    os: "macOS", label: "Mac", other: "linux",
    intro: "Open the Apple menu and choose About This Mac. If Chip shows an M-series processor, choose Apple Silicon. If Processor says Intel, choose Intel Mac.",
    warning: "These DMGs are ad hoc signed. Apple has not notarized them, so Gatekeeper may block launch. Keep your Mac’s security settings enabled.",
    steps: [
      "In Terminal, open the folder containing the disk image. Run the checksum command shown under your download and compare the output with the published value.",
      "If the checksum matches, open the DMG. Drag KALKI into Applications, then eject the disk image.",
      "Open KALKI from Applications. If macOS blocks it, record the warning and contact support. Global shortcuts may require Accessibility permission.",
    ],
    questions: [
      { q: "Which Mac build has been tested?", a: "Both builds launched from mounted disk images on macOS 15 test runners. The sign-in screen and connection to the local service were checked. A downloaded copy on your Mac may behave differently." },
      { q: "Does KALKI support iPhone or iPad?", a: "These disk images are for Mac computers. They do not install on iOS or iPadOS." },
    ],
  },
  linux: {
    os: "Linux", label: "Linux", other: "macos",
    intro: "Choose the DEB for a system installation on Ubuntu or Debian, or try the portable AppImage. Both packages target x86-64 computers with Intel or AMD processors.",
    warning: "Tested on Ubuntu 22.04 x64. Other distributions and Wayland sessions need more testing. On Wayland, use the microphone button instead of a global shortcut.",
    steps: [
      "Open a terminal in the download folder. Check the SHA-256 value for your chosen file before running it. Stop if the value differs.",
      "Use the commands below for one format. The DEB installs the kalki-desktop package. Launch it from the applications menu or run kalki.",
      "The AppImage runs as your normal desktop user. If FUSE is unavailable, try the --appimage-extract-and-run option. Keep the browser sandbox enabled.",
    ],
    questions: [
      { q: "Does this work on ARM Linux?", a: "The current Linux beta is x86-64 only. Run uname -m to check your processor architecture." },
      { q: "How do I uninstall KALKI on Linux?", a: "For a DEB installation, run sudo apt remove kalki-desktop. For the portable version, quit KALKI and remove the AppImage file. Your personal settings may remain." },
    ],
  },
} as const;

export function BetaDownload({ platform }: { platform: BetaPlatform }) {
  const copy = platforms[platform];
  const path = "/download/" + platform;
  const downloads = betaPackages[platform];
  const mac = platform === "macos";
  const questions = [...copy.questions, {
    q: "Is the beta the same as the Windows release?",
    a: "Windows is the stable version. The beta uses the same desktop app, but screen sharing, audio devices, global shortcuts and desktop automation are still being tested. Windows-specific tools such as Defender scans are unavailable. Install future betas manually.",
  }];
  return <main>
    <JsonLd data={[
      breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Downloads", path: "/download" }, { name: copy.os, path }]),
      faqJsonLd(questions),
      {
        "@context": "https://schema.org", "@type": "SoftwareApplication",
        "@id": SITE.url + path + "#beta", url: SITE.url + path,
        name: "KALKI for " + copy.os + " (Beta)", operatingSystem: copy.os,
        softwareVersion: BETA_VERSION + " beta", applicationCategory: "ProductivityApplication",
        description: copy.intro, releaseNotes: BETA_RELEASE,
        publisher: { "@id": SITE.url + "/#org" },
        downloadUrl: downloads.map(pkg => betaAsset(pkg.file)),
      },
    ]} />
    <section className="vista-frame beta-hero">
      <PixelVista world={mac ? "summit" : "arcade"} />
      <div className="dk-width">
        <p className="dk-tag">Public beta · v{BETA_VERSION}</p>
        <h1>Download KALKI for {copy.label}</h1>
        <p>{copy.intro}</p>
        <p className="beta-note">{copy.warning}</p>
      </div>
    </section>
    <div className="dk-width beta-files">
      {downloads.map(pkg => <article key={pkg.file}>
        <div className="flex items-center justify-between gap-2">
          <h2>{pkg.label}</h2><span>{pkg.mb} MB</span>
        </div>
        <p>{pkg.detail} · {pkg.format}</p>
        <a className="dk-primary" href={betaAsset(pkg.file)} aria-label={"Download " + pkg.label + " " + pkg.format + " beta"}>Download {pkg.format} ↓</a>
        <details>
          <summary>Verify SHA-256</summary>
          <code>{mac ? "shasum -a 256 " : "sha256sum "}{pkg.file}</code>
          <p>Expected result</p><code>{pkg.sha256}</code>
        </details>
      </article>)}
    </div>
    <nav aria-label="Other downloads" className="dk-width beta-links">
      <Link href="/download">Windows stable</Link>
      <Link href={"/download/" + copy.other}>{platforms[copy.other].os} beta</Link>
      <a href={BETA_RELEASE}>GitHub release</a><a href={BETA_CHECKSUMS}>Checksums</a>
    </nav>
    <Band eyebrow="Setup" title={"Install KALKI on " + copy.os}>
      <ol className="max-w-3xl list-decimal space-y-4 pl-5 leading-relaxed text-neutral-200">
        {copy.steps.map(step => <li key={step}>{step}</li>)}
      </ol>
      {!mac && <div className="beta-files">
        <article><h3>DEB</h3><code>sudo apt install ./{betaPackages.linux[0].file}</code></article>
        <article><h3>AppImage</h3><code>chmod +x {betaPackages.linux[1].file}{"\n"}./{betaPackages.linux[1].file}</code></article>
      </div>}
    </Band>
    <Band eyebrow="Before you test" title={copy.os + " beta FAQ"}>
      <Faq items={questions} />
      <p className="mt-8 text-neutral-300">Found a problem? <Link className="text-sun-soft underline" href="/support">Contact support</Link> with your OS version, processor and what happened. Leave out private data.</p>
    </Band>
  </main>;
}
