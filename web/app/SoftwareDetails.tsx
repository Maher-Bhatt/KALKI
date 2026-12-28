import { PRICES } from "@/lib/billing/core";
import { LEGAL } from "@/lib/legal";
import { SITE } from "@/lib/site";
import { JsonLd } from "./JsonLd";

const software = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${SITE.url}/#app`,
  name: "KALKI",
  alternateName: ["GetKalki", "KALKI desktop assistant"],
  applicationCategory: "ProductivityApplication",
  applicationSubCategory: "AI Desktop Assistant",
  operatingSystem: [SITE.os, "macOS (beta)", "Linux (beta)"],
  softwareRequirements: "Windows 10 or 11 (64-bit), Apple Silicon or Intel Mac (beta), or x86-64 Linux (beta)",
  softwareVersion: SITE.version,
  inLanguage: ["en-IN", "hi-IN", "hi-Latn", "es-ES", "fr-FR", "de-DE", "ja-JP", "nl-NL"],
  isAccessibleForFree: true,
  description: "KALKI is a multilingual Windows voice assistant with Live Copilot, desktop controls, an interactive notch and animated companions. Public betas are available for macOS and Linux.",
  url: SITE.url,
  downloadUrl: `${SITE.url}/download`,
  softwareHelp: { "@type": "WebPage", url: `${SITE.url}/docs` },
  installUrl: SITE.storeUrl,
  releaseNotes: `${SITE.url}/changelog`,
  screenshot: `${SITE.url}/live-copilot-preview.png`,
  image: `${SITE.url}/opengraph-image`,
  sameAs: [SITE.repoUrl, SITE.storeUrl].filter(Boolean),
  featureList: [
    "Hold-to-talk AI voice assistant across English, Spanish, French, German, Japanese, Dutch, Hindi, and Hinglish",
    "Interactive desktop notch with music playback, synced lyrics, timers, clipboard history, file shelf, and quick toggles",
    "Animated desktop pets and 12 live atmospheric scenes",
    "Live Copilot for real-time voice and screen help on Pro and Ultra",
    "Offline Windows voice control for volume, brightness, apps, focus mode, and power",
    "Daily planner, reminders, routines, and private on-device screen time",
    "Shield link safety checks, clipboard scam guard, and Windows Defender scans",
  ],
  author: { "@type": "Person", name: LEGAL.operator },
  publisher: { "@id": `${SITE.url}/#org` },
  offers: [
    { "@type": "Offer", name: "Free (Global USD)", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/download` },
    { "@type": "Offer", name: "Free (India INR)", price: "0", priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/download` },
    { "@type": "Offer", name: "Pro (monthly USD)", price: String(PRICES.USD.pro.monthly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Pro (yearly USD)", price: String(PRICES.USD.pro.yearly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Pro (monthly INR)", price: String(PRICES.INR.pro.monthly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Pro (yearly INR)", price: String(PRICES.INR.pro.yearly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Ultra (monthly USD)", price: String(PRICES.USD.ultra.monthly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Ultra (yearly USD)", price: String(PRICES.USD.ultra.yearly), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Ultra (monthly INR)", price: String(PRICES.INR.ultra.monthly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
    { "@type": "Offer", name: "Ultra (yearly INR)", price: String(PRICES.INR.ultra.yearly), priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
  ],
};

export function SoftwareDetails() {
  return <JsonLd data={software} />;
}
