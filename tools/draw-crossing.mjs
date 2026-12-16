// Rebuild the city and rail panoramas with node tools/draw-crossing.mjs.
// Compose on a fixed pixel grid so the train meets the rail at y=143.
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
const sharp=createRequire(new URL("../web/package.json", import.meta.url))("sharp");
const W=640,H=216,data=Buffer.alloc(W*H*3);
let state=174;
const roll=n=>Math.floor((state=state*16807%2147483647)/2147483647*n);
const palette=new Map();
function rgb(c) {
  if (typeof c!=="string") return c;
  if (!palette.has(c)) palette.set(c,c.match(/../g).map(v=>parseInt(v,16)));
  return palette.get(c);
}
const blend=(a,b,t)=>rgb(a).map((v,k)=>Math.round(v+(rgb(b)[k]-v)*Math.min(1,Math.max(0,t))));
function dot(x,y,c,t=1) {
  x=Math.round(x);y=Math.round(y);
  if(x<0||x>=W||y<0||y>=H)return;
  const i=(x+y*W)*3;
  data.set(t===1?rgb(c):blend([...data.subarray(i,i+3)],c,t),i);
}
function rect(x,y,w,h,c,t) {
  for(let v=0;v<h;v++)for(let u=0;u<w;u++)dot(x+u,y+v,c,t);
}
function disc(x,y,r,c) {
  for(let v=-r;v<=r;v++) for(let u=-r;u<=r;u++) if(u*u+v*v<=r*r)dot(x+u,y+v,c);
}
function halo(x,y,r,c) {
  for(let v=-r;v<=r;v++) for(let u=-r;u<=r;u++) dot(x+u,y+v,c,.52*Math.max(0,1-Math.hypot(u,v)/r)**2);
}
function sky(sx,sy,colors) {
  for(let y=0;y<H;y++) {
    const a=blend(colors[0],colors[1],y/83),b=blend(a,colors[2],(y-80)/51);
    for(let x=0;x<W;x++)dot(x,y,blend(b,colors[3],Math.exp(-(((x-sx)/138)**2+((y-sy)/53)**2))));
  }
  for(let n=0;n<540;n++){
    const x=roll(W),y=roll(96);
    dot(x,y,"fff9ee",.2+roll(7)/10);
    if(n%20===0){rect(x-1,y,3,1,"fff2b1");rect(x,y-2,1,5,"fff8dc");halo(x,y,7,"ffbea2")}
  }
  halo(sx,sy,70,colors[3]);disc(sx,sy,24,"fff3af");disc(sx-1,sy-1,22,"fffadc");
  for(let k=0;k<43;k++){
    const x=roll(W),y=46+roll(74),sz=3+roll(12);
    for(let n=0;n<30;n++){
      const v=roll(sz),u=roll(57)-10;
      rect(x+u,y+v,3+roll(31),1,blend(colors[1],colors[3],v/sz),.18+roll(25)/100);
    }
  }
}
function hills(base,high,c,edge){
  let noisy=0,phase=roll(300);
  for(let x=0;x<W;x++){
    noisy=noisy*.9+roll(3)-1;
    const s=x+phase,y=base+high*(Math.sin(s/49)*.47+Math.sin(s/17)*.3+Math.sin(s/8)*.15)+noisy;
    rect(x,y,1,H-y,c);rect(x,y,1,1+roll(4),edge,.52);
  }
}
function water(y,base,sx,sun){
  const reflections=Buffer.from(data);
  for(let j=y;j<H;j++){
    for(let x=0;x<W;x++){
      const i=(Math.min(639,Math.max(0,x+roll(9)-4))+W*(2*y-j-roll(3)))*3;
      dot(x,j,blend(base,[...reflections.subarray(i,i+3)],.55-(j-y)/160));
    }
    for(let k=0;k<29;k++)rect(roll(W),j,roll(15),1,k%2?sun:base,roll(23)/100);
    for(let k=0;k<6;k++)rect(sx+roll(55)-36,j,roll(19),1,sun,roll(72)/100);
  }
}
function pine(x,y,h,c) {
  rect(x-1,y-h,2,h,c);
  for(let j=4;j<h-2;j++){
    const w=Math.round(j*.17*(.65+roll(8)/12));
    rect(x-w,y-h+j,2*w+1,1,c);
  }
}
function shore(c) {
  for(let x=0;x<W;x++){
    const y=211-55*Math.exp(-((Math.min(x,W-x)/66)**2))+4*Math.sin(x*.11)+roll(4);
    rect(x,y,1,H,c);if(roll(8)===0)pine(x,y,14+roll(42),c);
  }
}
async function save(name){
  await sharp(data,{raw:{width:W,height:H,channels:3}}).png({compressionLevel:9}).toFile(fileURLToPath(new URL("../web/public/art/"+name+".png",import.meta.url)));
}
sky(413,94,["090e1d","62418b","ee7671","ffcd76"]);
hills(121,38,"99507d","ffa17d");hills(129,24,"643e75","cf6984");hills(140,24,"372958","ce6292");
for(let x=0;x<W;x+=3+roll(5)){
  const y=150+5*Math.sin(x/25);
  pine(x,y,7+roll(21),"232041");
  if(roll(2))rect(x,y-7,2,1,"ffbc66");
}
water(155,"100f31",412,"ffaf66");
for(let x=0;x<W;x+=44) {
  rect(x,143,5,21,"191434");rect(x+4,147,1,17,"c36865");
  for(let j=0;j<10;j++) {
    rect(x+3+j,154-j,3,1,"191434");rect(x-j,154-j,3,1,"191434");
  }
  for(let j=0;j<11;j++)rect(x-2+roll(4),164+j,3+roll(8),1,"181132",.84);
  rect(x+19,127,1,16,"1b163b");rect(x+16,127,7,1,"211a3b");
  rect(x+20,129,2,1,"fff9bb");halo(x+20,129,8,"ff764d");
}
rect(0,142,W,1,"ffa75a");rect(0,143,W,4,"171534");rect(0,145,W,1,"483055");
shore("080e1c");await save("crossing");

sky(307,82,["090e1d","3052af","ff619b","ffb178"]);
hills(110,26,"41377c","e267ba");
for(let layer=0;layer<3;layer++){
  for(let x=-4;x<W;){
    const w=6+roll(10+6*layer), y=84+layer*14+roll(33)+17*Math.sin(x/54)+11*Math.cos(x/11);
    const c=["47357b","1f2359","101532"][layer], edge=["ec72bc","8350a3","314478"][layer];
    rect(x,y,w,77,c);rect(x,y,w,1,edge);
    rect(x+2,y-4,w*.4,4,c);rect(x+4,y-8,1,9,c);dot(x+4,y-8,"ff6162");
    rect(x+(x>307?0:w-2),y,2,66,edge,.6);
    for(let j=3;j<154-y;j+=3)for(let k=2;k<w-2;k+=3){
      if(roll(4))rect(x+k,y+j,roll(2)+1,1,["ffe295","ffa3af","5ee3ff","757dff"][roll(4)],roll(9)/10);
    }
    if(layer===2 && roll(2)){
      const color=roll(2)?"ff517f":"4efce7";
      rect(x+1,y+5,6,20,c);rect(x+1,y+6,5,18,color,.52);
      for(let h=0;h<4;h++){rect(x+2,y+7+h*4,3,1,"fff6db");rect(x+2+roll(3),y+8+h*4,1,2,"fff6db")}
      halo(x+3,y+12,16,color);
    }
    x+=w+roll(2);
  }
}
for(const [x,y] of [[72,57],[270,41],[453,67],[591,43]]){
  for(let j=0;j<155-y;j++){
    const w=Math.floor((j/24)**1.5);
    for(const s of [-1,1])rect(x+s*w-1,y+j,2,1,"151336");
    if(j%6===0)rect(x-w-1,y+j,2*w+2,1,"262355");
  }
  rect(x-6,y+28,13,7,"11122e");rect(x-5,y+29,11,2,"ff785a");rect(x-3,y+30,6,1,"fff3c4");
  for(let i=0;i<4;i++)rect(x,y+5*i,1,3,"ff575c");
  halo(x,y,12,"ff6781");rect(x-1,y,3,2,"ffca82");
}
rect(0,155,W,4,"0a1229");
for(let k=0;k<125;k++)rect(roll(W),155,roll(4),1,roll(2)?"5ae1ff":"ffb868");
water(159,"091335",296,"ec628f");
shore("080e1d");
await save("midnight");
