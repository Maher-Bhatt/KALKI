import { MARKETPLACE_CATALOG, publicListing } from "@/lib/marketplace";
import { CHROME_COPY } from "@/lib/i18n/chrome";
import { studio } from "@/lib/i18n/studio";
import { type SiteLocale } from "@/lib/localeDetect";
import { homePath, marketPath } from "@/lib/studioRoutes";
import { MarketplaceClient } from "@/components/marketplace/MarketplaceClient";
import { breadcrumbJsonLd } from "@/lib/seo";
import { PixelVista } from "./PixelVista";
import { JsonLd } from "./JsonLd";

export function Marketplace({locale}: {locale: SiteLocale}) {
  const nav = CHROME_COPY[locale].nav;
  return <main lang={locale} className="mk">
    <JsonLd data={breadcrumbJsonLd([{name:"KALKI",path:homePath(locale)}, {name:nav.marketplace,path:marketPath(locale)}])}/>
    <MarketplaceClient locale={locale} nav={nav} t={studio[locale]} previews={MARKETPLACE_CATALOG.map(publicListing)} backdrop={<PixelVista world="arcade" locale={locale}/>}/>
  </main>;
}
