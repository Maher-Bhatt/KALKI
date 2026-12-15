// Rebuild the three original pixel landscapes with node tools/draw-vistas.mjs.
// Draw them once at build-authoring time. Only small PNGs ship to the site.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const sharp = createRequire(new URL("../web/package.json", import.meta.url))("sharp");
const width=480, height=200, pixels=Buffer.alloc(width*height*3);
let seed=142;
const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n);
const mix=(a,b,t)=>a.map((n,k)=>Math.round(n+(b[k]-n)*Math.min(1,Math.max(0,t))));
const colors=new Map();
function color(c) {
  if(typeof c!=="string")return c;
  if(!colors.has(c))colors.set(c,c.match(/../g).map(k=>parseInt(k,16)));
  return colors.get(c);
}
function paint(x,y,c,alpha=1) {
  x=Math.round(x);y=Math.round(y);
  if(x<0||y<0||x>=width||y>=height)return;
  const index=3*(x+y*width);
  pixels.set(alpha===1?color(c):mix(Array.from(pixels.subarray(index,index+3)),color(c),alpha),index);
}
function box(x,y,w,h,c,a) {
  for(let j=0;j<h;j++) for(let i=0;i<w;i++)paint(x+i,y+j,c,a);
}
function disc(x,y,r,c) {
  for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++)if(i*i+j*j<=r*r)paint(x+i,y+j,c);
}
async function save(name){
  await sharp(pixels,{raw:{width,height,channels:3}}).png({compressionLevel:9}).toFile(fileURLToPath(new URL("../web/public/art/"+name+".png",import.meta.url)));
}
function sky(stops,glow) {
  for(let y=0;y<height;y++){
    const index=stops.findIndex(([h])=>h>y);
    const [a,c]=stops[index-1],[b,d]=stops[index];
    const hue=mix(color(c),color(d),(y-a)/(b-a));
    for(let x=0;x<width;x++){
      const distance=((x-336)/127)**2+((y-99)/65)**2;
      paint(x,y,mix(hue,color(glow),.78*Math.exp(-distance)));
    }
  }
  for(let n=0;n<310;n++)paint(rand(width),rand(99),"fff7df",.18+rand(55)/100);
}
function clouds(c,warm) {
  for(let i=0;i<30;i++){
    const x=rand(width), y=42+rand(75), w=20+rand(66);
    for(let j=0;j<w;j++){
      const h=Math.floor(Math.sin(j/w*Math.PI)*(.54+.28*Math.cos(j*.21)+.12*Math.sin(j*.46))*w*.22);
      box(x+j,y-h,1,h,c,.59);
      if(rand(4))paint(x+j,y,warm,.47);
    }
    for(let k=0;k<4;k++)box(x+rand(w),y+rand(5),rand(16),1,warm,.34);
  }
}
function ridge(base,scale,c,highlight,trees=0) {
  let noise=0;
  const phase=rand(100);
  for(let x=0;x<width;x++){
    noise=noise*.83+(rand(7)-3)*.43;
    const t=x+phase, y=Math.floor(base+noise+scale*(Math.sin(t*.046)+Math.sin(t*.13)*.28+Math.sin(t*.017)*.8));
    box(x,y,1,height-y,c);
    const h=Math.floor(1+rand(3)+Math.max(0,base-y)*.28);
    box(x,y,1,h,highlight,.8);
    if(trees && !rand(3))pine(x,y+4,5+rand(trees),c);
  }
}
function pine(x,y,h,c) {
  box(x,y-h,1,h,c);
  for(let k=0;k<h*.88;k++){
    const w=Math.floor(k*.14*(.45+rand(8)/10)+k%5*.3);
    box(x-w,y-h+k,w*2+1,1,c);
  }
}
// Arcade district. Last light on glass, a striped awning and a hanging shop sign.
sky([[0,"10152f"],[65,"663d89"],[120,"e76496"],[201,"331e53"]],"ffad73");
disc(314,85,32,"ffdc94");
for(let y=85;y<116;y+=6)box(280,y,68,Math.floor((y-80)/10),"f98083",.74);
clouds("743c88","ff94ab");
for(let layer=0;layer<3;layer++){
  const ink=["76417a","442958","201935"][layer];
  for(let x=0;x<width;){
    const w=8+rand(12+layer*6),y=78+layer*20+rand(37)+Math.max(0,48-Math.abs(x-312));
    box(x,y,w,200,ink);box(x+3,y-4,w-6,5,ink);
    box(x+w-3,y-rand(16),1,20,ink);
    box(x,y,1,55,"ffb569",.5);
    for(let j=5;j+y<200;j+=6)for(let k=3;k<w-3;k+=4){
      if(!rand(3))box(x+k,y+j,2+rand(2),2,["ffba68","ff7689","a3dfff"][rand(3)],.5+rand(5)*.1);
    }
    x+=w+rand(4);
  }
}
for(let n=0;n<2;n++)for(let i=0;i<220;i++){
  const y=42+n*14+Math.sin(i*Math.PI/217)*32-i*.084;
  paint(254+i,y,"201735");
  if(i%17===0){
    box(i+254,y,1,5,"28173a");disc(i+254,y+5,2,"ffd496");paint(i+254,y+5,"fffde1");
  }
}
box(351,94,98,95,"13162e");box(357,114,85,64,"713553");box(360,119,79,51,"ff915b");
for(let k=0;k<4;k++){
  box(361+20*k,119,17,51,"ffca71");box(361+20*k,141,17,3,"7c3544");
  for(let j=0;j<3;j++)box(362+20*k+5*j,130+rand(5),4,8,"bf5146");
  box(378+k*20,118,3,53,"4d2440");
}
box(348,80,105,16,"211c38");box(353,84,95,2,"ffad63");
for(let y=0;y<20;y++){
  const size=10+y*.12;
  for(let i=0;i<10;i++)box(350+i*size-y*.6,92+y,size+1,1,i%2===0?"fd7050":"ffe2a5");
}
for(let i=0;i<10;i++){
  box(339+i*12,112,12,5,i%2===0?"b03c48":"f5b976");
  box(341+i*12,117,8,2,i%2===0?"b03c48":"f5b976");
}
box(341,172,117,15,"13162b");box(341,172,117,2,"e1725b");
for(let i=0;i<6;i++)box(358+rand(71),159+rand(6),8,9,["84425b","8f393e","3e2041"][rand(3)]);
for(let x=0;x<480;x++){
  box(x,187,1,13,"14162c");
  if(!rand(5))box(x,188+rand(12),5+rand(15),1,"ff956a",.26);
}
await save("arcade");
// High pass. Aurora ribbons, pine trees and a lamplit alpine cabin.
sky([[0,"0a1129"],[76,"1c4870"],[137,"70bfcc"],[201,"15345b"]],"a8cfee");
for(let x=0;x<480;x++)for(let i=0;i<3;i++){
  const y=42+Math.sin(x*.038+i*.4)*15+Math.cos(x*.07)*5+i*9;
  const h=20+rand(21);
  for(let j=0;j<h;j++)paint(x,y-j,i===0?"8f99ff":"67ffce",.58*(1-j/h)**2);
}
disc(388,57,18,"ecffff");
ridge(105,23,"3f6294","b6e6ff");
ridge(129,17,"253d66","6d9bbb");
ridge(146,10,"101f42","37517c",15);
for(let x=0;x<480;x++){
  const y=161+Math.sin(x*.03)*6;
  box(x,y,1,57,"82abd1");box(x,y+2,1,39,"304a75");
}
for(let x=357;x<424;x+=2)pine(x,166,rand(58)+20,"152445");
box(311,128,46,33,"261b3c");box(318,135,13,19,"cb674e");box(320,136,9,18,"ffdf83");
box(339,136,11,24,"6e3644");box(340,138,8,11,"ffb45b");box(342,105,7,25,"35233f");
for(let j=0;j<24;j++){
  box(333-j*1.33,106+j,1+j*2.66,2,"261936");
  box(331-j*1.33,105+j,4,3,"c1ebff");box(332+j*1.33,105+j,4,3,"7fa5ca");
}
for(let n=0;n<3;n++)box(287+n*6,149+n*4,2,12-n*2,"2a2543");
for(let n=0;n<5;n++)box(313-n*3,160+n*3,22,2,"ffa273",.61-n*.11);
ridge(190,6,"0a1123","182441",6);
for(let n=0;n<90;n++){const x=rand(480);if(x>405||x<257)pine(x,208,22+rand(116),"0a1229")}
await save("summit");
// Departure platform. A blue moon over the coast and the launch tower.
sky([[0,"0c1330"],[70,"39468f"],[142,"f09880"],[201,"1b2440"]],"ffcd88");
disc(379,63,26,"fff4cd");clouds("826598","ffd3a4");
ridge(133,12,"604479","c87884");
ridge(154,8,"303258","665584",8);
for(let y=158;y<201;y++){
  box(0,y,width,1,mix(color("724d7e"),color("171939"),(y-158)/35));
  for(let j=0;j<60;j++)box(rand(width),y,rand(12),1,"20234d",.36);
  for(let j=0;j<9;j++)box(340+rand(64),y,rand(18),1,"ffaf6b",.65-(y-158)*.014);
}
for(let i=0;i<6;i++){
  box(396,67+16*i,23,3,"21213c");
  for(let k=0;k<17;k++)box(398+k,67+16*i+k,2,2,"21213c");
}
box(396,66,4,107,"191833");box(416,65,4,112,"191833");
box(407,47,2,30,"1c1c33");box(406,46,4,4,"ff7353");
box(363,110,42,4,"1f2039");box(363,110,42,1,"feae61");
box(299,166,148,7,"202041");box(299,166,148,2,"fc9170");box(311,173,121,20,"14162f");
for(let k=0;k<9;k++)box(316+k*13,177,6,3,"ff955b");
ridge(193,5,"0b1023","141932");
await save("launch");
