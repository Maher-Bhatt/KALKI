"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// Bolt's shell, scarf and expression are independent sprites so the face can
// look around without shifting the silhouette or resampling the landscape.
function Bolt() {
  return <g transform="translate(470 170)">
    <path fill="#180f29" opacity=".78" d="M6 83h55v3H6z"/>
    <path fill="#141328" d="M18 67h12v17H13v-6h5zm17 0h12v10h4v7H33V74h2z"/>
    <path fill="#e2d4c9" d="M20 69h7v9h-7zm17 1h8v10h-8z"/>
    <path fill="#ff9b52" d="M16 79h12v3H16zm19 0h13v3H35z"/>
    <path fill="#121126" d="M18 48h28v4h6v7h4v10h-4v3h-9v3H20v-3H9v-4H6v-8h4v-7h8z"/>
    <path fill="#d3c7cb" d="M20 52h22v19H20zm-7 3h5v10h-8v-5h3zm32 0h5v5h3v6h-8z"/>
    <path fill="#fff3d1" d="M19 53h15v16H19zm-7 3h4v5h-4z"/>
    <path fill="#ea6331" d="M9 64h7v5H9zm37 0h8v5h-8z"/>
    <path fill="#ffb34c" d="M9 63h4v3H9zm37 0h4v3h-4z"/>
    <path fill="#191b31" d="M23 58h10v9H23z"/><path fill="#50edca" d="M26 60h4v4h-4z"/>
    <g className="px-scarf">
      <path fill="#8f2c3f" d="M36 49h17v3h11v-4h12v7h-8v4H53v-3H36z"/>
      <path fill="#ff7438" d="M37 48h16v3h11v-4h12v3h-9v4H53v-1H37z"/>
    </g>
    <path fill="#d54931" d="M15 47h32v7H34v2H20v-2h-5z"/>
    <path fill="#ff973a" d="M16 49h25v3H16z"/>
    <g className="px-head">
      <path fill="#18152b" d="M28 4h3v12h-3zM26 1h7v7h-7z"/>
      <path fill="#ff8639" d="M27 1h5v5h-5z"/><path className="px-glow" fill="#ffe399" d="M27 1h3v2h-3z"/>
      <path fill="#171329" d="M14 12h35v3h5v5h3v5h5v4h2v10h-4v2h-4v4h-5v4h-6v2H14v-2H9v-4H6v-4H1v-3h-2V28h3v-3h4v-6h3v-4h5z"/>
      <path fill="#ff833e" d="M2 28h6v10H2zm53 0h6v10h-6z"/>
      <path fill="#ffcb60" d="M2 28h4v3H2zm54 0h4v3h-4z"/>
      <path fill="#beb0bf" d="M14 15h35v3h3v4h2v19h-3v3h-4v3H14v-2h-4v-5H8V22h3v-4h3z"/>
      <path fill="#fff0ce" d="M14 15h30v3h4v6h2v17h-4v4H14v-2h-4v-3H8V22h3v-4h3z"/>
      <path fill="#fffef1" d="M14 15h22v2H14v3h-3v-3h3z"/>
      <path fill="#12142a" d="M16 20h26v3h4v4h2v11h-3v4H15v-2h-3V25h2v-3h2z"/>
      <path fill="#282743" d="M17 22h23v2H18v2h-3v-2h2z"/>
      <g className="px-eyes" fill="#7cfbff">
        <path d="M18 27h4v8h-4zm15 0h4v8h-4z"/>
        <path fill="#fff" d="M18 27h3v2h-3zm15 0h3v2h-3z"/>
      </g>
      <path fill="#6beae7" d="M24 35h2v2h4v-2h2v2h-2v2h-4v-2h-2z"/>
      <path fill="#d97376" d="M15 35h4v2h-4zm22 0h4v2h-4z"/>
    </g>
  </g>;
}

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
        <Image src="/art/afterglow.png" alt="" width={640} height={340} unoptimized loading="eager" fetchPriority="high"/>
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
          <Bolt/>
          {Array.from({length:28},(_,i)=><rect key={i} className="px-firefly" x={443+i*23%145} y={214+i*11%69} width={i%3?1:2} height={i%3?1:2} fill="#ffd066" style={{animationDelay:-i*.81+"s"}}/>)}
        </svg>
      </div>
    </div>
    <button className="px-pause" type="button" onClick={()=>setPaused(!paused)} aria-label={paused?play:pause} title={paused?play:pause}>
      <svg viewBox="0 0 16 16" width="16" aria-hidden fill="currentColor"><path d={paused?"M3 1l11 7L3 15z":"M3 2h3v12H3zm7 0h3v12h-3z"}/></svg>
    </button>
  </>;
}

export function FilmButton({ label, title, back }: { label:string; title:string; back:string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  function closeFilm() {
    film.current?.pause();
    dialog.current?.close();
  }
  return <>
    <button type="button" className="px-watch" aria-haspopup="dialog" onClick={()=>{
      dialog.current?.showModal();
      void film.current?.play().catch(()=>{});
    }}><svg viewBox="0 0 20 20" fill="currentColor" width="20" aria-hidden><path d="M4 2l14 8-14 8z"/></svg>{label}</button>
    <dialog className="px-film" aria-label={title} ref={dialog} onCancel={()=>film.current?.pause()} onClose={()=>film.current?.pause()}
      onClick={e=>{ if(e.target===dialog.current)closeFilm(); }}>
      <div><span>{title}</span><button type="button" aria-label={back} onClick={closeFilm}>×</button></div>
      <video ref={film} controls playsInline muted preload="none" aria-label={title} poster="/reel/kalki-reel-poster.jpg" src="/reel/kalki-reel.mp4"/>
    </dialog>
  </>;
}
