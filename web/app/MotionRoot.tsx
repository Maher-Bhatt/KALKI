"use client";

import { useEffect } from "react";

/**
 * The site's small motion script (mounted once in the layout). Scroll entrances are pure CSS
 * (`data-reveal`, see globals.css), so this only:
 * - marks `<html data-scrolled>` so the header turns to glass;
 * - feeds the cursor position to `.kl-spot` cards for their soft light (fine pointers only).
 * It never changes attributes React renders, so it can't cause hydration mismatches.
 */
export function MotionRoot() {
  useEffect(() => {
    const root = document.documentElement;
    const onScroll = () => {
      if (window.scrollY > 8) root.dataset.scrolled = "";
      else delete root.dataset.scrolled;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const onMove = (ev: PointerEvent) => {
      const card = (ev.target as Element | null)?.closest?.(".kl-spot") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${ev.clientX - r.left}px`);
      card.style.setProperty("--my", `${ev.clientY - r.top}px`);
    };
    if (fine) document.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointermove", onMove);
    };
  }, []);
  return null;
}
