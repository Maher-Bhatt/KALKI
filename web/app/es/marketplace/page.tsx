import { pageMetadata, MARKET_ALTERNATES } from "@/lib/seo";
import { studio } from "@/lib/i18n/studio";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { Marketplace } from "@/app/Marketplace";

export const metadata = pageMetadata({
  path: "/es/marketplace",
  title: CHROME_COPY.es.nav.marketplace + " · " + studio.es.collection,
  description: studio.es.marketIntro,
  locale: "es_ES",
  languages: MARKET_ALTERNATES,
});

export default function MarketplacePage() {
  return <Marketplace locale="es" />;
}
