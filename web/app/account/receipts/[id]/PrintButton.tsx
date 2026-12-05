"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-xl border border-white/[0.12] px-4 py-2 text-sm font-medium text-neutral-100 transition hover:border-white/30">
      Print or save as PDF
    </button>
  );
}
