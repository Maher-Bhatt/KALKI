import type { Metadata } from "next";
import { pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/nl",
  title: "Nederlandse AI-spraakassistent voor Windows 11 & 10",
  description:
    "Open apps, pas het volume aan en zet timers met je stem in Windows 10 en 11. KALKI voert pc-opdrachten offline uit. AI in de cloud is optioneel.",
  locale: "nl_NL",
  languages: REGIONAL_ALTERNATES,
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
