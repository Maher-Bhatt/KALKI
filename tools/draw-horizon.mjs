// Run with node tools/draw-horizon.mjs after installing web dependencies.
// Deterministic, low resolution plates for KALKI's animated desktop landscape.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const sharp = createRequire(new URL("../web/package.json", import.meta.url))("sharp");
const W = 640, H = 340, sun = 426, horizon = 207;
let seed = 2387;
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const int = n => Math.floor(rand() * n);
const buf = Buffer.alloc(W * H * 4);
const colors = new Map();
function rgb(hex) {
  if (typeof hex !== "string") return hex;
  if (!colors.has(hex)) colors.set(hex, hex.match(/../g).map(x => parseInt(x,16)));
  return colors.get(hex);
}
const clamp = v => Math.min(1, Math.max(0, v));
const mix = (a,b,t) => rgb(a).map((x,i) => Math.round(x + (rgb(b)[i]-x) * clamp(t)));
function ramp(stops,v) {
  for (let i=1; i<stops.length; i++) {
    const [l,a]=stops[i-1], [r,b]=stops[i];
    if (v<=r) return mix(a,b,(v-l)/(r-l));
  }
  return rgb(stops.at(-1)[1]);
}
function dot(x,y,c,opacity=1) {
  x=Math.floor(x); y=Math.floor(y);
  if(x<0||y<0||x>=W||y>=H)return;
  const k=(y*W+x)*4;
  buf.set(opacity===1?rgb(c):mix(buf.subarray(k,k+3),c,opacity),k);
  buf[k+3]=255;
}
function bar(x,y,w,h,c,a) {
  for(let i=0;i<w;i++) for(let j=0;j<h;j++)dot(x+i,y+j,c,a);
}
async function save(name) {
  await sharp(buf,{raw:{width:W,height:H,channels:4}}).png({compressionLevel:9}).toFile(fileURLToPath(new URL("../web/public/art/"+name+".png",import.meta.url)));
  buf.fill(0);
}
const sky=[[0,"0a0f21"],[42,"171f44"],[84,"43457d"],[113,"8a5c96"],[142,"e67a86"],[173,"ffab68"],[207,"ffcf86"]];
for(let y=0;y<horizon;y++) for(let x=0;x<W;x++){
  const d=Math.hypot(x-sun,y-165);
  const ambient=clamp(1-Math.abs(x-sun)/300);
  let c=mix("0a1025",ramp(sky,y),ambient**0.8);
  c=mix(c,"ff9953",.63*Math.exp(-d*d/7000));
  if(d<36)c=mix("fffacc","ffd074",(y-140)/48);
  dot(x,y,c);
}
for(let i=0;i<470;i++) {
  const x=int(W),y=int(125);
  dot(x,y,"fff0dc",(.22+.73*rand())*(1-y/150));
  if(i%37===0){bar(x-1,y,3,1,"ffeac4",.42);bar(x,y-1,1,3,"ffeac4",.55)}
}
// Stepped cloud banks, lit from below. Gaps keep the solar disc visible.
function cloud(x,y,w,h,shade,light) {
  const noise=rand()*20;
  for(let i=0;i<w;i++){
    const k=i/w;
    const v=Math.sin(Math.PI*k);
    const high=v*h*(.58+.17*Math.sin(k*15+noise)+.15*Math.cos(k*24)+.08*Math.cos(k*45)+.055*rand());
    const low=Math.floor(Math.sin(k*7)*h*.1 + Math.cos(k*17)*h*.07);
    bar(x+i,y-Math.floor(high),1,Math.floor(high)+low+1,shade,.85);
    if(int(15))bar(x+i,y+low,1,int(2)+1,light,.8);
  }
  for(let j=0;j<w/11;j++) bar(x+int(w*1.35)-w*.2,y+2+int(h*.33),2+int(w/5),1,light,.5);
}
for(const [x,y,w,h] of [[250,85,98,15],[269,113,105,26],[208,137,180,30],[375,125,29,4],[458,87,56,9],[495,95,150,25],[518,132,160,26],[444,141,93,10],[357,156,54,4],[443,171,75,6],[412,186,60,3]]){
  cloud(x,y,w,h,ramp([[70,"222954"],[120,"714775"],[170,"f88465"]],y),ramp([[70,"534577"],[135,"ef8590"],[175,"ffd685"]],y));
}
for(let i=0;i<64;i++){
  const x=250+int(390), y=90+int(106);
  if(Math.abs(x-sun)>40)bar(x,y,2+int(14),1,"ffb290",.22+rand()*.35);
}
function pine(x,y,h,c,light) {
  const w=h*.22;
  bar(x-Math.floor(h/65),y-h,1+2*Math.floor(h/65),h,c);
  for(let j=1;j<h*.92;j++){
    const span=w*Math.pow(j/h,.88)*(.4+.39*((j%(h*.14))/(h*.14))+.25*rand());
    for(const s of [-1,1]){
      for(let i=0;i<=span;i++){
        const yy=y-h+j+Math.floor(i*.48);
        if(i>span*.7 && rand()<.16)continue;
        dot(x+i*s,yy,s<0&&i>span*.75&&light&&rand()>.4?light:c);
        if(i>0&&rand()>.53)dot(x+i*s,yy+1,c);
      }
    }
  }
}
// Serrated ridgelines, edge lighting and atmospheric depth.
function range(points,base,lit,shade,trees) {
  let jitter=0;
  for(let x=0;x<W;x++){
    const i=points.findIndex(([a])=>a>x);
    const [x0,y0]=points[i-1], [x1,y1]=points[i];
    jitter=jitter*.83 + rand()*3-1.5;
    const y=Math.round(y0+(y1-y0)*(x-x0)/(x1-x0)+jitter+1.25*Math.sin(x*.53));
    const near=clamp(1-Math.abs(x-sun)/165);
    const b=mix(base,shade,near*near);
    const light=(y0-y1)*(sun-x)<0;
    for(let j=y;j<horizon;j++){
      const edge=light?Math.max(0,1-(j-y)/9)*(.55+rand()*.45):0;
      dot(x,j,mix(b,lit,edge*(.3+near*.65)));
    }
    if(trees && int(3)===0)pine(x,y+3,int(trees)+4,b);
  }
}
range([[0,98],[285,116],[362,176],[385,157],[417,187],[434,190],[478,148],[485,153],[520,126],[640,110]],"5e487e","ffb275","e58073");
range([[0,128],[251,160],[326,131],[380,177],[397,183],[430,200],[471,170],[484,174],[550,121],[640,163]],"373566","f78a7e","ac566c");
range([[0,105],[283,141],[355,180],[378,184],[421,204],[440,203],[478,190],[533,156],[600,122],[640,118]],"22274e","9a5f89","714164",5);
range([[0,94],[220,136],[304,150],[351,192],[391,201],[425,218],[472,205],[538,173],[640,118]],"161c3a","53406c","482d57",12);
for(let x=280;x<595;x++){
  if((x>392&&x<456)||rand()>.44)continue;
  const h=2+int(9);
  bar(x,horizon-h,4,h,"282145");
  for(let j=1;j<h;j+=2)if(rand()<.5)bar(x+1,horizon-j,1+int(2),1,rand()>.5?"ffd587":"ff9455");
}
// Lake, with horizontal streaks under the sunset.
for(let y=horizon;y<H;y++){
  const d=y-horizon;
  const tone=ramp([[0,"a06387"],[25,"5a4878"],[65,"262959"],[118,"0b1125"]],d);
  for(let x=0;x<W;x++){
    const delta=Math.abs(x-sun);
    let c=mix(tone,"101937",delta/172);
    c=mix(c,"ff8664",(.89-d*.008)*Math.exp(-(delta**2)/(2200+d*21)));
    dot(x,y,c);
  }
  for(let j=0;j<100;j++) {
    const x=int(W);
    bar(x,y,1+int(10),1,int(3)?"131d47":"ff98ac",rand()*.28);
  }
  for(let i=0;i<12;i++){
    const x=sun+(rand()+rand()-1)*(30+d*.5);
    bar(x,y,1+int(13),1,i%2?"ffe594":"ffbc59",clamp(.84-d*.009)*rand());
  }
}
for(let i=0;i<145;i++){
  const x=308+int(205);
  if(x<395||x>458)bar(x,207+int(19),1+int(3),1,"ffb769",rand()*.7);
}
await save("afterglow");
// A separate foreground stays crisp as the sky drifts.
for(let x=0;x<W;x++){
  const y=x<395?135+x*.27+5*Math.sin(x*.07):288-(x-395)*.42;
  if(x>365&&x<510)continue;
  const c=x<395?"10142c":"15172e";
  bar(x,y,1,H-y,c);
  if(int(3)===0)pine(x,y+4,7+int(26),c);
}
for (let i=0;i<115;i++){
  const x=510+int(130);
  pine(x,285-(x-518)*.23,9+int((x-470)*.65),"11132a","362648");
}
for(const [x,y,h] of [[311,286,98],[339,282,62],[285,280,142],[366,296,50],[567,269,134],[542,266,103],[615,278,219],[595,266,137],[637,262,244]])pine(x,y,h,"0b0e20","3f2950");
for(let x=0;x<430;x++){
  const y=183+x*.3+Math.sin(x*.1)*4;
  if(int(4)===0)pine(x,y+9,12+int(45),"090e1d");
  bar(x,y,1,H-y,"090e1d");
}
for(let x=448;x<640;x++){
  const rise=Math.max(0,(x-550)*.22);
  const y=Math.round(255-rise+Math.sin(x*.053)*2+(x<477?5+9*Math.sin((477-x)*.055):0));
  const shade=["241934","16162f","2e2142","10102a"][int(4)];
  for(let j=0;j<H-y;j++){
    const side=Math.floor(j*.38+6*Math.sin(j*.07)+2*Math.sin(j*.3));
    const col=j<2?"ffab63":j<5?"b4474e":j<9?"692d52":j<15?"402340":mix(shade,"090d1b",j/48);
    bar(x+side,y+j,2,1,col);
  }
}
for(let x=449;x<640;x++){
  const y=Math.round(255-Math.max(0,(x-550)*.22)+Math.sin(x*.053)*2+(x<477?5+9*Math.sin((477-x)*.055):0));
  if(x>478&&x<529)continue;
  for(let j=0;j<3;j++){
    const h=int(x>532?13:7);
    for(let k=0;k<h;k++)dot(x+Math.floor(k*.42),y-k+2,k===h-1?"ffb458":int(2)?"86354c":"501d43");
  }
  if(int(6)===0)bar(x,y-6-int(10),2,2,"ffc066");
}
for(let i=0;i<300;i++){
  const x=448+int(190), y=263+int(45);
  if(x>475 && x<591)bar(x,y,1+int(9),1+int(2),int(3)?"0c0d20":"572848",.6);
}
for(let i=0;i<110;i++){
  const x=560+int(80);
  pine(x,303,14+int(56),"0a0c1d");
}
await save("lookout");
