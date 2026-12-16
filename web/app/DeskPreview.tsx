"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { StudioCopy } from "@/lib/i18n/studio";
import { LiveShaderArt } from "@/components/marketplace/LiveShaderScenes";
import type { LiveThemeSpec } from "@/lib/marketplace";

type Scene = { id: string; name: string; live: LiveThemeSpec };
const tracks = ["Last Light", "Night Market", "Polar Lodge"];
const clips = ["/audio/last_light.mp3", "/audio/night_market.mp3", "/audio/polar_lodge.mp3"];
const clock = (s: number) => [Math.floor(s / 60), s % 60].map(v => String(v).padStart(2, "0")).join(":");

export function DeskPreview({ t, scenes }: { t: StudioCopy; scenes: Scene[] }) {
  const [tab, setTab] = useState(0);
  const [scene, setScene] = useState(0);
  const [seconds, setSeconds] = useState(1500);
  const [end, setEnd] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [track, setTrack] = useState(0);
  const [volume, setVolume] = useState(62);
  useEffect(() => {
    if (!end) return;
    const tick = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setEnd(0);
    }, 250);
    return () => window.clearInterval(tick);
  }, [end]);
  const audio = useRef<HTMLAudioElement>(null);
  const [unavailable,setUnavailable] = useState(false);
  const current = scenes[scene];
  function cue(index:number, start:boolean) {
    const player = audio.current;
    if (!player) return;
    setUnavailable(false);
    // One owner for src. React setting it again after play() aborts a skip.
    if (index !== track || !player.hasAttribute("src") || player.error) {
      player.src=clips[index];
      setTrack(index);
    }
    player.volume=volume / 100;
    if (start) void player.play().catch(error=>{
      if (error.name !== "AbortError") setUnavailable(true);
    });
    else player.pause();
  }
  const running = tab === 0 ? !!end : playing;
  function toggle() {
    if (tab === 1) return cue(track,!playing);
    if (!seconds) setSeconds(1500);
    setEnd(end ? 0 : Date.now() + (seconds || 1500) * 1000);
  }
  return <section className="dk-demo" id="notch" aria-label={t.demo}>
    <audio ref={audio} preload="none" onPlay={()=>setPlaying(true)}
      onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>setUnavailable(true)}/>
    <div className="dk-screen">
      <LiveShaderArt key={current.id} spec={current.live} className="absolute inset-0 size-full" />
      <div className="dk-notch">
        <div className="dk-tabs">
          {[t.focus,t.music,t.volume].map((title,i) => <button key={title} aria-pressed={tab === i} onClick={() => { if (i===0) audio.current?.pause(); setTab(i); }}>{title}</button>)}
        </div>
        <div className="dk-widget" key={tab}>
          {tab === 0 && <>
            <svg className="dk-dial" viewBox="0 0 44 44" width="44" fill="none" strokeWidth="3" aria-hidden="true">
              <circle cx="22" cy="22" r="18" stroke="#363432"/>
              <circle cx="22" cy="22" r="18" stroke="#ff915b" pathLength="1500" strokeDasharray={seconds + " 1500"} transform="rotate(-90 22 22)" />
              <path stroke="white" strokeLinecap="round" strokeWidth="2" d="M22 12v10l6 3"/>
            </svg>
            <span role="timer">{clock(seconds)}</span>
            <button aria-label={t.reset} onClick={() => { setEnd(0); setSeconds(1500); }}>↺</button>
          </>}
          {tab === 1 && <>
            <div className={"dk-vinyl" + (playing ? " spinning" : "")} />
            <span aria-live="polite">{tracks[track]}</span>
            <button aria-label={t.next} onClick={() => cue((track + 1) % tracks.length,playing)}>
              <svg width="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 4v16l13-8zm13 0h3v16h-3z"/></svg>
            </button>
          </>}
          {tab === 2 ? <>
            <input type="range" aria-label={t.volume} value={volume} onChange={e => {
              const next=Number(e.target.value);
              setVolume(next);
              if(audio.current) audio.current.volume=next/100;
            }} />
            <output>{volume}%</output>
          </> : <button aria-label={running ? t.pause : t.start} className="dk-play" onClick={toggle}>
            <svg viewBox="0 0 24 24" width="20" fill="currentColor" aria-hidden="true">
              <path d={running ? "M5 4h5v16H5zm9 0h5v16h-5z" : "M6 3v18l15-9z"} />
            </svg>
          </button>}
        </div>
      </div>
      <Image src="/art/pets/bolt-wave.png" alt="Bolt" className="dk-bolt" width={120} height={120} unoptimized />
      <div className="dk-scenes" role="group" aria-label={t.scene}>
        {scenes.map(({id,name,live},i) => <button key={id} title={name} aria-pressed={scene === i} aria-label={name} onClick={() => setScene(i)}>
          <i style={{background:"linear-gradient(145deg," + live.bgTop + "," + live.glowA + " 61%,"+live.glowB+")"}}/>
        </button>)}
        <span>{current.name}</span>
      </div>
    </div>
    <div className="dk-caption"><b>{t.demo}</b><span aria-live="polite">{tab === 1 && unavailable ? t.musicError : [t.timerHint,t.musicHint,t.volumeHint][tab]}</span></div>
  </section>;
}
