import type { MarketplaceItem } from "../marketplace.ts";
import type { SiteLocale } from "../localeDetect.ts";

export const styles = ["Pokemon-Style", "Superhero HUD", "Gaming", "Sci-Fi & Cyber", "Anime & Nature", "Minimal Light"];

const descriptions = {
  hi: { light: "हल्की लाइव थीम", dark: "गहरी लाइव थीम", pet: "एनिमेटेड साथी", gold: "हुडी के दो रंग और एक मुकुट", visor: "फ़िरोज़ी और गुलाबी जैकेट के साथ वाइज़र", bundle: "पैक में कुल आइटम" },
  de: { light: "Helles Live-Design", dark: "Dunkles Live-Design", pet: "Animierter Begleiter", gold: "Zwei Hoodie-Farben und eine Krone", visor: "Jacken in Cyan und Rosa mit Visier", bundle: "Artikel im Paket" },
  es: { light: "Tema animado claro", dark: "Tema animado oscuro", pet: "Compañero animado", gold: "Sudadera en dos colores y corona", visor: "Chaquetas cian y rosa con visor", bundle: "Artículos del paquete" },
  fr: { light: "Thème animé clair", dark: "Thème animé sombre", pet: "Compagnon animé", gold: "Sweat à capuche en deux coloris et couronne", visor: "Vestes cyan et rose avec visière", bundle: "Articles inclus" },
  ja: { light: "明るいライブテーマ", dark: "暗いライブテーマ", pet: "動く仲間", gold: "パーカー2色と王冠", visor: "シアンとピンクのジャケットとバイザー", bundle: "セットの点数" },
  nl: { light: "Licht bewegend thema", dark: "Donker bewegend thema", pet: "Geanimeerd maatje", gold: "Hoodie in twee kleuren en een kroon", visor: "Jassen in cyaan en roze met vizier", bundle: "Artikelen in de bundel" },
};

export function marketplaceDescription(item: MarketplaceItem, locale: SiteLocale, genres: string): string {
  if (locale === "en") return item.subtitle;
  const d = descriptions[locale];
  if (item.kind === "outfit") return item.tags.includes("Gold") ? d.gold : d.visor;
  const genre = genres.split(",")[styles.findIndex(s => item.tags.includes(s) || (s === "Sci-Fi & Cyber" && item.tags.includes("Sci-Fi")))];
  const detail = item.kind === "bundle" ? d.bundle + " · " + (item.includesSkuIds?.length ?? 0).toLocaleString(locale)
    : item.kind === "pet" ? d.pet : item.tags.includes("Light") ? d.light : d.dark;
  return [genre, detail].filter(Boolean).join(" · ");
}
