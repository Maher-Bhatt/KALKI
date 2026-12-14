import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/hi/marketplace",
  title: CHROME_COPY.hi.nav.marketplace + " · " + studio.hi.collection,
  description: studio.hi.marketIntro,
  locale: "hi_IN",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="hi" />;
}
