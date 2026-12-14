import { SITE } from "@/lib/site";
import { TrackedLink } from "./FunnelBeacon";

/** Store bag glyph (generic, not Microsoft's logo). */
function Bag() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 8h15l-1.2 11.2a2 2 0 0 1-2 1.8H7.7a2 2 0 0 1-2-1.8Z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </svg>
  );
}

/**
 * "Get it from the Microsoft Store" once the listing exists (SITE.storeUrl); until then an honest
 * "coming soon" note, never a dead link.
 */
export function StoreButton({
  compact = false,
  primary = false,
  prefix = "Get it from the",
  storeName = "Microsoft Store",
  comingSoon = "Coming soon to the Microsoft Store",
}: {
  compact?: boolean;
  primary?: boolean;
  prefix?: string;
  storeName?: string;
  comingSoon?: string;
}) {
  if (!SITE.storeUrl) {
    return compact ? null : (
      <span className="inline-flex items-center gap-2 rounded-xl border border-dashed border-white/[0.14] px-4 py-2.5 text-[13px] text-neutral-400">
        <Bag /> {comingSoon}
      </span>
    );
  }
  return (
    <TrackedLink
      href={SITE.storeUrl}
      external
      event="store_click"
      className={`group inline-flex items-center gap-3 rounded-xl border px-4 py-2 text-left transition ${primary
        ? "border-sun bg-sun text-[#21140a] hover:brightness-110"
        : "border-white/[0.14] bg-white/[0.04] hover:border-white/30 hover:bg-white/[0.07]"}`}
    >
      <Bag />
      <span className="leading-tight">
        <span className={`block text-[10.5px] uppercase tracking-[0.12em] ${primary ? "text-[#3a2718]" : "text-neutral-400"}`}>{prefix}</span>
        <span className={`block text-[14.5px] font-semibold ${primary ? "text-[#21140a]" : "text-white"}`}>{storeName}</span>
      </span>
    </TrackedLink>
  );
}
