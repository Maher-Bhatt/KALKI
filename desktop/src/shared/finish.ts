import type { ThemeTokens } from './theme.ts'

const rgb = (hex: string) => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
function mix(a: string, b: string, amount: number) {
  const end = rgb(b)
  return '#' + rgb(a).map((c,i)=>Math.round(c+(end[i]-c)*amount).toString(16).padStart(2,'0')).join('')
}
function luminance(hex: string) {
  return rgb(hex).reduce((total,c,i)=>{
    const x=c/255
    return total + [0.2126,0.7152,0.0722][i]*(x<=0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4)
  },0) + 0.05
}
export function contrast(a:string,b:string) {
  const ratio=luminance(a)/luminance(b)
  return Math.max(ratio,1/ratio)
}
export function buttonInk(fill:string) {
  const dark='#110f17'
  return contrast(fill,dark)>=4.55 ? dark : contrast(fill,'#ffffff')>=4.55 ? '#ffffff' : '#000000'
}
export function readable(hex:string, surfaces:string[], light:boolean, goal=4.65) {
  if (![hex,...surfaces].every(c=>/^#[0-9a-f]{6}$/i.test(c))) return hex
  for(let i=0;i<=100;i++){
    const color=mix(hex,light?'#000000':'#ffffff',i/100)
    if(surfaces.every(bg=>contrast(bg,color)>=goal)) return color
  }
  return buttonInk(surfaces[0])
}

// Foundation, reflected light and signal colour. Keep the same hierarchy across all windows.
const materials: Record<string,string[]> = {
  'obsidian-core':['#100f11','#f2b874','#c99676'],
  'alabaster-daylight':['#fcfaf6','#994b20','#597461'],
  'nordic-slate':['#111923','#9dcbef','#84d4c3'],
  'warm-parchment':['#f8efde','#88401e','#836029'],
  'mocha-studio':['#211816','#eeb88a','#cf8d91'],
  'vampire-neon':['#180e1b','#ff7096','#b898ff'],
  'abyssal-cyan':['#05171e','#58dbe0','#79a9ff'],
  'solarized-amber':['#fff4d6','#864300','#596823'],
  'glacier-glass':['#eef6fb','#215689','#3a7688'],
  'ember-forge':['#1c100f','#ff9164','#f2cf91'],
  'linear-indigo-glass':['#111328','#acb3ff','#ac90ee'],
  'black-opal-horizon':['#090c11','#81e3cf','#c192f8'],
  'alpenglow-dusk':['#201528','#ffabc1','#d6aaf0'],
  'rosewater-editorial':['#fff3f4','#943653','#824c75'],
  'phosphor-matrix':['#07140f','#75e7a6','#7bdabd'],
}
export function finish(id:string, t:ThemeTokens, polarity:string):ThemeTokens {
  const light=polarity==='light'
  const [ground,signal,reflection]=materials[id]??[t.base,t.fil,t.accent2]
  const base=mix(ground,light?'#fffaf5':'#0c0b12',light ? 0.15 : 0.18)
  const ink=light?'#151321':'#faf8ff'
  const raised=mix(base,light?'#ffffff':reflection,light ? 0.8 : 0.095)
  const panel=mix(base,light?'#ffffff':signal,light ? 0.52 : 0.047)
  const overlay=mix(raised,light?'#ffffff':ink,.042)
  const surfaces=[base,raised,panel,overlay]
  const fil=readable(signal,surfaces,light,4.85)
  const tint=mix(ink,reflection,.11)
  const rule=(alpha:number)=>'rgba('+rgb(tint).join(', ')+', '+alpha+')'
  return {...t,base,raised,panel,overlay,float:overlay,panel2:raised,
    void:mix(base,'#000000',light ? 0.038 : 0.30),inset:mix(base,'#000000',light ? 0.026 : 0.17),
    text:tint,t2:mix(tint,base,.15),mut:readable(mix(tint,base,.32),surfaces,light,5.3),
    faint:readable(mix(tint,base,.51),surfaces,light),fil,onFil:buttonInk(fil),
    accent2:readable(reflection,surfaces,light),ok:readable(t.ok,surfaces,light),
    warn:readable(t.warn,surfaces,light),dng:readable(t.dng,surfaces,light),
    line:rule(.14),ls:rule(.09),lst:rule(.32),glassBg:'rgba('+rgb(panel).join(', ')+', 0.94)'}
}
