import type { Metadata } from "next";
import { pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/de",
  title: "KI-Sprachassistent für Windows 11 & 10 auf Deutsch",
  description:
    "Mit KALKI öffnest du Apps, stellst die Lautstärke ein und setzt Timer per Sprache. PC-Befehle laufen unter Windows 10 und 11 offline. Cloud-KI ist optional.",
  locale: "de_DE",
  languages: REGIONAL_ALTERNATES,
  keywords: [
    "KI Sprachassistent Windows 11",
    "Sprachsteuerung PC Deutsch",
    "Desktop Assistent Windows",
    "Jarvis Alternative Windows",
  ],
});

export default function GermanLandingPage() {
  return <LocalizedLanding locale="de" />;
}
