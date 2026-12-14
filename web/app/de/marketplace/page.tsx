import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/de/marketplace",
  title: CHROME_COPY.de.nav.marketplace + " · " + studio.de.collection,
  description: studio.de.marketIntro,
  locale: "de_DE",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="de" />;
}
