"use client";

import { useEffect } from "react";

/**
 * The site's small motion script (mounted once in the layout). Scroll entrances are pure CSS
 * (`data-reveal`, see globals.css), so this only:
 * - marks `<html data-scrolled>` so the header turns to glass;
 * - feeds the cursor position to `.kl-spot` cards for their soft light (fine pointers only);
 * - moves the `.kl-cursor` sun and tilts `.kl-tilt` pictures toward the pointer (rAF, fine pointers,
 *   never with reduced motion). It writes styles on those elements only, never on <html>.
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

    // Scroll entrances: mark each [data-reveal] once it's on screen (globals.css plays it).
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let io: IntersectionObserver | null = null;
    let mo: MutationObserver | null = null;
    if (!reduce && "IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = ""; io?.unobserve(e.target); }
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.01 });
      const watch = (scope: ParentNode) => scope.querySelectorAll<HTMLElement>("[data-reveal]:not([data-in])").forEach((el) => io?.observe(el));
      // Start once the whole page has hydrated (streamed segments hydrate after this component),
      // so React never sees an attribute it didn't render. What's already on screen is marked
      // first, in the same frame, so nothing visible blinks out.
      const start = () => {
        if (!io) return;
        document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight) el.dataset.in = ""; });
        watch(document);
        root.dataset.motion = "";
        // Pages opened by client navigation bring new elements.
        mo = new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach((n) => { if (n instanceof HTMLElement) { if (n.matches("[data-reveal]")) io?.observe(n); watch(n); } }); });
        mo.observe(document.body, { childList: true, subtree: true });
      };
      if (document.readyState === "complete") setTimeout(start, 50);
      else window.addEventListener("load", () => setTimeout(start, 50), { once: true });
    }

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const onMove = (ev: PointerEvent) => {
      const card = (ev.target as Element | null)?.closest?.(".kl-spot") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${ev.clientX - r.left}px`);
      card.style.setProperty("--my", `${ev.clientY - r.top}px`);
    };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last: PointerEvent | null = null;
    const paint = () => {
      raf = 0;
      if (!last) return;
      const cursor = document.querySelector<HTMLElement>(".kl-cursor");
      if (cursor) cursor.style.transform = `translate3d(${last.clientX}px, ${last.clientY}px, 0)`;
      const cx = last.clientX / window.innerWidth - 0.5;
      const cy = last.clientY / window.innerHeight - 0.5;
      document.querySelectorAll<HTMLElement>(".kl-tilt").forEach((el) => { el.style.setProperty("--cx", cx.toFixed(3)); el.style.setProperty("--cy", cy.toFixed(3)); });
    };
    const onPointer = (ev: PointerEvent) => {
      onMove(ev);
      if (still) return;
      last = ev;
      if (!("pointer" in root.dataset)) root.dataset.pointer = "";
      if (!raf) raf = requestAnimationFrame(paint);
    };
    if (fine) document.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(raf);
      io?.disconnect();
      mo?.disconnect();
    };
  }, []);
  return null;
}
