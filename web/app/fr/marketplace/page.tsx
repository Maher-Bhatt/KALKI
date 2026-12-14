import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/fr/marketplace",
  title: CHROME_COPY.fr.nav.marketplace + " · " + studio.fr.collection,
  description: studio.fr.marketIntro,
  locale: "fr_FR",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="fr" />;
}
