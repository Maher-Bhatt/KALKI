import { PixelLandscape, isLandscape } from './PixelLandscape'
import { useId, type CSSProperties } from 'react'
import type { LiveThemeSpec } from '../../../../shared/theme'

type Family = 'alpine'|'city'|'orbit'|'bloom'|'silk'|'signal'|'prism'|'tide'
const families:Record<LiveThemeSpec['preset'],Family>={
  campfire:'alpine', blizzard:'alpine', volcano:'alpine', rain:'city', matrix:'city', synthwave:'city',
  space:'orbit', 'star-warp':'orbit', 'arc-reactor':'signal', 'cyber-hud':'signal','tactical-reticle':'signal',
  'spider-web':'prism', 'mystic-mandala':'bloom', 'lightning-storm':'prism','ember-dragon':'prism',
  'ghost-phantom':'silk','aura-pulse':'silk','voxel-world':'city','plasma-wave':'tide',
  golden:'alpine', sakura:'bloom', pookie:'bloom', aurora:'silk', ocean:'tide',
}
const sequence=(n:number)=>Array.from({length:n},(_,i)=>i)
const point=(a:number,r:number)=>[Math.cos(a)*r,Math.sin(a)*r].join(',')

// Fixed composition per pack. The same SVG is used on the web, in the notch and on the desktop.
export function LiveShaderArt({spec,mini=false,compact=false,className='size-full'}:{spec:LiveThemeSpec;mini?:boolean;compact?:boolean;className?:string}){
  const uid='art'+useId().replace(/[^\w-]/g,'')
  const {preset,bgTop,bgBottom,glowA:a,glowB:b,particleColor:p}=spec
  const family=families[preset]??'orbit'
  const seed=Array.from((spec.edition??'')+preset+a+b).reduce((n,c)=>(n*31+c.charCodeAt(0))%65521,1)
  const rand=(i:number)=>{const v=Math.sin(i*78.233+seed)*43758.5453;return v-Math.floor(v)}
  const x=1040+Math.round(rand(1)*260), y=255+Math.round(rand(2)*165)
  const url=(id:string)=>'url(#'+uid+id+')'
  const speed=Math.max(.4,Math.min(2,spec.speed??1))
  const css={background:bgBottom,'--kl-live-speed':String(1/speed)} as CSSProperties
  return <div className={(mini?'kl-scene-mini ':'kl-live-wall ')+className} style={css} aria-hidden="true">
    <svg width="100%" height="100%" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={uid+'sky'} x2=".35" y2="1"><stop stopColor={bgTop}/><stop offset=".6" stopColor={bgBottom}/><stop offset="1" stopColor={b} stopOpacity=".38"/></linearGradient>
        <linearGradient id={uid+'light'} x1=".15" y1="0" x2=".88" y2=".9"><stop stopColor={a}/><stop offset=".42" stopColor={p}/><stop offset="1" stopColor={b}/></linearGradient>
        <radialGradient id={uid+'sun'}><stop stopColor={a} stopOpacity=".72"/><stop offset=".4" stopColor={b} stopOpacity=".25"/><stop offset="1" stopColor={bgBottom} stopOpacity="0"/></radialGradient>
        <linearGradient id={uid+'veil'}><stop stopColor={bgBottom} stopOpacity=".7"/><stop offset="1" stopColor={bgBottom} stopOpacity="0"/></linearGradient>
      </defs>
      <rect width="1600" height="900" fill={url('sky')}/>
      {isLandscape(spec.edition) ? <PixelLandscape edition={spec.edition} compact={mini || compact}/> :
        spec.wallpaperUrl ? <image href={spec.wallpaperUrl} width="1600" height="900" preserveAspectRatio="xMidYMid slice"/> : <>
      <circle cx={x} cy={y} r="790" fill={url('sun')}/>
      <g opacity=".64">{sequence((mini||compact)?16:57).map(i=><circle key={i} cx={rand(i+17)*1600} cy={rand(i+85)*900} r={1+rand(i)*2.3} fill={p}/>)}</g>
      {special.has(spec.edition??'') ? <Signature spec={spec} light={url('light')}/> : <>
      {family==='alpine' && <>
        <circle cx={x} cy={y} r={100+seed%81} fill={url('light')} opacity=".85"/>
        {sequence(5).map(i=>{
          const edge=sequence(22).map(j=>[j*80,480+i*92-190*rand(i*30+j)-Math.sin(j*.48+i)*54].join(',')).join(' ')
          return <g key={i}><polygon points={'0,900 '+edge+' 1680,900'} fill={i%2?bgTop:bgBottom} opacity={.4+i*.15}/>
            <polyline points={edge} fill="none" stroke={preset==='blizzard'?'white':a} strokeWidth={i===1?5:2} opacity=".45"/></g>
        })}
        {preset==='campfire'&&sequence(18).map(i=><path key={i} transform={'translate('+(i*99)+' 880) scale('+(rand(i)*1.3+.4)+')'} fill={bgTop} d="M-55 0L-22 -70H-44L-17 -115H-30L0 -200L30 -115H17L44 -70H22L55 0Z"/>)}
      </>}
      {family==='city'&&<>
        <circle cx={x} cy={y} r="160" fill={url('light')}/>
        {sequence(2).map(row=><g key={row} opacity={row ? 1 : .48}>
          {sequence(24).map(i=>{
            const top=315+row*154+rand(i+row*47)*255
            return <g key={i} transform={'translate('+(i*72-30*row)+' '+top+')'}>
              <rect width="76" height="580" fill={row?bgTop:bgBottom}/>
              <path d="M0 220V0H75" stroke={i%2?a:b} strokeWidth="3" opacity=".6" fill="none"/>
              <path d="M15 18V186M32 18V132M50 18V240" stroke={p} strokeDasharray={preset==='matrix'?'12 9':'4 19'} opacity={rand(i)*.64} strokeWidth="6"/>
            </g>
          })}
        </g>)}
        {preset==='rain'&&sequence(28).map(i=><path key={i} d={'M'+rand(i)*1720+' '+rand(i+33)*760+'l-52 159'} stroke={p} strokeWidth="2" opacity=".55"/>)}
        {preset==='synthwave'&&<g stroke={a} strokeWidth="2"><rect y="685" width="1600" height="220" fill={bgTop}/>{sequence(18).map(i=><path key={i} d={'M800 685L'+(i*260-1400)+' 900M0 '+(685+i*i)+'h1600'}/>)}</g>}
      </>}
      {preset==='golden'&&<g stroke={a} fill="none" opacity=".56">{sequence(6).map(i=><path key={i} d={'M-40 '+(590+i*26)+'Q400 '+(520-i*16)+' 900 '+(610+i*17)+'T1700 '+(580+i*37)} strokeWidth="3"/>)}</g>}
      {preset==='blizzard'&&sequence(46).map(i=><path key={i} d={'M'+rand(i)*1660+' '+rand(i+9)*900+'l-62 31'} stroke={p} strokeWidth={2+i%5} opacity=".66"/>)}
      {preset==='volcano'&&<path d={'M550 900L'+x+' 400L1650 850V910Z'} fill={bgTop} stroke={a} strokeWidth="6"/>}
      {preset==='voxel-world'&&sequence(15).map(i=><rect key={i} x={rand(i)*1500} y={rand(i+2)*340} width={14+i*2} height={14+i*2} fill={i%2?p:b} opacity=".6"/>)}
      {preset==='matrix'&&sequence(28).map(i=><path key={i} d={'M'+(i*61)+' 0v'+(rand(i)*670)} stroke={p} strokeDasharray="5 12" strokeWidth="7" opacity=".48"/>)}
      {preset==='lightning-storm'&&<path d="M1210 -40L960 291L1060 269L834 613L956 543L706 910L1160 424L1050 460L1260 181L1140 193L1330 -20Z" fill={p} opacity=".9"/>}
      {preset==='sakura'&&<g fill={p}><path d="M1610 160Q1410 110 1220 264Q1390 45 1610 94Z"/>{sequence(24).map(i=><ellipse key={i} cx={rand(i)*1600} cy={rand(i+20)*900} rx="17" ry="7" transform={'rotate(-24 '+(rand(i)*1600)+' '+(rand(i+20)*900)+')'}/>)}</g>}
      {preset==='ghost-phantom'&&sequence(6).map(i=><path key={i} d={'M'+(700+i*145)+' 930q-160 -160 0 -390t-20 -520'} fill="none" stroke={b} strokeWidth={i*5+1} opacity=".2"/>)}
      {preset==='ocean'&&<g fill={a}>{sequence(36).map(i=><rect key={i} x={x-330+rand(i)*520} y={440+i*12} width={rand(i+10)*210} height="4" opacity=".62"/>)}</g>}
      <g transform={'translate('+x+' '+y+')'}>
        {preset==='pookie'&&sequence(9).map(i=><path key={i} transform={'rotate('+i*40+') translate(0 -350)'} d="M0 20C-98 -55 -23 -90 0 -46C23 -90 98 -55 0 20Z" fill={a}/>)}
        {preset==='star-warp'&&sequence(54).map(i=><path key={i} transform={'rotate('+i*6.667+')'} d={'M0 '+(270+rand(i)*100)+'v'+(rand(i+5)*480)} stroke={p} strokeWidth="3" opacity=".7"/>)}
        {preset==='spider-web'&&sequence(7).map(i=><polygon key={i} points={sequence(12).map(j=>point(j*Math.PI/6,90+i*70)).join(' ')} stroke={a} fill="none" strokeWidth="3"/>)}
        {preset==='tactical-reticle'&&<path d="M-790 0H-200M200 0H600M0 -500V-200M0 200V700" stroke={p} strokeWidth="5"/>}
        {preset==='aura-pulse'&&sequence(9).map(i=><circle key={i} r={i*i*8+52} stroke={p} strokeWidth="4" fill="none" opacity=".4"/>)}
        {family==='orbit'&&<g transform={'rotate('+(-12-seed%27)+')'}>
          <circle r="231" fill={url('light')}/><circle cx="-22" cy="-25" r="225" fill={bgBottom}/>
          {sequence(7).map(i=><ellipse key={i} rx={319+i*38} ry={54+i*16} stroke={i===2?p:a} strokeWidth={i===2?11:2} fill="none" opacity={.9-.095*i}/>)}
          <circle cx="340" cy="73" r="35" fill={url('light')}/>
        </g>}
        {family==='signal'&&<g fill="none" stroke={a}>
          <g className="kl-live-spin-slow">{sequence(8).map(i=><circle key={i} r={86+i*34} strokeWidth={i===4?18:3} strokeDasharray={(13+i*5)+' '+(3+i*3)} opacity={.9-i*.07}/>)}</g>
          {sequence(12).map(i=><path key={i} transform={'rotate('+i*30+')'} d="M0 -330V-370L42 -412H97" strokeWidth="3"/>)}
          <path d={preset==='arc-reactor'?'M-75 -42H75L0 82Z':'M-66 0H66M0 -66V66'} stroke={p} strokeWidth="9"/>
        </g>}
        {family==='prism'&&<g className="kl-live-spin-rev">
          {sequence(16).map(i=><path key={i} transform={'rotate('+i*22.5+')'} d={'M0 -60L-58 -190L0 -'+(260+rand(i)*220)+'L50 -190Z'} stroke={p} strokeWidth="2" fill={url('light')} opacity={.36+rand(i)*.57}/>)}
          <polygon points={sequence(6).map(i=>point(i*Math.PI/3,94)).join(' ')} fill={bgTop} stroke={a} strokeWidth="6"/>
        </g>}
        {family==='bloom'&&<g className="kl-live-spin-slow">
          {sequence(3).map(j=><g key={j} transform={'rotate('+j*31+') scale('+(1-j*.26)+')'}>
            {sequence(8).map(i=><path key={i} transform={'rotate('+i*45+')'} d="M0 0C-182 -123 -138 -295 -26 -356L0 -320L26 -356C163 -244 138 -100 0 0Z" fill={url('light')} stroke={p} strokeWidth="3" opacity=".57"/>)}</g>)}
          <circle r="34" fill={p}/>
        </g>}
      </g>
      {(family==='tide'||family==='silk')&&<g className="kl-art-drift" transform={family==='silk'?'rotate(-33 800 450)':undefined}>
        {sequence(35).map(i=><path key={i} fill="none" stroke={url('light')} strokeWidth={i%9===0?8:2.5} opacity={.25+i*.018}
          d={'M-500 '+(y+10*i)+' C120 '+(-680+44*i)+' 650 '+(1410-i*24)+' 1070 '+(y+9*i)+' S1760 '+(i*31-400)+' 2300 500'}/>)}
      </g>}
      </>}
      <g className="kl-motes" data-weather={preset} fill={p} opacity=".68">
        {sequence((mini||compact)?9:30).map(i=><path key={i} transform={'translate('+rand(i+131)*1600+' '+rand(i+204)*900+') scale('+(.3+rand(i+67)*.85)+')'}
          d={preset==='rain'||preset==='blizzard'?'M0 0l-5 28 3 0Z':preset==='sakura'?'M0 0Q-19 7 -13 19Q4 19 0 0':'M0 -8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2 -2Z'}/>)}
      </g>
      </>}
      <rect width="1600" height="900" opacity={isLandscape(spec.edition) ? .48 : 1} fill={url('veil')}/>
    </svg>
  </div>
}

const special = new Set(['monsoon-local','salt-lake','jellyfish-radio','lunar-platform','kite-festival','saffron-dunes'])
function Signature({spec,light}:{spec:LiveThemeSpec;light:string}) {
  const {edition,glowA:a,glowB:b,bgTop:sky,bgBottom:base}=spec
  if(edition==='monsoon-local') return <>
    <circle cx="1220" cy="315" r="170" fill={light}/>
    {sequence(32).map(i=><g key={i} transform={'translate('+i*54+' '+(425+105*Math.sin(i*43))+')'}>
      <rect width="56" height="610" fill={sky}/><path d="M11 13v120M33 48v210" stroke={i%3?a:b} strokeWidth="10" strokeDasharray="6 23" opacity=".6"/>
    </g>)}
    <path d="M0 634H1600M0 830H1600" stroke={b} strokeWidth="8"/>
    {sequence(8).map(i=><path key={i} transform={'translate('+i*206+' 642)'} d="M0 250V0H207V250H190V105C190 -4 16 -4 16 105V250Z" fill="#080d20"/>)}
    <g className="kl-train">{sequence(7).map(i=><g key={i} transform={'translate('+(i*182+210)+' 562)'}>
      <rect width="178" height="66" rx="13" fill={base} stroke={b} strokeWidth="4"/>
      <path d="M12 25h153" stroke={a} strokeWidth="22" strokeDasharray="20 6"/>
      <path d="M5 50H173" stroke={b} strokeWidth="6"/>
    </g>)}</g>
    <g className="kl-shower">{sequence(90).map(i=><path key={i} transform={'translate('+i*19+' '+(i*313%1100-180)+')'} d="M0 0l-27 96" stroke="#defaff" strokeWidth="2" opacity=".33"/>)}</g>
  </>
  if(edition==='jellyfish-radio')return <>{[1,.53,.34].map((size,i)=><g key={i} transform={'translate('+[1130,660,1470][i]+' '+[300,520,120][i]+') scale('+size+')'}>
    <g className="kl-bell">
      {sequence(11).map(j=><path key={j} d={'M'+(j-5)*29+' 26 q'+(j%2?100:-88)+' 80 0 175t20 '+(130+j%4*60)+'t-30 150'} fill="none" stroke={j%2?a:b} strokeWidth={j%3?4:10} opacity=".68"/>)}
      <path d="M-210 44C-220 -262 220 -262 210 44Q0 130 -210 44Z" fill={light} stroke={a} strokeWidth="5" opacity=".8"/>
      {sequence(7).map(j=><path key={j} d={'M0 -176Q'+(j-3)*63+' -100 '+(j-3)*59+' 55'} stroke="#fff" strokeWidth="3" fill="none" opacity=".52"/>)}
      <ellipse cy="47" rx="202" ry="38" fill={sky} stroke={a} strokeWidth="6"/>
    </g></g>)}</>
  if(edition==='lunar-platform')return <g transform="translate(1110 395) rotate(-23)">
    <circle r="280" fill={light}/><circle cx="-58" cy="-25" r="270" fill={sky}/>
    {sequence(3).map(i=><ellipse key={i} rx={530+i*18} ry={116+i*13} stroke={i===1?b:a} strokeWidth={i===1?9:2} fill="none"/>)}
    <g className="kl-shuttle"><rect x="-150" y="108" width="135" height="43" rx="21" stroke={a} fill={base} strokeWidth="6"/><path d="M-124 128h86" stroke={b} strokeWidth="16" strokeDasharray="14 6"/></g>
    <path d="M-560 613L-72 351H600V620Z" fill={sky} stroke={b} strokeWidth="5"/>
  </g>
  if(edition==='kite-festival')return <>
    <circle cx="1200" cy="362" r="262" fill="#fff9df"/>
    {sequence(12).map(i=><g key={i} transform={'translate('+(i*293%1580)+' '+(70+i*119%475)+') rotate('+(i%2?24:-32)+') scale('+(i===4?1.5:.32+i%4*.12)+')'}>
      <g className="kl-kite"><path d="M0 120Q160 310 0 420T15 920" stroke={b} strokeWidth="3" fill="none"/>
      <path d="M0 -120L107 0L0 132L-107 0Z" fill={i%2?b:a}/><path d="M0 -120L107 0L-107 0L0 132Z" fill="#ffe590" opacity=".86"/>
      <path d="M-107 0Q0 -67 107 0M0 -120V132" stroke={sky} strokeWidth="3" fill="none"/></g>
    </g>)}
    {sequence(23).map(i=><rect key={i} x={i*73} y={640+i*171%158} width="78" height="285" fill={i%3?a:b} opacity={.4+i%3*.18}/>)}
  </>
  const lake=edition==='salt-lake'
  return <>
    <circle cx="1120" cy="393" r="230" fill={lake?'#e26956':'#ffbd68'}/>
    {sequence(lake?3:8).map(i=><path key={i} d={'M0 '+(220+i*79)+' Q440 '+(50+137*i)+' 890 '+(402+65*i)+' T1710 '+(244+96*i)+'V920H0Z'} fill={i%2?b:a} opacity={.21+i*.065} stroke={a}/>)}
    {lake&&<rect y="475" width="1600" height="425" fill={sky}/>}
    <g className="kl-ripples" stroke={lake?a:'#ffdf9e'} opacity=".6">{sequence(28).map(i=><path key={i} d={'M'+(i*373%1300)+' '+(497+i*15)+'q180 -11 390 0'} fill="none" strokeWidth={1+i%4}/>)}</g>
    <g className="kl-flock">{sequence(8).map(i=><path key={i} transform={'translate('+(730+i*85)+' '+(125+Math.abs(4-i)*38)+') scale('+(1-i*.065)+')'} d="M-60 -19Q-22 -21 0 1Q18 -20 53 -19Q16 -9 0 12Q-12 -3 -60 -19Z" fill={lake?b:base}/>)}</g>
  </>
}
