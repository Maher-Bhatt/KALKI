import type { Metadata } from "next";
import { pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/fr",
  title: "Assistant vocal IA pour Windows 11 et 10 en français",
  description:
    "Avec KALKI, ouvrez des applis et réglez le volume à la voix sous Windows 10 et 11. Commandes hors ligne et IA dans le cloud en option.",
  locale: "fr_FR",
  languages: REGIONAL_ALTERNATES,
  keywords: [
    "assistant vocal IA Windows 11",
    "commande vocale PC français",
    "assistant de bureau Windows",
    "alternative Jarvis Windows",
  ],
});

export default function FrenchLandingPage() {
  return <LocalizedLanding locale="fr" />;
}
