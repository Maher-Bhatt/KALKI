import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { SiteLocale } from "@/lib/localeDetect";
import { horizon } from "@/lib/i18n/horizon";
import { duration, liveStart, timecode, timeline } from "./tourStory";
import { captions, controls, demoLabel } from "./tourText";
import { TourStage } from "./TourStage";
import "./tour.css";

const last = timeline.length - 1;
const number = (n: number) => String(n).padStart(2, "0");

export default function TourPlayer({ locale, live }: { locale: SiteLocale; live: boolean }) {
  const [classic, setClassic] = useState(false);
  const [time, setTime] = useState(live ? timeline[liveStart].start : 0);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const page = useRef<HTMLDivElement>(null);
  const legacy = useRef<HTMLVideoElement>(null);
  const strings = controls[locale];
  const text = captions[locale];
  const ended = time >= duration;
  const running = playing && !ended && !classic;
  const index = ended ? last : timeline.findIndex(s => time < s.start + s.duration);
  const scene = timeline[index];
  const [heading, body] = text[scene.id];
  const progress = (time - scene.start) / scene.duration;
  const jump = (i: number) => setTime(timeline[Math.min(last, Math.max(0, i))].start);

  useEffect(() => {
    if (!running) return;
    let previous = performance.now();
    const clock = window.setInterval(() => {
      const now = performance.now();
      const elapsed = (now - previous) / 1000;
      previous = now;
      setTime(t => Math.min(duration, t + elapsed));
    }, 100);
    return () => window.clearInterval(clock);
  }, [running]);

  useEffect(() => {
    const dialog = page.current?.closest("dialog");
    function visibility() {
      if (document.hidden) {
        setPlaying(false);
        legacy.current?.pause();
      }
    }
    function keys(event: KeyboardEvent) {
      if (classic || event.altKey || event.metaKey || event.ctrlKey ||
          (event.target as HTMLElement).matches("input, select, video")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        jump(index + (event.key === "ArrowLeft" ? -1 : 1));
      }
    }
    document.addEventListener("visibilitychange", visibility);
    dialog?.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      dialog?.removeEventListener("keydown", keys);
    };
  }, [classic, index]);

  const toggle = () => {
    if (ended) { jump(0); setPlaying(true); }
    else setPlaying(!playing);
  };
  const playLabel = ended ? strings.replay : running ? horizon[locale].pause : horizon[locale].play;
  return (
    <div ref={page} className="kt-player" data-paused={!running} data-section={scene.id}>
      <div className="kt-bar">
        <span className="kt-brand">KALKI</span>
        {!classic && <label className="kt-chapters">
          <span>{number(index + 1)} / {timeline.length}</span>
          <select aria-label={strings.chapters} value={index} onChange={e => jump(Number(e.target.value))}>
            {timeline.map((s, i) => <option value={i} key={s.id}>{number(i + 1)} · {text[s.id][0]}</option>)}
          </select>
        </label>}
        <button type="button" onClick={() => {setPlaying(false); setClassic(!classic);}}>
          {classic ? horizon[locale].watch : strings.original}
        </button>
      </div>
      {classic ? (
        <video className="kt-original" ref={legacy} controls playsInline aria-label={strings.original}
          poster="/reel/kalki-reel-poster.jpg" src="/reel/kalki-reel.mp4"/>
      ) : <>
        <div className="kt-frame">
          <div className="kt-copy">
            <div className="kt-label">{scene.label}</div>
            <div aria-live="polite" aria-atomic="true">
              <div key={scene.id} className="kt-caption">
                <h2>{heading}</h2>
                <p>{body}</p>
              </div>
            </div>
            {scene.id === "finish" && <div className="kt-links">
              <a href={locale === "en" ? "/download" : "/" + locale + "/download"}>{strings.get}</a>
              <a href="/KALKI-Product-Book.pdf" hrefLang="en" download="KALKI-Product-Book.pdf">PDF{locale === "en" ? "" : " · EN"} ↓</a>
            </div>}
          </div>
          <TourStage key={scene.id} scene={scene.id} progress={progress} running={running}/>
        </div>
        <div className="kt-transport">
          <input className="kt-seek" type="range" min={0} max={duration} step={0.1} value={time}
            aria-label={strings.seek} aria-valuetext={timecode(time) + " · " + heading}
            style={{ "--pct": time / duration * 100 + "%" } as CSSProperties}
            onChange={e => setTime(Number(e.target.value))}/>
          <div className="kt-keys">
            <button aria-label={strings.prev} type="button" disabled={!index} onClick={() => jump(index - 1)}>
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden><path d="M4 3v14M16 4l-8 6 8 6Z"/></svg>
            </button>
            <button className="kt-play" aria-label={playLabel} title={playLabel} type="button" onClick={toggle}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
                <path d={ended ? "M3 7V2m0 5h5M3 7a7 7 0 1 1 0 6" : running ? "M6 4h2v12H6zM12 4h2v12h-2z" : "M5 3l11 7-11 7z"}/>
              </svg>
            </button>
            <button aria-label={strings.next} type="button" disabled={index === last} onClick={() => jump(index + 1)}>
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden><path d="M16 3v14M4 4l8 6-8 6Z"/></svg>
            </button>
            <span dir="ltr">{timecode(time)} / {timecode(duration)}</span>
            <span className="kt-demo">{demoLabel[locale]}</span>
            <button className="kt-live" type="button" onClick={() => jump(liveStart)}>Live Copilot</button>
          </div>
        </div>
      </>}
    </div>
  );
}
