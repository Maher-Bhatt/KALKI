"""Render the 115 BPM cinematic campaign from recorded Kalki renderer frames."""

import wave


import numpy as np
from PIL import Image, ImageDraw

from render import ROOT, CAPTURE, font, run

FPS = 30
BEAT = 60 / 115
# Beat count, footage, chapter, headline, feature description, accent.
SHOTS = [
    (2, "fox", "KALKI FOR WINDOWS", "Your desktop\ncan do this?", "", "#FFCE72"),
    (2, "bolt", "KALKI FOR WINDOWS", "Your desktop\ncan do this?", "", "#FFCE72"),
    (4, "notch", "THE NOTCH", "Look up.", "Music, focus and shortcuts at the top edge.", "#FAB56A"),
    (4, "listening", "HOLD TO TALK", "Ask out loud.", "Hold your talk key to start speaking.", "#FFC187"),
    (4, "voice", "VOICE + CHAT", "Pick up in Chat.", "Use voice or type in the main window.", "#F6A9C5"),
    (4, "workspace", "PLANNER", "Catch the thought.", "Capture tasks, notes and reminders.", "#FFD68A"),
    (4, "memory", "MEMORY", "Keep the context.", "Review and manage what Kalki remembers.", "#FFC3E2"),
    (4, "routines", "ROUTINES", "Repeat less.", "Set up routines for recurring actions.", "#A6E8EF"),
    (4, "light", "APPEARANCE  /  FREE", "Follow Windows.", "Choose Light, Dark or System.", "#D8EAFE"),
    (4, "midnight", "DARK PALETTE  /  PRO", "Midnight", "Give dark mode a cooler palette.", "#A4BBFA"),
    (2, "aurora", "LIVE SCENE  /  ULTRA", "Northern Lights", "", "#7FFDE0"),
    (2, "space", "LIVE SCENE  /  ULTRA", "Deep Space", "", "#C6AFFE"),
    (2, "sakura", "LIVE SCENE  /  ULTRA", "Sakura Dusk", "", "#FFB4D4"),
    (2, "space", "LIVE SCENE  /  ULTRA", "Change the mood.", "", "#C6AFFE"),
    (4, "pets", "DESKTOP COMPANIONS", "Pick your pet.", "Choose a companion and customize its outfit.", "#FFC58D"),
    (3, "fox", "PET MOMENTS", "They dance.", "", "#FFCA82"),
    (3, "bunny", "PET MOMENTS", "They wave.", "", "#FFBEEA"),
    (3, "cat", "PET MOMENTS", "They nap.", "", "#BFC3FF"),
    (3, "bolt", "PET MOMENTS", "Bolt goes solo.", "", "#FFCA82"),
    (4, "notch", "VOICE · FOCUS · MUSIC", "A desktop\nwith personality.", "", "#FFCA82"),
    (6, "fox", "KALKI FOR WINDOWS", "Meet Kalki.", "", "#FFD894"),
]
CROPS = {
    "notch": (195, 0, 610, 258),
    "listening": (260, 0, 480, 105),
    "pets": (0, 0, 560, 365),
    "workspace": (195, 23, 990, 610),
    "voice": (195, 20, 990, 600),
    "memory": (195, 20, 990, 630),
    "routines": (235, 111, 930, 360),
    **{name: (30, 30, 420, 420) for name in ("fox", "bunny", "cat", "bolt")},
}


def frame(beat):
    return round(beat * BEAT * FPS)


def artwork(size, section, title, copy, accent, progress, clip):
    w, h = size
    vertical = h > w
    pet = clip in {"fox", "bunny", "cat", "bolt"}
    # Large, soft pool of the current scene's accent over a near-black background.
    rgb = np.array(tuple(bytes.fromhex(accent[1:])))
    y, x = np.mgrid[0:1:96j, 0:1:96j]
    halo = np.exp(-((x - (0.72 if not vertical else 0.52))**2 * 5 + (y - 0.52)**2 * 10))
    pixels = (np.array([12, 9, 17]) + halo[..., None] * rgb * 0.235).astype(np.uint8)
    image = Image.fromarray(pixels).resize(size, Image.Resampling.BICUBIC)
    draw = ImageDraw.Draw(image)
    margin = 78 if vertical else 112
    top = 282 if vertical else 162
    accent_font = font(29, True)
    draw.text((margin, top), section, fill=accent, font=accent_font)
    draw.rectangle((margin, top-30, margin+72, top-24), fill=accent)
    title_size = 112 if vertical else 95
    max_width = w - margin*2 if vertical else 730
    while draw.multiline_textbbox((0,0), title, font=font(title_size,True))[2] > max_width:
        title_size -= 1
    headline = font(title_size,True)
    title_y = top+61 if vertical else top+136
    draw.multiline_text((margin,title_y), title, font=headline, fill="#FFF5E9", spacing=-3)
    if copy:
        words = copy.split()
        lines = [""]
        detail = font(41 if vertical else 39)
        for word in words:
            trial = (lines[-1]+" "+word).lstrip()
            if draw.textlength(trial, font=detail) > max_width-12:
                lines.append(word)
            else:
                lines[-1] = trial
        bottom = draw.multiline_textbbox((margin,title_y),title,font=headline,spacing=-3)[3]
        draw.multiline_text((margin,bottom+24),"\n".join(lines),font=detail,fill="#F0DDE7",spacing=8)
    rail_y = 1530 if vertical else 922
    draw.line((margin,rail_y,w-margin,rail_y), fill="#6E546C", width=2)
    draw.line((margin,rail_y,margin+round((w-margin*2)*progress),rail_y),fill=accent,width=5)
    draw.text((margin,rail_y+24),"GETKALKI.XYZ" if title=="Meet Kalki." and vertical else "KALKI  /  WINDOWS",
              font=font(25,True),fill="#FFF5E9")
    draw.text((w-margin,rail_y+25),"PRODUCT PREVIEW",font=font(21,True),fill="#E3CEDD",anchor="ra")

    crop = CROPS.get(clip)
    with Image.open(CAPTURE/clip/"0000.jpg") as first:
        fw,fh = first.size
    if not crop:
        crop = (0,0,fw,fh)
    _,_,cw,ch = crop
    box_w,box_h = ((790 if pet else 924), 690) if vertical else ((800 if pet else 1002), 705)
    ratio = min(box_w/cw,box_h/ch)
    tw,th = 2*int(cw*ratio/2),2*int(ch*ratio/2)
    px = (w-tw)//2 if vertical else 1300-tw//2
    py = (1140 if vertical else 537)-th//2
    draw.rounded_rectangle((px-14,py-14,px+tw+14,py+th+14),radius=22,fill="#211725",outline=accent,width=2)
    return image, crop, (px,py,tw,th)


def score(path, beats):
    """Original synth bass, drum groove and edit accents at the reference tempo."""
    rate = 48000
    length = round(frame(beats)/FPS*rate)
    output = np.zeros((length,2),dtype=np.float32)
    rng = np.random.default_rng(115)
    t = np.arange(int(rate*BEAT))/rate
    tau = 2*np.pi
    n = rng.normal(size=t.size)
    kick = np.sin(tau*(50*t+2.7*(1-np.exp(-42*t)))) * np.exp(-15*t)
    clap = (n-np.roll(n,1))*np.exp(-35*t)
    hats = rng.normal(size=t.size)*np.exp(-92*t)
    roots = (55,55,65.406,49)
    cut_points = np.cumsum([0]+[shot[0] for shot in SHOTS[:-1]])
    for beat in range(beats):
        f = roots[beat//4%len(roots)]
        bass = (np.sin(tau*f*t)+0.28*np.sin(tau*2*f*t)+0.16*np.sin(tau*3*f*t))
        bass *= (1-np.exp(-24*t))*np.exp(-4*t)
        synth = sum(np.sin(tau*f*ratio*t) for ratio in (4,6,8,9.514))
        synth *= (1-np.exp(-20*t))*np.exp(-7*t)
        mono = 0.68*kick + 0.26*bass + (0.15*clap if beat%2 else 0)
        stab = synth*(0.065 if beat>=4 else 0.045)
        offbeat = np.roll(hats,len(t)//2)*0.12
        if beat in cut_points:
            stab += 0.10*np.sin(tau*880*t)*np.exp(-30*t)
        start = round(beat*BEAT*rate)
        end = min(start+len(t),length)
        output[start:end] += np.column_stack((mono+stab+offbeat,mono+stab*0.80+offbeat*1.18))[:end-start]
    fade = min(rate//3,length)
    output[-fade:] *= np.linspace(1,0,fade)[:,None]
    with wave.open(str(path),"wb") as audio:
        audio.setparams((2,2,rate,0,"NONE","not compressed"))
        audio.writeframes((np.tanh(output*1.22)*30000).astype("<i2").tobytes())


def vtt_time(seconds):
    ms = round(seconds*1000)
    return f"{ms//60000:02}:{ms//1000%60:02}.{ms%1000:03}"


def edit(folder, name, size, audio, silent=False):
    scratch = CAPTURE/"edit"/name
    scratch.mkdir(parents=True,exist_ok=True)
    total = sum(shot[0] for shot in SHOTS)
    beat = 0
    captions = ["WEBVTT\n\nNOTE Original electronic instrumental throughout.\n"]
    files = []
    for idx,(beats,clip,section,title,copy,accent) in enumerate(SHOTS):
        start = frame(beat)
        beat += beats
        count = frame(beat)-start
        if idx==len(SHOTS)-1:
            copy = "Get Kalki on Microsoft Store." if folder=="microsoft-store" else "Try Kalki at getkalki.xyz."
        image,crop,(x,y,w,h) = artwork(size,section,title,copy,accent,beat/total,clip)
        plate = scratch/f"{idx:02}.png"
        image.save(plate)
        if idx==0:
            thumb = "trailer-thumbnail.png" if folder=="microsoft-store" else "reel-cover.png"
            with Image.open(CAPTURE/clip/"0018.jpg") as cover:
                cx,cy,cw,ch = crop
                image.paste(cover.crop((cx,cy,cx+cw,cy+ch)).resize((w,h),Image.Resampling.LANCZOS),(x,y))
            image.save(ROOT/folder/thumb)
        part = scratch/f"{idx:02}.mp4"
        cx,cy,cw,ch = crop
        # A short push-in at each cut. Source motion continues under the camera move.
        filters = (
            f"[1:v]tpad=stop_mode=clone:stop_duration=0.5,crop={cw}:{ch}:{cx}:{cy},scale={w}:{h}:flags=lanczos,"
            f"zoompan=z='1+0.048*exp(-on/5)':x='iw/2-iw/zoom/2':"
            f"y='ih/2-ih/zoom/2':d=1:s={w}x{h}:fps={FPS}[ui];"
            f"[0:v][ui]overlay={x}:{y}:shortest=1,scale=out_range=tv"
        )
        run("-loop",1,"-framerate",FPS,"-i",plate,"-framerate",FPS,
            "-i",CAPTURE/clip/"%04d.jpg","-filter_complex_threads",2,
            "-filter_complex",filters,"-frames:v",count,"-an","-c:v","libx264",
            "-threads",4,"-preset","fast","-crf",17,"-pix_fmt","yuv420p",
            "-color_range","tv","-profile:v","high","-bf",2,"-g",15,part)
        files.append(part)
        captions.append(f"{vtt_time(start/FPS)} --> {vtt_time(frame(beat)/FPS)}\n{title.replace(chr(10),' ')}\n{copy}".rstrip())
    index = scratch/"cuts.txt"
    index.write_text("".join(f"file '{part.name}'\n" for part in files),encoding="ascii")
    run("-f","concat","-safe",0,"-i",index,"-i",audio,"-c:v","copy",
        "-c:a","aac","-b:a","384k","-movflags","+faststart",ROOT/folder/(name+".mp4"))
    if silent:
        run("-f","concat","-safe",0,"-i",index,"-c:v","copy","-an",
            "-movflags","+faststart",ROOT/folder/"reel-add-audio.mp4")
    else:
        (ROOT/folder/"trailer-captions.vtt").write_text("\n\n".join(captions)+"\n",encoding="utf-8")


if __name__ == "__main__":
    audio = CAPTURE/"edit"/"cinematic-score.wav"
    audio.parent.mkdir(exist_ok=True)
    score(audio,sum(shot[0] for shot in SHOTS))
    edit("instagram","reel",(1080,1920),audio,silent=True)
    edit("microsoft-store","trailer",(1920,1080),audio)


