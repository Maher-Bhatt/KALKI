import type { Metadata } from "next";
import { LANGUAGE_ALTERNATES, pageMetadata } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/nl",
  title: "Nederlandse AI-spraakassistent voor Windows 11 & 10",
  description:
    "AI-spraakassistent voor Windows 10 en 11 in het Nederlands. Bedien Spotify, timers, apps, desktop-notch, huisdieren en Shield-beveiliging lokaal. Gratis.",
  locale: "nl_NL",
  languages: LANGUAGE_ALTERNATES,
  keywords: [
    "AI spraakassistent Windows 11",
    "spraakbesturing PC Nederlands",
    "Windows desktop assistent",
    "offline spraakopdrachten Windows",
  ],
});

export default function DutchLandingPage() {
  return <LocalizedLanding locale="nl" />;
}
