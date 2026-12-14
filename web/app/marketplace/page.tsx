import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/marketplace",
  title: CHROME_COPY.en.nav.marketplace + " · " + studio.en.collection,
  description: studio.en.marketIntro,
  locale: "en_US",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="en" />;
}
