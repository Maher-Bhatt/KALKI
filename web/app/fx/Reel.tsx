"use client";

import { useEffect, useRef } from "react";

export interface ReelCopy {
  label: string;
  play: string;
  pause: string;
  ariaVideo: string;
  ariaPlay: string;
  ariaPause: string;
}

export function Reel({ copy }: { copy?: ReelCopy } = {}) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="kl-reel relative overflow-hidden rounded-[24px] border border-white/10 bg-black shadow-[0_60px_160px_-50px_rgba(240,162,79,0.45)]">
      <video ref={v} controls playsInline preload="none" className="aspect-video w-full object-contain"
        aria-label={copy?.ariaVideo ?? "KALKI for Windows, voice controls and desktop companions"}
        poster="/reel/kalki-reel-poster.jpg" src="/reel/kalki-reel.mp4" />
    </div>
  );
}
