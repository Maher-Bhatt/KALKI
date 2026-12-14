import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/nl/marketplace",
  title: CHROME_COPY.nl.nav.marketplace + " · " + studio.nl.collection,
  description: studio.nl.marketIntro,
  locale: "nl_NL",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="nl" />;
}
