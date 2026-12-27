import { Bolt } from "./PixelBolt";

/** Use the same URL as the CSS backgrounds. Next Image appends a deployment
 * query even to unoptimized images, making browsers fetch these plates twice. */
function Scenery({ src, width, height }: { src: string; width: number; height: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- shared decorative CSS asset
  return <img src={src} width={width} height={height} alt="" loading="lazy" decoding="async" />;
}

function Railcar({x,engine=false}:{x:number;engine?:boolean}){
  return <g transform={`translate(${x} 128)`}>
    <path fill="#151330" d="M0 2h47v12H0zm4 12h7v2H4zm32 0h7v2h-7z"/>
    <path fill="#b75c6e" d="M2 1h43v11H2z"/>
    <path fill="#ffbc85" d="M3 0h41v2H3zm-1 9h43v1H2z"/>
    <path fill="#321a44" d="M2 3h43v5H2zM6-2h10v2H6zm22 0h9v2h-9z"/>
    {Array.from({length:7},(_,i)=><g key={i} transform={`translate(${4+6*i} 4)`}>
      <path d="M0 0h4v3H0z" fill={i===2?"#ff945f":"#ffe699"}/>
      {i%3===1&&<path d="M1 1h2v2H1z" fill="#69355a"/>}
    </g>)}
    {engine&&<>
      <path fill="#18162e" d="M43 2h4v2h2v3h2v3h2v4H43z"/>
      <path fill="#ff7d48" d="M43 4h4v3h2v3h2v2h-8z"/>
      <path fill="#fff6c9" d="M48 9h4v2h-4z"/>
      <path fill="#ffca68" opacity=".32" d="M52 9l33-5v9H52z"/>
    </>}
  </g>;
}

export function Crossing({city=false}:{city?:boolean}){
  return <div className={city?"passage city":"passage railway"} aria-hidden="true">
    <div>
      <Scenery src={city?"/art/midnight.png":"/art/crossing.png"} width={640} height={216}/>
      <svg viewBox="0 0 640 216" shapeRendering="crispEdges">
        {city ? <>
          {[[72,57],[270,41],[453,67],[591,43]].map(([x,y],i)=>
            <path key={x} className="beacon-light" style={{animationDelay:-i*.72+"s"}} fill="#fff8ce" d={`M${x-1} ${y-2}h3v5h-3z`}/>)}
          <g className="ferry">
            <path fill="#13152e" d="M0 164h31l-4 4H4zm4-5h21v5H4zm6-4h9v4h-9z"/>
            <path fill="#ffe4a0" d="M6 160h3v2H6zm5 0h3v2h-3zm5 0h3v2h-3zm5 0h3v2h-3zm-8-4h4v2h-4z"/>
            <path fill="#fa956a" d="M3 164h25v1H3zM0 168h-14v1H0zm-6 2h-22v1h22z"/>
          </g>
        </> : <g className="last-train">
          <Railcar x={0}/><Railcar x={48}/><Railcar x={96} engine/>
        </g>}
        {Array.from({length:24},(_,i)=><g key={i} style={{animationDelay:-.89*i+"s"}} className="river-light">
          <rect x={(city?297:412)-29+i*29%54} y={170+i*7%39} width={2+i%7} height="1" fill="#fff6b3"/>
          <path fill="#ffe2bd" d={`M${45+i*157%555} ${15+i*89%58}h1v2h2v1h-2v2h-1v-2h-2v-1h2z`}/>
        </g>)}
      </svg>
    </div>
  </div>;
}

const skies=["crossing","summit","launch","midnight","arcade","afterglow"];
// Hand-drawn sprites around (0,0). All six silhouettes stay readable at 1x.
function Relic({n}:{n:number}) {
  switch(n){
    case 0: return <>
      <path fill="#ffbc67" d="M-5-21H5v4H2v5h-4v-5h-3zm17 4h4v3h3v4h-6z"/>
      <circle fill="#f27c43" r="16"/><circle fill="#ffe8a2" cy="-1" r="15"/>
      <circle fill="#351d46" cy="-1" r="12"/>
      <path fill="#ffa45b" d="M-1-12h2v3h-2zM-1 7h2v3h-2zm9-9h3v2H8zm-19 0h3v2h-3z"/>
      <path fill="#fff6cf" className="sweep" d="M-1-8h2v9h-2z"/><path fill="#ff9062" d="M-1-2h8v2h-8z"/>
    </>;
    case 1: return <>
      <path fill="#ceffe1" d="M-3-18h6v2h6v2h7V1h-2v6h-3v4H7v3H3v3h-6v-3h-4v-3h-4V7h-3V1h-2v-15h7v-2h6z"/>
      <path fill="#1b606d" d="M0-16l13 5V1l-3 7-10 7-10-7-3-7v-12z"/>
      <path fill="#23c8a5" d="M0-14l-11 5v9l3 6 8 6z"/>
      <path fill="#baffcf" d="M-8-2h4v3h3v-3h3v-3h3v-3h4v5H6v3H3v3H0v3h-4V3h-4z"/>
    </>;
    case 2: return <>
      <path fill="#fff2ce" d="M-13-18h26v4h-26zm0 32h26v4h-26z"/>
      <path fill="#f19b66" d="M-12-14h3v28h-3zm21 0h3v28H9z"/>
      <path fill="#b69cff" d="M-8-14H8v7L2 0l6 7v7H-8V7l6-7-6-7z"/>
      <path fill="#571f77" d="M-6-13H6v5L0 0l6 7v6H-6V7l6-7-6-8z"/>
      <path fill="#fff3ae" d="M-5-7H5L0-1zM-6 13l6-5 6 5z"/>
      <path className="grain" fill="white" d="M0 0h1v3h-1z"/>
    </>;
    case 3: return <>
      <path fill="#ff835c" d="M-5-18H5v2h3V1H5v3H-5V1h-3v-17h3z"/>
      <path fill="#ffdb98" d="M-5-18h9v2H0V2h-5V0h-2v-15h2z"/>
      <path fill="#71274f" d="M-8-13h5v2h-5zm0 4h5v2h-5zm0 4h5v2h-5zm11-8h5v2H3zm0 4h5v2H3zm0 4h5v2H3z"/>
      <path fill="#fff4d0" d="M-13-6h3v9h3v3H7V3h3v-9h3V5h-3v4H2v6h7v3H-9v-3h7V9h-8V5h-3z"/>
      {[-1,1].map(s=><g key={s} transform={`scale(${s} 1)`}>{[7,14,9,4,7].map((h,i)=>
        <rect key={i} className="signal-bar" style={{animationDelay:-i*.38+"s"}} x={17+i*4} y={-5-h/2} width="2" height={h} fill="#ffdc83"/>)}</g>)}
    </>;
    case 4: return <>
      <path fill="#ffe1dc" d="M-10-3v-10h3v-4H7v4h3v10H6v-9H4v-2h-8v2h-2v9z"/>
      <path fill="#fa629f" d="M-14-4h28v19h-28z"/><path fill="#ffb7ad" d="M-14-4h28v3h-25v13h-3z"/>
      <path fill="#b02b65" d="M11-1h3v16h-28v-3h25z"/>
      <path fill="#311633" d="M-3 2h6v5H1v4h-2V7h-2z"/>
    </>;
    default:return <>
      <circle r="17" fill="#17152f"/><circle r="15" stroke="#65579a" fill="none"/>
      <circle r="12" stroke="#433d73" fill="none"/><circle r="7" fill="#ffac5d"/><circle r="2" fill="#402657"/>
      <path className="sweep" fill="#dbcbff" d="M-14-5h3v-3h2v-3h3v-2h-5v2h-2v3h-1zm22 16h3V8h3V4h-2v3h-2v2H8z"/>
      <path fill="#fff4d7" d="M16-17h6v6h-2V1h-3v4h-4v4H8V4h4V1h5v-12h-1z"/>
    </>;
  }
}

export function RelicArt({icon}:{icon:string}) {
  const n=Math.max(0,["calendar","shield","clock","bolt","lock","music"].indexOf(icon));
  return <div aria-hidden="true" className={"relic relic-"+n}>
    <Scenery src={"/art/"+skies[n]+".png"} width={480} height={200}/>
    <svg viewBox="-66 -32 132 64" shapeRendering="crispEdges">
      <g className="relic-float" style={{animationDelay:-n*.57+"s"}}><Relic n={n}/></g>
      {[-44,30,-27,46].map((x,i)=><path key={x} d={`M${x} ${[-9,-17,11,4][i]}h2v3h3v2h-3v3h-2v-3h-3v-2h3z`} fill="#fff8bf" className="river-light" style={{animationDelay:-.65*i+"s"}}/>)}
    </svg>
  </div>;
}

export function Camp(){
  return <div className="faq-camp" aria-hidden="true">
    <Scenery src="/art/summit.png" width={480} height={200}/>
    <svg viewBox="0 0 480 200" shapeRendering="crispEdges">
      <g transform="translate(361 98) scale(.85)"><Bolt/></g>
      {Array.from({length:35},(_,i)=><rect className="vista-snow" key={i} x={70+i*89%405} y={i*47%191} width="2" height="2" fill="white" style={{animationDelay:-.38*i+"s"}}/>)}
    </svg>
  </div>;
}
