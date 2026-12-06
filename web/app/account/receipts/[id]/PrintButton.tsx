"use client";

import { PIXEL_STEP_SM, pixelFont } from "../../../pixelBilling";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`${pixelFont.className} bg-white/[0.06] px-4 py-2 text-[12px] tracking-[0.08em] text-neutral-100 ring-1 ring-inset ring-white/15 transition hover:bg-white/[0.11]`}
      style={{ clipPath: PIXEL_STEP_SM }}
    >
      PRINT
    </button>
  );
}
