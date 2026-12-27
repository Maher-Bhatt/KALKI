"use client";

import { useEffect } from "react";

/**
 * Lightweight global motion controller (mounted once in RootLayout).
 * - Marks `<html data-scrolled>` for sticky glass header.
 * - Triggers `[data-reveal]` scroll entrances once via IntersectionObserver.
 * - Counts up `[data-countup]` stats once when entering viewport (respects reduced motion).
 * - Updates `--mx/--my` spotlight on `.kl-spot` cards, `--cx/--cy` on `.kl-tilt`,
 *   `--px/--py` on `.kl-parallax-host`, and `--mag-x/--mag-y` on `.kl-magnetic` CTAs (fine pointers only).
 * - Restores scroll ratio after language switches (`sessionStorage['kl-lang-scroll']`).
 */
export function MotionRoot() {
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    const onScroll = () => {
      if (window.scrollY > 8) root.dataset.scrolled = "";
      else delete root.dataset.scrolled;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Restore scroll position cleanly after switching language
    try {
      const savedRatio = sessionStorage.getItem("kl-lang-scroll");
      if (savedRatio !== null) {
        sessionStorage.removeItem("kl-lang-scroll");
        const ratio = Number(savedRatio);
        if (Number.isFinite(ratio) && ratio > 0) {
          requestAnimationFrame(() => {
            const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            window.scrollTo({ top: Math.round(ratio * maxScroll), behavior: "instant" as ScrollBehavior });
          });
        }
      }
    } catch {
      // Ignore storage access errors
    }

    let io: IntersectionObserver | null = null;
    let countIo: IntersectionObserver | null = null;
    let artIo: IntersectionObserver | null = null;
    let mo: MutationObserver | null = null;
    const countRafs = new Set<number>();

    const runCountUp = (el: HTMLElement) => {
      const target = Number(el.dataset.countup);
      if (!Number.isFinite(target) || el.dataset.counted === "1") return;
      el.dataset.counted = "1";
      if (reduce) {
        el.textContent = String(target);
        return;
      }
      const dur = 550;
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(target * eased));
        if (p < 1) {
          const id = requestAnimationFrame(tick);
          countRafs.add(id);
        } else {
          el.textContent = String(target);
        }
      };
      const id = requestAnimationFrame(tick);
      countRafs.add(id);
    };

    if (!reduce && "IntersectionObserver" in window) {
      // Keep text, links and layout intact while decorative loops are out of view.
      const artwork = ".passage, .relic, .faq-camp, .vista-plate, .dk-screen, .dk-trio";
      artIo = new IntersectionObserver(entries => {
        for (const entry of entries) entry.target.toggleAttribute("data-art-away", !entry.isIntersecting);
      }, { rootMargin: "240px" });
      document.querySelectorAll(artwork).forEach(el => artIo?.observe(el));

      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              (e.target as HTMLElement).dataset.in = "";
              io?.unobserve(e.target);
            }
          }
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.01 },
      );

      countIo = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) {
              runCountUp(e.target as HTMLElement);
              countIo?.unobserve(e.target);
            }
          }
        },
        { threshold: 0.25 },
      );

      const watch = (scope: ParentNode) => {
        scope.querySelectorAll(artwork).forEach(el => artIo?.observe(el));
        scope.querySelectorAll<HTMLElement>("[data-reveal]:not([data-in])").forEach((el) => io?.observe(el));
        scope.querySelectorAll<HTMLElement>("[data-countup]:not([data-counted])").forEach((el) => countIo?.observe(el));
      };

      const start = () => {
        if (!io) return;
        document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
          if (el.getBoundingClientRect().top < window.innerHeight) el.dataset.in = "";
        });
        watch(document);
        root.dataset.motion = "";
        mo = new MutationObserver((list) => {
          for (const m of list) {
            m.removedNodes.forEach(n => {
              if (!(n instanceof HTMLElement) || n.isConnected) return;
              if (n.matches(artwork)) artIo?.unobserve(n);
              n.querySelectorAll(artwork).forEach(el => artIo?.unobserve(el));
            });
            m.addedNodes.forEach((n) => {
              if (n instanceof HTMLElement) {
                if (n.matches(artwork)) artIo?.observe(n);
                if (n.matches("[data-reveal]")) io?.observe(n);
                if (n.matches("[data-countup]")) countIo?.observe(n);
                watch(n);
              }
            });
          }
        });
        mo.observe(document.body, { childList: true, subtree: true });
      };

      if (document.readyState === "complete") setTimeout(start, 40);
      else window.addEventListener("load", () => setTimeout(start, 40), { once: true });
    }

    let raf = 0;
    let last: PointerEvent | null = null;
    let activeMag: HTMLElement | null = null;

    const resetMagnetic = () => {
      if (!activeMag) return;
      activeMag.style.removeProperty("--mag-x");
      activeMag.style.removeProperty("--mag-y");
      activeMag = null;
    };

    const paint = () => {
      raf = 0;
      if (!last) return;
      const cursor = document.querySelector<HTMLElement>(".kl-cursor");
      if (cursor) cursor.style.transform = `translate3d(${last.clientX}px, ${last.clientY}px, 0)`;

      const cx = last.clientX / window.innerWidth - 0.5;
      const cy = last.clientY / window.innerHeight - 0.5;
      document.querySelectorAll<HTMLElement>(".kl-tilt").forEach((el) => {
        el.style.setProperty("--cx", cx.toFixed(3));
        el.style.setProperty("--cy", cy.toFixed(3));
      });
      document.querySelectorAll<HTMLElement>(".kl-parallax-host").forEach((el) => {
        el.style.setProperty("--px", cx.toFixed(3));
        el.style.setProperty("--py", cy.toFixed(3));
      });
    };

    const onPointer = (ev: PointerEvent) => {
      const target = ev.target as Element | null;
      const card = target?.closest?.(".kl-spot") as HTMLElement | null;
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${ev.clientX - r.left}px`);
        card.style.setProperty("--my", `${ev.clientY - r.top}px`);
      }

      if (reduce) return;

      const mag = target?.closest?.(".kl-magnetic") as HTMLElement | null;
      if (mag) {
        if (activeMag && activeMag !== mag) resetMagnetic();
        activeMag = mag;
        const r = mag.getBoundingClientRect();
        const dx = ((ev.clientX - (r.left + r.width / 2)) / Math.max(1, r.width / 2)) * 6;
        const dy = ((ev.clientY - (r.top + r.height / 2)) / Math.max(1, r.height / 2)) * 4;
        mag.style.setProperty("--mag-x", `${dx.toFixed(1)}px`);
        mag.style.setProperty("--mag-y", `${dy.toFixed(1)}px`);
      } else {
        resetMagnetic();
      }

      last = ev;
      if (!("pointer" in root.dataset)) root.dataset.pointer = "";
      if (!raf) raf = requestAnimationFrame(paint);
    };

    if (fine) {
      document.addEventListener("pointermove", onPointer, { passive: true });
      document.addEventListener("pointerleave", resetMagnetic, { passive: true });
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", resetMagnetic);
      cancelAnimationFrame(raf);
      countRafs.forEach((id) => cancelAnimationFrame(id));
      io?.disconnect();
      countIo?.disconnect();
      artIo?.disconnect();
      mo?.disconnect();
    };
  }, []);

  return null;
}
