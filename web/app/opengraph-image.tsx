import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";
import { horizon } from "@/lib/i18n/horizon";

export const alt = "KALKI — Windows, macOS beta and Linux beta";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function plate(name: string) {
  const bytes = await readFile(join(process.cwd(), "public", "art", name));
  return "data:image/png;base64," + bytes.toString("base64");
}

/** Render locally at build time so shared links use the same sunset and product promise. */
export default async function OpenGraphImage() {
  const [sky, pines, bolt] = await Promise.all([plate("afterglow.png"), plate("lookout.png"), plate("pets/bolt-wave.png")]);
  const copy = horizon.en;
  return new ImageResponse(
    <div style={{ display:"flex", width:"100%", height:"100%", background:"#090e1d", color:"#fffaf1", fontFamily:"sans-serif" }}>
      {/* ImageResponse uses Satori, which requires plain image elements. */}
      {/* eslint-disable @next/next/no-img-element */}
      <img src={sky} alt="" width={1200} height={638} style={{position:"absolute",top:0,left:0}}/>
      <img src={pines} alt="" width={1200} height={638} style={{position:"absolute",top:0,left:0}}/>
      <img src={bolt} alt="" width={285} height={285} style={{position:"absolute",top:231,left:809}}/>
      {/* eslint-enable @next/next/no-img-element */}
      <div style={{ display:"flex", flexDirection:"column", width:"100%", justifyContent:"space-between", padding:"60px 64px", backgroundImage:"linear-gradient(90deg, #090e1d 0%, rgba(9,14,29,.96) 30%, rgba(9,14,29,0) 66%)" }}>
        <div style={{display:"flex",fontSize:28,fontWeight:700,letterSpacing:6}}>KALKI</div>
        <div style={{display:"flex",flexDirection:"column",fontSize:76,fontWeight:700,lineHeight:1.1,letterSpacing:-3}}>
          <span>{copy.first}</span><div style={{display:"flex"}}>{copy.second}<span style={{color:"#ffa15c",marginLeft:16}}>{copy.accent}</span></div>
          <span style={{fontSize:29,marginTop:30,letterSpacing:0,color:"#d7dff2"}}>AI desktop assistant</span>
        </div>
        <span style={{fontSize:24,color:"#ffb577"}}>Windows · macOS and Linux beta · v{SITE.version}</span>
      </div>
    </div>,
    size,
  );
}
