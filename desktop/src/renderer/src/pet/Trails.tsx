import './trails.css'

// Small emblems follow the companion rig without taking pointer events.
// Each family uses a different path, cadence and pair of accent colours.
const motifs = {
  leaf: 'M-6 5V0L-3-4 6-6 5 3 1 6H-4L3-3Z',
  glint: 'M0-9 2-2 7 0 2 2 0 9-2 2-7 0-2-2Z',
  ember: 'M-4 5-6-1-2 1 0-8 6 1 4 6 0 8Z',
  bubble: 'M-6 0A6 6 0 1 0 6 0 6 6 0 1 0-6 0M-4 0A4 4 0 1 1 4 0 4 4 0 1 1-4 0',
  crescent: 'M3-7A7 7 0 1 0 7 4Q-4 3 3-7Z',
  gem: 'M0-9 6-1 0 8-6-1ZM0-5-2-1 0 4 2-1Z',
  note: 'M-4-6 6-8V3H0V-1H4V-5L-2-4V6H-8V2H-4Z',
  heart: 'M-7-4H-5V-6H-1V-4H1V-6H5V-4H7V1L0 8-7 1Z',
  flake:'M-1-8H1V-2L6-5 7-3 2 0 7 3 6 5 1 2V8H-1V2L-6 5-7 3-2 0-7-3-6-5-1-2Z',
  shard:'M-8 0 6-6 2 7 0 2Z',
}
const trails:Record<string,[keyof typeof motifs,string,number]> = {
  kibo:['heart','#ffaab7',4.1], pika:['glint','#ffdc54',2.5], ignis:['ember','#ff884f',2.7],
  squirt:['bubble','#64e7ff',4.7], gloom:['crescent','#b09aff',5.8], aura:['gem','#7dfff3',4],
  psy:['bubble','#ffeeb6',5.1], stark:['glint','#93f8ff',3.2], spidey:['shard','#ff897b',2.8],
  panther:['crescent','#bc93ff',4.3], mystic:['gem','#ffb86a',3.7], thor:['flake','#92caff',2.9],
  hulk:['shard','#a2ed64',4.2], merc:['heart','#ff605d',3.1], nova:['glint','#ffdfca',3.8],
  kuro:['crescent','#ffd279',5.6], draco:['ember','#ffbc65',3.1], knight:['gem','#ffe8af',5.2],
  vox:['note','#ef9eff',3.2], eva:['flake','#ffbaf4',4.8], valor:['shard','#ffbe77',3.4],
  slime:['bubble','#88ffb1',3.9], manta:['bubble','#6ccbff',6.1], shroom:['leaf','#d7fa85',4.5],
  comet:['glint','#9eabff',3.6], origami:['leaf','#ffb7d6',5],
}
export function Trails({id}:{id:string}) {
  const trail=trails[id]
  if (!trail) return null
  const [motif,color,seconds]=trail
  const family=['bubble','note','heart','ember'].includes(motif)?'rise':
    ['shard','leaf','flake'].includes(motif)?'drift':'orbit'
  return <g className="companion-trail" aria-hidden="true" pointerEvents="none">
    {[0,1,2].map(i=><g key={i} transform={`translate(${i===1?166:i===2?24:37} ${i===2?143:i===1?96:72})`}>
      <path className={family} d={motifs[motif]} fill={i===2?'#fff6d8':color} fillRule="evenodd"
        stroke="#141829" strokeWidth="1.35" strokeLinejoin="round"
        style={{animationDuration:seconds+'s',animationDelay:-i*seconds/3+'s'}}/>
    </g>)}
  </g>
}
