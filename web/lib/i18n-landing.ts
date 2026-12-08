import { CHROME_COPY } from "./i18n/chrome.ts";
import { DE_CONTENT } from "./i18n/de.ts";
import { ES_CONTENT } from "./i18n/es.ts";
import { FR_CONTENT } from "./i18n/fr.ts";
import { HI_CONTENT } from "./i18n/hi.ts";
import { JA_CONTENT } from "./i18n/ja.ts";
import { NL_CONTENT } from "./i18n/nl.ts";
import type { ChromeCopy, ChromeLocale, LocaleCode, LocalizedPageContent } from "./i18n/types.ts";

export { CHROME_COPY };
export type { ChromeCopy, ChromeLocale, LocaleCode, LocalizedPageContent };

export const LANGUAGE_LINKS: readonly { href: string; code: ChromeLocale; label: string }[] = [
  { href: "/", code: "en", label: "English" },
  { href: "/hi", code: "hi", label: "हिन्दी" },
  { href: "/es", code: "es", label: "Español" },
  { href: "/de", code: "de", label: "Deutsch" },
  { href: "/fr", code: "fr", label: "Français" },
  { href: "/ja", code: "ja", label: "日本語" },
  { href: "/nl", code: "nl", label: "Nederlands" },
];

export const LOCALIZED_PAGES: Record<LocaleCode, LocalizedPageContent> = {
  hi: HI_CONTENT,
  es: ES_CONTENT,
  de: DE_CONTENT,
  fr: FR_CONTENT,
  ja: JA_CONTENT,
  nl: NL_CONTENT,
};
