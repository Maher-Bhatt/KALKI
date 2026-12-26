"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function FooterGroup({ title, children }: { title: ReactNode; children: ReactNode }) {
  const group = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = group.current;
    if (!el) return;
    const compact = window.matchMedia("(max-width: 639px)");
    const sync = () => {
      if (!el.contains(document.activeElement)) el.open = !compact.matches;
    };
    sync();
    compact.addEventListener("change", sync);
    return () => compact.removeEventListener("change", sync);
  }, []);

  return (
    <details ref={group} open className="footer-group">
      <summary>{title}</summary>
      {children}
    </details>
  );
}
