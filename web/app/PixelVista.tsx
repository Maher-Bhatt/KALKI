import Image from "next/image";
import { Bolt } from "./PixelBolt";
import { horizon } from "@/lib/i18n/horizon";
import type { SiteLocale } from "@/lib/localeDetect";

export type Vista = "arcade" | "summit" | "launch" | "afterglow";

function Rocket() {
  return <g transform="translate(339 49)">
    <g className="vista-ship">
      <g className="vista-thrust">
        <path fill="#fa5938" d="M-7 56H7v15H4v10H1v7h-3v-9h-3v-9h-2z"/>
        <path fill="#fff8a1" d="M-4 57H4v11H1v6h-3v-7h-2z"/>
      </g>
      <path fill="#14152d" d="M-3 0H3v5h4v6h4v8h3v19h4v5h4v17h-6v-6h-6v6h-20v-6h-6v6h-6V43h4v-5h4V19h3v-8h4V5h4z"/>
      <path fill="#ff7346" d="M-1 4h2v4h4v6h3v5H-8v-5h3V8h4zM-12 40v11h-6v3h-2V44h4v-4zm24 0v11h6v3h2V44h-4v-4z"/>
      <path fill="#fff3df" d="M-11 19h22v32h-22z"/>
      <path fill="#ccbed1" d="M6 19h5v32H6zM-8 54H8v3H-8z"/>
      <path fill="#25213d" d="M-5 23h10v3h3v9H5v3H-5v-3h-3v-9h3z"/>
      <path fill="#59dff9" d="M-3 26h6v2h2v5H3v2h-6v-2h-2v-5h2z"/>
      <path fill="white" d="M-3 27h4v2h-4z"/>
      <path fill="#ff713e" d="M-11 44h22v5h-22z"/>
    </g>
  </g>;
}

function Shop() {
  return <>
    <g transform="translate(306 105) scale(.96)"><Bolt/></g>
    <g className="vista-star" transform="translate(397 55)">
      <path fill="#ffffb8" d="M-4-20h8v9h5v6h10v9H9v6H4v10h-8V10h-5V4h-10v-9h10v-6h5z"/>
      <path fill="#ff9d45" d="M-3-10h6v7h7v6H3v7h-6V3h-7v-6h7z"/>
    </g>
  </>;
}

/** Shared scenery. The native switch works before hydration and keeps motion local. */
export function PixelVista({ world, locale="en", quiet=false, lazy=false }: {world: Vista; locale?: SiteLocale; lazy?: boolean; quiet?: boolean}) {
  return <>
    <div className={"vista vista-"+world} aria-hidden="true">
      <div className="vista-plate">
        <Image src={"/art/"+world+".png"} width={480} height={200} unoptimized alt="" loading={lazy ? "lazy" : "eager"}/>
        {world==="afterglow" && <Image src="/art/lookout.png" width={640} height={340} unoptimized alt="" loading="eager"/>}
        <svg viewBox="0 0 480 200" shapeRendering="crispEdges">
          {world==="launch" && <Rocket/>}
          {world==="arcade" && <Shop/>}
          {world==="summit" && <>
            <g transform="translate(365 98) scale(.8)"><Bolt/></g>
            <g fill="#e9efff" opacity=".55">{[0,1,2].map(i=>
              <rect className="vista-smoke" key={i} x={344+i} y="100" width={4+i} height={4+i} style={{animationDelay:-i*1.43+"s"}}/>)}</g>
          </>}
          {world==="afterglow" && <g transform="translate(357 100) scale(.59)"><Bolt/></g>}
          {Array.from({length:world==="summit"?58:22},(_,i)=>
            <rect key={i} className={world==="summit"?"vista-snow":"vista-dust"} fill={world==="summit"?"#dcf9ff":"#ffebaf"}
              width={1+i%2} height={1+i%2} x={180+i*127%300} y={i*67%190} style={{animationDelay:-i*1.37+"s"}}/>)}
          <g fill="#fff9dc">
            {[[209,44],[278,64],[291,31],[374,29],[439,48],[246,92]].map(([x,y],i)=>
              <path className="vista-spark" key={x} d="M0-4h1v4h3v1H1v4H0V1h-3V0h3z" transform={"translate("+x+" "+y+")"} style={{animationDelay:-i*.8+"s"}}/>)}
          </g>
        </svg>
      </div>
    </div>
    {!quiet && <label className="vista-toggle">
      <input className="sr-only" type="checkbox" aria-label={horizon[locale].pause}/>
      <svg width="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
        <path d="M3 2h3v12H3zm7 0h3v12h-3z"/><path d="M3 1l11 7L3 15z"/>
      </svg>
    </label>}
  </>;
}

export function PixelSigil() {
  return <svg width="23" height="23" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="vista-sigil">
    <path d="M8 0h4v5h3v3h5v4h-5v3h-3v5H8v-5H5v-3H0V8h5V5h3z"/>
    <path d="M8 8h4v4H8z" fill="#0a1021"/>
  </svg>;
}
