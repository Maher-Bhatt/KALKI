"use client";

/* eslint-disable @next/next/no-img-element -- uses existing Bolt sprite */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import type { ChromeLocale } from "@/lib/i18n/types";
import { sitePath } from "@/lib/studioRoutes";
import { TRANSLATED_LOCALES } from "@/lib/localeDetect";
import { Arrow } from "./SiteUI";

interface NotFoundCopy {
  eyebrow: string;
  title: string;
  intro: string;
  homeLabel: string;
  downloadLabel: string;
  featuresLabel: string;
  pricingLabel: string;
  supportLabel: string;
  boltAlt: string;
  homeHref: string;
}

const NOT_FOUND_COPY: Record<ChromeLocale, NotFoundCopy> = {
  en: {
    eyebrow: "404 · Signal lost",
    title: "This page is not on your desk.",
    intro: "The link may be outdated or mistyped. Bolt checked every corner and could not find this route.",
    homeLabel: "Back to home",
    downloadLabel: "Download for Windows",
    featuresLabel: "Explore features",
    pricingLabel: "View pricing",
    supportLabel: "Contact support",
    boltAlt: "Bolt looking around for a missing page",
    homeHref: "/",
  },
  hi: {
    eyebrow: "404 · पेज नहीं मिला",
    title: "यह पेज यहाँ मौजूद नहीं है।",
    intro: "हो सकता है लिंक पुराना हो या पता गलत टाइप हुआ हो। Bolt ने हर कोना देख लिया, यह पेज नहीं मिला।",
    homeLabel: "होम पेज पर जाएँ",
    downloadLabel: "Windows के लिए डाउनलोड करें",
    featuresLabel: "फ़ीचर्स देखें",
    pricingLabel: "कीमतें देखें",
    supportLabel: "सपोर्ट से संपर्क करें",
    boltAlt: "लापता पेज ढूँढता हुआ Bolt",
    homeHref: "/hi",
  },
  es: {
    eyebrow: "404 · Señal perdida",
    title: "Esta página no está en tu escritorio.",
    intro: "El enlace puede estar desactualizado o mal escrito. Bolt buscó por todas partes y no encontró esta ruta.",
    homeLabel: "Volver al inicio",
    downloadLabel: "Descargar para Windows",
    featuresLabel: "Ver funciones",
    pricingLabel: "Ver precios",
    supportLabel: "Ir a soporte",
    boltAlt: "Bolt buscando una página que falta",
    homeHref: "/es",
  },
  de: {
    eyebrow: "404 · Signal verloren",
    title: "Diese Seite liegt nicht auf dem Schreibtisch.",
    intro: "Der Link ist vielleicht veraltet oder vertippt. Bolt hat überall nachgesehen, diese Route existiert nicht.",
    homeLabel: "Zurück zur Startseite",
    downloadLabel: "Für Windows herunterladen",
    featuresLabel: "Funktionen ansehen",
    pricingLabel: "Preise ansehen",
    supportLabel: "Support kontaktieren",
    boltAlt: "Bolt sucht nach einer fehlenden Seite",
    homeHref: "/de",
  },
  fr: {
    eyebrow: "404 · Signal perdu",
    title: "Cette page est introuvable.",
    intro: "Le lien est peut-être obsolète ou mal saisi. Bolt a fouillé partout sans trouver cette adresse.",
    homeLabel: "Retour à l’accueil",
    downloadLabel: "Télécharger pour Windows",
    featuresLabel: "Découvrir les fonctions",
    pricingLabel: "Voir les tarifs",
    supportLabel: "Contacter le support",
    boltAlt: "Bolt cherchant une page introuvable",
    homeHref: "/fr",
  },
  ja: {
    eyebrow: "404 · ページが見つかりません",
    title: "お探しのページは見つかりませんでした。",
    intro: "リンクが古いか、URL が間違っている可能性があります。Bolt も探しましたが見つかりませんでした。",
    homeLabel: "ホームに戻る",
    downloadLabel: "Windows 版をダウンロード",
    featuresLabel: "機能一覧を見る",
    pricingLabel: "料金を見る",
    supportLabel: "サポートへ",
    boltAlt: "ページを探している Bolt",
    homeHref: "/ja",
  },
  nl: {
    eyebrow: "404 · Signaal kwijt",
    title: "Deze pagina staat niet op je bureaublad.",
    intro: "De link is mogelijk verouderd of verkeerd getypt. Bolt heeft overal gezocht maar vond deze route niet.",
    homeLabel: "Terug naar home",
    downloadLabel: "Download voor Windows",
    featuresLabel: "Functies bekijken",
    pricingLabel: "Prijzen bekijken",
    supportLabel: "Contact & support",
    boltAlt: "Bolt die een ontbrekende pagina zoekt",
    homeHref: "/nl",
  },
};

const emptySubscribe = () => () => {};

function getCookieLocale(): ChromeLocale | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)kalki_lang=(en|hi|es|de|fr|ja|nl)(?:;|$)/);
  return m ? (m[1] as ChromeLocale) : null;
}

function prefixLocaleForPath(pathname: string | null): ChromeLocale {
  const seg = pathname?.split("/")[1] ?? "";
  return (TRANSLATED_LOCALES as readonly string[]).includes(seg) ? (seg as ChromeLocale) : "en";
}

export function NotFoundClient() {
  const pathname = usePathname();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const pathLocale = mounted ? prefixLocaleForPath(pathname) : "en";
  const cookieLocale = mounted ? getCookieLocale() : null;
  const locale: ChromeLocale = pathLocale !== "en" ? pathLocale : (cookieLocale ?? "en");

  const t = NOT_FOUND_COPY[locale] ?? NOT_FOUND_COPY.en;

  return (
    <main lang={locale} className="kl-glow relative flex flex-1 items-center overflow-x-clip px-6 py-20">
      <div className="dk-width grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="kl-mono-label text-sun">{t.eyebrow}</p>
          <p className="kl-display mt-3 text-[88px] leading-none text-white sm:text-[136px]">
            4<span className="kl-shine">0</span>4
          </p>
          <h1 className="kl-display mt-4 text-[34px] text-white sm:text-[52px]">{t.title}</h1>
          <p className="mt-4 max-w-xl text-pretty text-[19px] leading-relaxed text-neutral-300">{t.intro}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={t.homeHref}
              className="kl-press kl-btn-primary kl-magnetic group inline-flex items-center gap-2 rounded-xl bg-sun px-5 py-2.5 text-sm font-semibold text-[#1a0f04] shadow-[0_10px_30px_-8px_rgba(240,162,79,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]"
            >
              {t.homeLabel}
              <Arrow />
            </Link>
            <Link
              href={sitePath(locale,"/download")}
              className="kl-press inline-flex items-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.03] px-5 py-2.5 text-sm font-medium text-neutral-100 hover:border-white/30 hover:bg-white/[0.07]"
            >
              {t.downloadLabel}
            </Link>
          </div>
          <nav aria-label="Helpful links" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-neutral-300">
            <Link href={sitePath(locale,"/features")} className="hover:text-sun-soft hover:underline">
              {t.featuresLabel}
            </Link>
            <Link href={sitePath(locale,"/pricing")} className="hover:text-sun-soft hover:underline">
              {t.pricingLabel}
            </Link>
            <Link href="/support" className="hover:text-sun-soft hover:underline">
              {t.supportLabel}
            </Link>
          </nav>
        </div>

        <div className="kl-card kl-spot flex flex-col items-center justify-center rounded-3xl p-8 text-center">
          <div className="kl-float">
            <img
              src="/art/pets/bolt-head-bob.png"
              alt={t.boltAlt}
              width={180}
              height={180}
              className="size-36 object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.6)] sm:size-44"
            />
          </div>
          <p className="mt-4 font-mono text-xs tracking-[0.2em] text-neutral-300 uppercase">
            {mounted && pathname && pathname !== "/" ? pathname : "/404"}
          </p>
        </div>
      </div>
    </main>
  );
}
