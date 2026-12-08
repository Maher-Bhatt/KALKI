import type { Metadata } from "next";
import { LANGUAGE_ALTERNATES, pageMetadata } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/fr",
  title: "Assistant vocal IA pour Windows 11 et 10 en français",
  description:
    "Assistant vocal IA pour Windows 10 et 11 en français. Contrôlez Spotify, minuteurs, apps, encoche interactive, compagnons animés et sécurité Shield.",
  locale: "fr_FR",
  languages: LANGUAGE_ALTERNATES,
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
