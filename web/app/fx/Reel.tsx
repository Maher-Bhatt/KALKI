"use client";

import dynamic from "next/dynamic";
import { useState, useRef } from "react";
import { horizon } from "@/lib/i18n/horizon";
import type { SiteLocale } from "@/lib/localeDetect";

const TourPlayer = dynamic(() => import("./TourPlayer"), { ssr: false });
const watchLive = {
  en: "Watch Live Copilot", hi: "Live Copilot देखें", fr: "Voir Live Copilot",
  de: "Live Copilot ansehen", es: "Ver Live Copilot", nl: "Bekijk Live Copilot", ja: "Live Copilot を見る",
};

export function TourButton({ locale = "en", live = false, poster = false }: {
  locale?: SiteLocale; live?: boolean; poster?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const label = live ? watchLive[locale] : horizon[locale].watch;
  return <>
    <button type="button" aria-haspopup="dialog" className={poster ? "kl-reel tour-poster" : live ? "dk-try" : "px-watch"}
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <svg viewBox="0 0 20 20" fill="currentColor" width="20" aria-hidden><path d="M4 2l14 8-14 8z"/></svg>
      {label}
    </button>
    <dialog className="tour-dialog" aria-label={label} ref={dialog}
      onClose={() => setOpen(false)}
      onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      {open && <div className="tour-shell">
        <button className="tour-close" type="button" onClick={() => dialog.current?.close()} aria-label={horizon[locale].close}>×</button>
        <TourPlayer locale={locale} live={live}/>
      </div>}
    </dialog>
  </>;
}

export function Reel({ locale }: { locale?: SiteLocale }) {
  return <TourButton locale={locale} poster />;
}
