"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Bolt } from "./PixelBolt";

export function PixelSky({ play, pause }: { play: string; pause: string }) {
  const [paused,setPaused] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scene.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([entry]) => el.toggleAttribute("data-away", !entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  },[]);
  return <>
    <div className="px-world" ref={scene} data-still={paused || undefined} aria-hidden>
      <div className="px-scene">
        <Image src="/art/afterglow.png" alt="" fetchPriority="high" width={640} height={340} unoptimized loading="eager"/>
        <svg viewBox="0 0 640 340" shapeRendering="crispEdges">
          {[[332,54],[460,40],[374,95],[521,76],[498,112],[570,35],[302,86],[415,70],[248,40]].map(([x,y],i)=>
            <path key={x} className="px-star" fill={i%2?"#fff7de":"#ffb072"} style={{animationDelay:-i*.73+"s"}} transform={"translate("+x+" "+y+")"} d="M0 -3h1v3h2v1H1v3H0V1h-2V0h2z"/>)}
          {[0,1].map(i=><g key={i} transform={i?"translate(595 4)":"translate(457 8)"}>
            <g className="px-comet" style={{animationDelay:i?"4s":"-.4s"}}>
              {Array.from({length:20},(_,j)=><rect key={j} x={j*2} y={-j} width={2} height={1} fill="#ffe3a0" opacity={1-j/20}/>)}
              <path d="M-1 -1h3v3h-3z" fill="white"/>
            </g>
          </g>)}
          <g className="px-birds" fill="#38213e">
            {[0,1,2].map(i=><path key={i} transform={"translate("+(372+i*13)+" "+[151,144,148][i]+")"} d="M0 0h3v1h2V0h2v-1h2v2H6v1H3V1H0z"/>)}
          </g>
          {Array.from({length:44},(_,i)=><rect key={i} className="px-shimmer" x={395+i*31%58} y={209+i*13%67} width={2+i%7} height={1} fill="#ffe89d" style={{animationDelay:-i*.39+"s"}}/>)}
        </svg>
        <Image src="/art/lookout.png" alt="" width={640} height={340} unoptimized loading="eager"/>
        <svg viewBox="0 0 640 340" shapeRendering="crispEdges">
          <g transform="translate(470 170)"><Bolt/></g>
          {Array.from({length:28},(_,i)=><rect key={i} className="px-firefly" x={443+i*23%145} y={214+i*11%69} width={i%3?1:2} height={i%3?1:2} fill="#ffd066" style={{animationDelay:-i*.81+"s"}}/>)}
        </svg>
      </div>
    </div>
    <button className="px-pause" aria-pressed={paused} type="button" onClick={()=>setPaused(!paused)} aria-label={paused?play:pause} title={paused?play:pause}>
      <svg viewBox="0 0 16 16" width="16" aria-hidden fill="currentColor"><path d={paused?"M3 1l11 7L3 15z":"M3 2h3v12H3zm7 0h3v12h-3z"}/></svg>
    </button>
  </>;
}

export function FilmButton({ label, title, back }: { label:string; title:string; back:string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const [portrait, setPortrait] = useState(false);
  function closeFilm() {
    film.current?.pause();
    dialog.current?.close();
  }
  return <>
    <button type="button" className="px-watch" aria-haspopup="dialog" onClick={()=>{
      dialog.current?.showModal();
      const el = film.current;
      if (!el) return;
      if (!el.hasAttribute("poster")) el.poster = "/reel/kalki-reel-poster.jpg";
      if (el.ended) el.currentTime = 0;
      void el.play().catch(() => el.focus());
    }}><svg viewBox="0 0 20 20" fill="currentColor" width="20" aria-hidden><path d="M4 2l14 8-14 8z"/></svg>{label}</button>
    <dialog className={portrait ? "px-film px-portrait" : "px-film"} aria-label={title} ref={dialog} onCancel={()=>film.current?.pause()} onClose={()=>film.current?.pause()}
      onClick={e=>{ if(e.target===dialog.current)closeFilm(); }}>
      <div><span>{title}</span><button type="button" aria-label={back} onClick={closeFilm}>×</button></div>
      <video ref={film} controls playsInline preload="none" aria-label={title}
        onLoadedMetadata={({currentTarget: el}) => setPortrait(el.videoHeight > el.videoWidth)}
        src="/reel/kalki-reel.mp4" />
    </dialog>
  </>;
}
