"use client";

import { useState, type CSSProperties } from "react";

/**
 * The open notch, drawn in the app's look, recoloured by the palette or scene you pick: in 2.2
 * the notch follows the main window's palette, accent and scene, and always shows the song that's
 * playing. Labels are generic on purpose: nothing here pretends to be a real track or account.
 */
const LOOKS = [
  { id: "ember", name: "Ember night", plan: "Free", accent: "#f0a24f", tint: "26 20 16", scene: "" },
  { id: "rose", name: "Rose Quartz", plan: "Free", accent: "#f2a1c2", tint: "38 19 31", scene: "" },
  { id: "pookie", name: "Pookie Pink", plan: "Pro", accent: "#ff6fb5", tint: "46 14 38", scene: "pookie" },
  { id: "rain", name: "Midnight Rain", plan: "Pro", accent: "#38bdf8", tint: "7 18 34", scene: "rain" },
  { id: "aurora", name: "Northern Lights", plan: "Ultra", accent: "#5eead4", tint: "4 20 28", scene: "aurora" },
] as const;

export interface NotchDemoCopy {
  nowPlaying: string;
  songTitle: string;
  lyricsHint: string;
  timer: string;
  timerLabel: string;
  holdToTalk: string;
  volume: string;
  brightness: string;
  focus: string;
  groupLabel: string;
  lookNames?: Record<string, string>;
  planLabels?: Record<"Free" | "Pro" | "Ultra", string>;
}

export function NotchDemo({ copy }: { copy?: NotchDemoCopy } = {}) {
  const [look, setLook] = useState<(typeof LOOKS)[number]>(LOOKS[0]);
  const vars = { "--a": look.accent, "--t": look.tint } as CSSProperties;
  const t = copy ?? {
    nowPlaying: "Now playing",
    songTitle: "Your song, from any player",
    lyricsHint: "♪ synced lyrics scroll here",
    timer: "Timer",
    timerLabel: "Pasta",
    holdToTalk: "Hold to talk",
    volume: "Volume",
    brightness: "Brightness",
    focus: "Focus",
    groupLabel: "Pick a palette or scene to recolour the notch",
  };
  return (
    <div style={vars}>
      <div className="relative overflow-hidden rounded-[26px] border border-white/10 bg-[rgb(var(--t))] transition-colors duration-500">
        {LOOKS.filter((l) => l.scene).map((l) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={l.id} src={`/art/scenes/${l.scene}-still.svg`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-opacity duration-500" style={{ opacity: look.id === l.id ? 0.9 : 0 }} />
        ))}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(var(--t)/0.2),rgb(var(--t)/0.75))]" />
        <div className="relative flex justify-center px-3 pb-12 pt-4 sm:px-8">
          <div className="w-full max-w-[600px] rounded-[22px] border border-white/10 bg-[rgb(var(--t)/0.72)] p-3 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl transition-colors duration-500" aria-hidden="true">
            <div className="grid grid-cols-6 gap-2.5">
              {/* Music */}
              <div className="col-span-6 flex items-center gap-3.5 rounded-2xl bg-white/[0.06] p-3 sm:col-span-4">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-xl" style={{ background: "linear-gradient(135deg, var(--a), rgb(var(--t)) 85%)" }}>
                  <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.35),transparent_55%)]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-white/50">{t.nowPlaying}</p>
                  <p className="mt-0.5 truncate text-[14px] font-medium text-white">{t.songTitle}</p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className="kl-progress h-full rounded-full" style={{ background: "var(--a)" }} /></div>
                  <p className="mt-1.5 truncate text-[12px]" style={{ color: "var(--a)" }}>{t.lyricsHint}</p>
                </div>
                <span className="kl-eq hidden h-5 items-end gap-[3px] sm:flex" style={{ color: "var(--a)" }}><i className="h-full" /><i className="h-full" /><i className="h-full" /><i className="h-full" /></span>
              </div>
              {/* Timer */}
              <div className="col-span-3 rounded-2xl bg-white/[0.06] p-3 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/50">{t.timer}</p>
                <p className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-white">09:41</p>
                <p className="text-[12px] text-white/55">{t.timerLabel}</p>
              </div>
              {/* Talk */}
              <div className="col-span-3 flex items-center gap-2.5 rounded-2xl bg-white/[0.06] p-3 sm:col-span-2">
                <span className="relative grid size-9 shrink-0 place-items-center rounded-full" style={{ background: "color-mix(in srgb, var(--a) 22%, transparent)" }}>
                  <span className="kl-pulse-ring absolute inset-0 rounded-full" style={{ background: "var(--a)" }} />
                  <svg viewBox="0 0 24 24" className="relative size-4" fill="none" stroke="var(--a)" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
                </span>
                <span className="text-[13px] text-white/85">{t.holdToTalk}</span>
              </div>
              {/* Toggles */}
              {[t.volume, t.brightness].map((label, i) => (
                <div key={label} className="col-span-3 rounded-2xl bg-white/[0.06] p-3 sm:col-span-1">
                  <p className="text-[11px] text-white/55">{label}</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full transition-colors duration-500" style={{ width: i ? "70%" : "45%", background: "var(--a)" }} /></div>
                </div>
              ))}
              <div className="col-span-6 flex items-center justify-between rounded-2xl bg-white/[0.06] px-3 py-2.5 sm:col-span-2">
                <span className="text-[12px] text-white/70">{t.focus}</span>
                <span className="flex h-5 w-9 items-center rounded-full p-0.5" style={{ background: "var(--a)" }}><span className="ml-auto size-4 rounded-full bg-white" /></span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div role="radiogroup" aria-label={t.groupLabel} className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {LOOKS.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={look.id === l.id} onClick={() => setLook(l)}
            className={`kl-press flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] ${look.id === l.id ? "border-white/30 bg-white/[0.08] text-white" : "border-white/[0.08] text-neutral-400 hover:border-white/20 hover:text-neutral-200"}`}>
            <span className="size-2.5 rounded-full" style={{ background: l.accent }} />
            {t.lookNames?.[l.id] ?? l.name}
            <span className="text-[10.5px] uppercase tracking-[0.1em] text-neutral-500">{t.planLabels?.[l.plan] ?? l.plan}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
