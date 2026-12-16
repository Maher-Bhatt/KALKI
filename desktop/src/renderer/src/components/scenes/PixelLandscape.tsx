import afterglow from './landscapes/afterglow.png'
import lookout from './landscapes/lookout.png'
import arcade from './landscapes/arcade.png'
import summit from './landscapes/summit.png'
import launch from './landscapes/launch.png'

const plates: Record<string,string> = {
  'kalki-horizon-afterglow':afterglow, 'kalki-horizon-arcade':arcade,
  'kalki-horizon-summit':summit, 'kalki-horizon-launch':launch,
}
export const isLandscape = (edition?: string): edition is string =>
  !!edition && Object.hasOwn(plates, edition)

// The illustration and moving elements share one coordinate space so the
// reflections, chimney and launch tower stay aligned in every aspect ratio.
export function PixelLandscape({edition,compact}:{edition:string;compact:boolean}) {
  const plate = plates[edition]
  const snow = plate === summit
  return <g className="kl-horizon" shapeRendering="crispEdges" transform="scale(3.333333 4.5)">
    <image href={plate} width="480" height="200" preserveAspectRatio="none" style={{imageRendering:'pixelated'}}/>
    {plate === afterglow && <>
      <g fill="#ffd384">{Array.from({length:14},(_,i) =>
        <rect key={i} className="hz-wave" x={258+(i*37%38)} y={124+i*4} width={4+(i*5%19)} height={1}
          style={{animationDelay:-i*.71+'s'}}/>)}</g>
      <image href={lookout} width="480" height="200" preserveAspectRatio="none" style={{imageRendering:'pixelated'}}/>
      <g className="hz-flock" stroke="#48324f" strokeWidth="1.5" fill="none">
        <path d="M125 63h3v2h2v-2h3m8-6h3v2h2v-2h3m-34-7h3v2h2v-2h3"/>
      </g>
    </>}
    {plate === arcade && <g fill="#ffe9a5">
      <path className="hz-light" d="M395 39h5v12h11v5h-11v12h-5V56h-11v-5h11z"/>
      {[38,86,122,175,227,253,285].map((x,i) =>
        <path key={x} className="hz-light" style={{animationDelay:-i*.77+'s'}} d={`M${x} ${118+(i*31)%46}h2v3h-2z m5 7h2v3h-2z`}/>)}
    </g>}
    {snow && <g fill="#f1fbff">
      {[0,1,2].map(i=><rect key={i} x={343+i} y="100" width={4+i} height={4+i} className="hz-smoke" style={{animationDelay:-i*1.5+'s'}}/>)}
    </g>}
    {plate === launch && <Rocket/>}
    {Array.from({length:compact ? 12 : snow ? 48 : 26},(_,i) =>
      <rect key={i} x={(57+i*137)%478} y={(13+i*61)%(snow?194:76)} width={1+i%2} height={1}
        fill={snow?'#e8ffff':'#fff4c5'} className={snow?'hz-snow':'hz-light'} style={{animationDelay:-i*.67+'s'}}/>)}
  </g>
}
function Rocket() {
  return <g transform="translate(339 49)">
    <g className="hz-ship">
      <g className="hz-thrust">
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
