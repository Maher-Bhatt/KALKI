import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/ja/marketplace",
  title: CHROME_COPY.ja.nav.marketplace + " · " + studio.ja.collection,
  description: studio.ja.marketIntro,
  locale: "ja_JP",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="ja" />;
}
