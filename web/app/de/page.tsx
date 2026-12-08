import type { Metadata } from "next";
import { LANGUAGE_ALTERNATES, pageMetadata } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/de",
  title: "KI-Sprachassistent für Windows 11 & 10 auf Deutsch",
  description:
    "KI-Sprachassistent für Windows 10 & 11 auf Deutsch. Steuere Spotify, Timer, Apps, Desktop-Notch, animierte Pets und Shield-Sicherheit lokal. Kostenlos.",
  locale: "de_DE",
  languages: LANGUAGE_ALTERNATES,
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
