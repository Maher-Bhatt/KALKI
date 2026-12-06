"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The showreel: real KALKI footage (the 2.3 Store trailer, silent). Plays only while on screen;
 * with reduced motion it waits for the play button.
 */
export function Reel() {
  const v = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) el.play().then(() => setPlaying(true)).catch(() => undefined);
      else { el.pause(); setPlaying(false); }
    }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const toggle = () => {
    const el = v.current;
    if (!el) return;
    if (el.paused) el.play().then(() => setPlaying(true)).catch(() => undefined);
    else { el.pause(); setPlaying(false); }
  };
  return (
    <div className="kl-reel relative overflow-hidden rounded-[24px] border border-white/10 bg-black shadow-[0_60px_160px_-50px_rgba(240,162,79,0.45)]">
      <video ref={v} src="/reel/kalki-reel.mp4" poster="/reel/kalki-reel-poster.jpg" muted loop playsInline preload="metadata" className="aspect-video w-full object-cover" aria-label="KALKI showreel: voice, the notch, live scenes and desktop pets, recorded from the app" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_60%,rgb(0_0_0/0.55))]" />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 p-4 sm:p-6">
        <span className="kl-mono-label !text-white/70">Recorded from the app · no mockups</span>
        <button type="button" onClick={toggle} className="kl-press inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[13px] font-medium text-white backdrop-blur-md hover:bg-white/20" aria-label={playing ? "Pause the showreel" : "Play the showreel"}>
          {playing
            ? <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true"><path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" fill="currentColor" /></svg>
            : <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true"><path d="M4.5 2.8 13 8l-8.5 5.2z" fill="currentColor" /></svg>}
          {playing ? "Pause" : "Play reel"}
        </button>
      </div>
    </div>
  );
}
