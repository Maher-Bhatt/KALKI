"use client";

import { useEffect } from "react";

/** Opens the KALKI app with the one-time code, with a button in case the browser asks first. */
export function ReturnToApp({ href }: { href: string }) {
  useEffect(() => {
    window.location.href = href;
  }, [href]);
  return (
    <div className="flex max-w-sm flex-col items-center gap-4 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-emerald-500/15 text-xl text-emerald-300" aria-hidden="true">✓</div>
      <h1 className="text-xl font-semibold text-neutral-100">You&apos;re signed in</h1>
      <p className="text-sm text-neutral-400">Returning you to KALKI. If your browser asks, allow it to open the app.</p>
      <a href={href} className="rounded-xl bg-[#efe3cf] px-5 py-2.5 text-sm font-semibold text-[#141210] hover:bg-white">Open KALKI</a>
      <p className="text-xs text-neutral-500">
        Nothing happened? Update KALKI to version 2.4 or later, then click Open KALKI again. You can close this tab afterwards.
      </p>
    </div>
  );
}
