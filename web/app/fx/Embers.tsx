"use client";

import { useEffect, useRef } from "react";

/**
 * The hero's living background: golden embers rising through two tilted orbit rings, with a
 * slow parallax toward the cursor. One canvas, capped at 2x DPR, paused when off screen or the
 * tab is hidden; reduced motion draws a single still frame.
 */
export function Embers({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, t = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    type P = { x: number; y: number; z: number; v: number; r: number; hue: number; ph: number };
    let ps: P[] = [];
    const seed = () => {
      const n = Math.round(Math.min(140, (w * h) / 9000));
      ps = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, z: Math.random(), v: 0.2 + Math.random() * 0.7, r: 0.6 + Math.random() * 1.8, hue: 22 + Math.random() * 22, ph: Math.random() * 6.28 }));
    };
    const size = () => {
      const r = c.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };
    const ring = (rx: number, ry: number, rot: number, alpha: number, dash: number) => {
      ctx.save();
      ctx.translate(w * 0.62 + mouse.x * 30, h * 0.48 + mouse.y * 20);
      ctx.rotate(rot);
      ctx.setLineDash([2, dash]);
      ctx.strokeStyle = `rgba(240,162,79,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      // a bright bead travelling the ring
      const a = t * 0.0004 * (dash > 9 ? -1 : 1) + rot;
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,201,138,0.95)";
      ctx.shadowColor = "#f0a24f"; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(Math.cos(a) * rx, Math.sin(a) * ry, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    const frame = () => {
      t += 16;
      mouse.x += (mouse.tx - mouse.x) * 0.04; mouse.y += (mouse.ty - mouse.y) * 0.04;
      ctx.clearRect(0, 0, w, h);
      const R = Math.min(w, h * 1.6);
      ring(R * 0.42, R * 0.14, -0.28, 0.22, 7);
      ring(R * 0.3, R * 0.1, 0.36, 0.16, 11);
      for (const p of ps) {
        if (!reduce) {
          p.y -= p.v * (0.4 + p.z);
          p.x += Math.sin(t * 0.0012 + p.ph) * 0.25;
          if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        }
        const px = p.x + mouse.x * 40 * p.z, py = p.y + mouse.y * 25 * p.z;
        const flick = 0.55 + 0.45 * Math.sin(t * 0.004 + p.ph);
        ctx.fillStyle = `hsla(${p.hue},95%,${60 + p.z * 15}%,${(0.25 + p.z * 0.6) * flick})`;
        ctx.beginPath(); ctx.arc(px, py, p.r * (0.6 + p.z), 0, Math.PI * 2); ctx.fill();
      }
      if (!reduce && visible) raf = requestAnimationFrame(frame);
    };
    const onMove = (e: PointerEvent) => { mouse.tx = e.clientX / window.innerWidth - 0.5; mouse.ty = e.clientY / window.innerHeight - 0.5; };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting && !document.hidden;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(frame);
    });
    const onVis = () => { visible = !document.hidden; cancelAnimationFrame(raf); if (visible && !reduce) raf = requestAnimationFrame(frame); };
    size(); frame();
    io.observe(c);
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener("resize", size); window.removeEventListener("pointermove", onMove); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
