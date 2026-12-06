"""Compose Kalki launch art and cut the captured product-preview footage."""
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "captures"
CREAM = "#fff0df"
GOLD = "#f4b879"
MUTED = "#d5b9a4"
CROPS = {"notch": (204, 0, 592, 385), "pets": (0, 0, 560, 370)}
TITLE = "Your Windows desktop,\nwith a little company."
FEATURES = [
    ("home", "Ask by voice", "Hold your talk key to speak to Kalki.", "voice"),
    ("notch", "The desktop notch", "Reach focus, music and shortcuts from the top edge.", "notch"),
    ("pets", "Make it your own", "Pick a desktop companion and customize its outfit.", "pets"),
    ("planner", "Capture what’s next", "Keep quick notes and tasks in your planner.", "workspace"),
]
FONT_DIR = Path("C:/Windows/Fonts")


def font(size, bold=False):
    return ImageFont.truetype(str(FONT_DIR / ("segoeuib.ttf" if bold else "segoeui.ttf")), size)


def backdrop(w, h):
    small = Image.new("RGB", (120, 120))
    small.putdata([
        tuple(int(a + (b-a)*max(0, 1-((x-90)**2+(y-34)**2)**0.5/100)**2)
              for a,b in zip((15,11,13),(96,49,35)))
        for y in range(120) for x in range(120)
    ])
    return small.resize((w,h),Image.Resampling.BICUBIC)


def layout(folder, name, size, headline, sub, key, footer="getkalki.xyz"):
    w,h = size
    canvas = backdrop(w,h)
    draw = ImageDraw.Draw(canvas)
    vertical = h>w
    margin = round(w*0.065)
    top = int(h*(0.14 if h/w>1.6 else 0.09))
    font_size = round(w*(0.078 if vertical else 0.050))
    text_width= w-2*margin if vertical else round(w*0.35)
    draw.rounded_rectangle((margin,top,margin+26,top+26),radius=7,fill=GOLD)
    draw.text((margin+39,top-6),"KALKI  /  WINDOWS",font=font(30,True),fill=GOLD)

    def wrap(value, face):
        lines=[]
        for paragraph in value.splitlines():
            line=""
            for word in paragraph.split():
                trial=f"{line} {word}".strip()
                if line and draw.textlength(trial,font=face)>text_width:
                    lines.append(line)
                    line=word
                else:
                    line=trial
            lines.append(line)
        return "\n".join(lines)

    title_y=top+(58 if vertical else round(h*0.19))
    title_font=font(font_size,True)
    headline=wrap(headline,title_font)
    draw.multiline_text((margin,title_y),headline,font=title_font,fill=CREAM,spacing=3)
    bottom=draw.multiline_textbbox((margin,title_y),headline,font=title_font,spacing=3)[3]
    sub_font=font(round(w*(0.034 if vertical else 0.024)))
    sub=wrap(sub,sub_font)
    draw.multiline_text((margin,bottom+22),sub,font=sub_font,fill=MUTED,spacing=8)
    sub_bottom=draw.multiline_textbbox((margin,bottom+22),sub,font=sub_font,spacing=8)[3]
    footer_y=round(h*(0.82 if h/w>1.6 else 0.90))
    if vertical:
        left, y, available_width=margin,sub_bottom+32,w-2*margin
    else:
        left, y, available_width=round(w*0.46),round(h*0.12),round(w*0.475)
    preview = Image.open(CAPTURE/f"{key}.png").convert("RGB")
    if key in CROPS:
        crop_x,crop_y,width,height=CROPS[key]
        preview=preview.crop((crop_x,crop_y,crop_x+width,crop_y+height))
    bounds=(available_width,footer_y-y-44)
    placed=ImageOps.contain(preview,bounds,Image.Resampling.LANCZOS)
    x=left+(available_width-placed.width)//2
    y+=(bounds[1]-placed.height)//2
    draw.rounded_rectangle((x-12,y-12,x+placed.width+12,y+placed.height+12),radius=17,fill="#211813",outline="#a76c45",width=2)
    canvas.paste(placed,(x,y))
    if footer:
        draw.line((margin,footer_y-15,w-margin,footer_y-15),fill="#79503b",width=2)
        draw.text((margin,footer_y),footer,font=font(round(w*0.025),True),fill=CREAM)
        draw.text((w-margin,footer_y+5),"PRODUCT PREVIEW",font=font(round(w*0.016),True),fill=MUTED,anchor="ra")
    (ROOT/folder).mkdir(exist_ok=True)
    out=ROOT/folder/(name+".png")
    canvas.save(out)
    return out,(x,y,placed.width,placed.height)


def run(*args):
    subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y",*map(str,args)],check=True)


def edit(folder,name,size,scenes):
    scratch=ROOT/"captures"/"edit"
    scratch.mkdir(exist_ok=True)
    parts=[]
    for index,(key,title,sub,clip) in enumerate(scenes):
        plate, (x,y,w,h)=layout("captures/edit",f"{name}-{index}",size,title,sub,key)
        part=scratch/f"{name}-{index}.mp4"
        crop = ""
        if key in CROPS:
            left, top, width, height = CROPS[key]
            crop = f"crop={width}:{height}:{left}:{top},"
        filters=f"[1:v]{crop}scale={w}:{h}[ui];[0:v][ui]overlay={x}:{y}:shortest=1"
        run("-loop","1","-framerate",30,"-i",plate,"-framerate",30,
            "-i",CAPTURE/clip/"%04d.jpg","-filter_complex_threads",2,"-filter_complex",filters,
            "-t",5,"-an","-c:v","libx264","-threads",3,"-preset","fast","-crf",17,
            "-pix_fmt","yuv420p","-profile:v","high","-bf",2,"-g",15,part)
        parts.append(part)
    listing=scratch/f"{name}.txt"
    listing.write_text("".join(f"file '{part.name}'\n" for part in parts),encoding="ascii")
    audio=ROOT/"captures"/"score.wav"
    score(audio,5*len(parts))
    run("-f","concat","-safe",0,"-i",listing,"-i",audio,"-c:v","copy",
        "-c:a","aac","-b:a","384k","-movflags","+faststart",ROOT/folder/(name+".mp4"))


def score(path,duration):
    import math
    import struct
    import wave

    rate=48000
    chords=((110,164.81,220,261.63),(87.31,130.81,174.61,220),
            (130.81,196,261.63,329.63),(98,146.83,196,246.94))
    frames=bytearray()
    for i in range(rate*duration):
        t=i/rate
        local=t%5
        chord=chords[int(t//5)%4]
        volume=min(1, t/0.5,(duration-t)/0.8)
        pad=sum(math.sin(2*math.pi*f*t)*0.023 for f in chord)*min(1,local/0.32,(5-local)/0.32)
        step=int(t*2)%4
        pulse=math.sin(2*math.pi*chord[step]*2*t)*math.exp(-7*(t%0.5))*0.05
        sample=int((pad+pulse)*volume*32767)
        frames.extend(struct.pack("<hh",sample,sample))
    with wave.open(str(path),"wb") as out:
        out.setparams((2,2,rate,0,"NONE","not compressed"))
        out.writeframes(frames)


def main():
    lead=("notch",TITLE,"Voice, a desktop notch and a companion of your own.","notch")
    end=("pets","Meet Kalki.","Explore the Windows desktop companion at getkalki.xyz.","pets")
    layout("instagram","story",(1080,1920),TITLE,lead[2],"pets")
    layout("instagram","reel-cover",(1080,1920),"Meet Kalki.",lead[2],"notch")
    layout("instagram","carousel-01",(1080,1350),TITLE,lead[2],"home")
    for i,(key,title,sub,_) in enumerate(FEATURES,2):
        layout("instagram",f"carousel-{i:02d}",(1080,1350),title,sub,key)
    layout("linkedin","launch-post",(1200,627),"Meet Kalki for Windows.",lead[2],"notch")
    for key,title,sub,_ in FEATURES:
        layout("microsoft-store",key,(1920,1080),title,sub,key,"KALKI FOR WINDOWS")
    layout("microsoft-store","trailer-thumbnail",(1920,1080),"Meet Kalki for Windows.",lead[2],"pets","KALKI FOR WINDOWS")
    if "--stills-only" in sys.argv:
        return
    edit("instagram","reel",(1080,1920),[lead,FEATURES[0],FEATURES[2],end])
    edit("microsoft-store","trailer",(1920,1080),[lead,FEATURES[3],FEATURES[2],end])
    edit("linkedin","product-demo",(1280,720),[lead,FEATURES[3],FEATURES[2],end])
    edit("instagram","story-video",(1080,1920),[lead,FEATURES[2],end])


if __name__ == "__main__":
    main()


