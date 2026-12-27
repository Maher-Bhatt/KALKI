"use client";

import { lazy, Suspense, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { DeskPreview } from "./DeskPreview";
import type { LiveShaderArt } from "@/components/marketplace/LiveShaderScenes";

// Only defer graphics and interactive demos. Headings, links and descriptions stay in HTML.
const Desktop = lazy(() => import("./DeskPreview").then(m => ({ default: m.DeskPreview })));
const Scene = lazy(() => import("@/components/marketplace/LiveShaderScenes").then(m => ({ default: m.LiveShaderArt })));
const Train = lazy(() => import("./PixelJourney").then(m => ({ default: m.Crossing })));
const IconArt = lazy(() => import("./PixelJourney").then(m => ({ default: m.RelicArt })));
const Fire = lazy(() => import("./PixelJourney").then(m => ({ default: m.Camp })));

function Nearby({ className, frame, children, id }: {
  className: string; frame?: ReactNode; children: ReactNode; id?: string;
}) {
  const marker = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = marker.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setReady(true), 0);
      return () => window.clearTimeout(timer);
    }
    const io = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        io.disconnect();
        setReady(true);
      }
    }, { rootMargin: "550px 0px" });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  const placeholder = <div ref={marker} id={id} className={className} aria-hidden="true">{frame}</div>;
  return ready ? <Suspense fallback={placeholder}>{children}</Suspense> : placeholder;
}

export function NearbyDesktop(props: ComponentProps<typeof DeskPreview>) {
  return <Nearby className="dk-demo" id="notch" frame={<><div className="dk-screen" /><div className="dk-caption">&nbsp;</div></>}>
    <Desktop {...props} />
  </Nearby>;
}

export function NearbyScene(props: ComponentProps<typeof LiveShaderArt>) {
  return <Nearby className={props.className ?? ""}><Scene {...props} /></Nearby>;
}

export function NearbyCrossing({ city = false }: { city?: boolean }) {
  return <Nearby className={city ? "passage city" : "passage railway"} frame={<div />}>
    <Train city={city} />
  </Nearby>;
}

export function NearbyRelic({ icon }: { icon: string }) {
  return <Nearby className="relic"><IconArt icon={icon} /></Nearby>;
}

export function NearbyCamp() {
  return <Nearby className="faq-camp"><Fire /></Nearby>;
}
