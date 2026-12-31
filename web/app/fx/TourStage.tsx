import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Scene } from "./tourStory";


function Sculpture({ name, running }: { name: string; running: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(false);
  const asset = "/reel/tour/" + name;
  useEffect(() => {
    const el = video.current;
    if (!el || still) return;
    if (!running) { el.pause(); return; }
    let active = true;
    void el.play().catch(() => { if (active) setStill(true); });
    return () => { active = false; el.pause(); };
  }, [running, still]);
  return <>
    <div className="kt-halo"/>
    {still ? <Image className="kt-model" unoptimized alt="" src={asset + ".webp"} width={608} height={608}/> :
      <video className="kt-model" ref={video} src={asset + ".mp4"} muted playsInline loop
        poster={asset + ".webp"} preload="none" onError={() => setStill(true)}/>}
  </>;
}

function Signal() {
  return <div className="kt-signal">{Array.from({ length: 19 }, (_, i) =>
    <i key={i} style={{ animationDelay: -i * .34 + "s", height: (28 + 70 * Math.abs(Math.sin(i * 3.72))) + "%" }} />)}</div>;
}

function Cursor({ x, y }: { x: number; y: number }) {
  return <svg className="kt-cursor" viewBox="0 0 24 28" style={{left:x+"%",top:y+"%"}}>
    <path d="M2 2L21 15L13 16L9 24Z" fill="#ffb66e" stroke="#402313" strokeWidth="1.5"/>
  </svg>;
}

function Orders({ scene, progress }: { scene: Scene; progress: number }) {
  const filtered = scene === "result" || progress > .55;
  const menu = !filtered && progress > .2;
  return <div className="kt-window">
    <div className="kt-windowBar"><strong>Orders.csv</strong><span className="kt-on">Seeing screen</span></div>
    <div className="kt-sheet" data-filtered={filtered}>
      <div><span>Order</span><span>Status ▾</span><span>Labels</span></div>
      {([["A01","Paid",6],["A02","Open",3],["A03","Paid",4],["A04","Open",2]] as const).map(([id,status,count]) =>
        <div key={id} data-open={status === "Open"}>
          <span>{id}</span><span>{status}</span><span>{count}</span>
        </div>)}
    </div>
    {menu && <div className="kt-menu">✓ &nbsp; Paid</div>}
    {scene === "sheet" && <Cursor x={filtered ? 78 : menu ? 59 : 52} y={filtered ? 84 : menu ? 47 : 28}/>}
    <div className="kt-answer" key={filtered ? "filtered" : "all"}>
      {scene === "result" ? progress < .29 ? "How many labels?" : <strong>6 + 4 = 10 labels</strong> : filtered ? "2 paid orders" : "Show only paid orders."}
    </div>
  </div>;
}

type StageProps = { scene: Scene; progress: number; running: boolean };

function Demo({ scene, progress: p, running }: StageProps) {
  const phase = Math.min(2,Math.floor(p * 3));
  switch (scene) {
    case "start": case "stop": {
      const active = scene === "start" ? p > .28 : phase < 2;
      const screen = active && (scene === "start" || phase === 0);
      return <div className="kt-window">
        <div className="kt-windowBar"><strong>Live Copilot</strong><span>Pro · Ultra</span></div>
        <div className="kt-session">
          {active ? <Signal/> : <span className="kt-ready">◉</span>}
          <strong key={String(screen)+active}>{active ? "Listening" : scene === "start" ? "Ready" : "Session ended"}</strong>
          <div><span className={active ? "kt-on" : ""}>Mic {active ? "on" : "off"}</span>
            <span className={screen ? "kt-on" : ""}>{screen ? "Seeing screen" : "Screen off"}</span></div>
        </div>
        <div className="kt-action">{active ? screen ? "Stop sharing" : "Stop Live" : "Live Copilot"}</div>
        {(scene==="start" ? !active : active) && <Cursor x={64} y={85}/>}
      </div>;
    }
    case "sheet": case "result": return <Orders scene={scene} progress={p}/>;
    case "act": return <div className="kt-window">
      <div className="kt-windowBar"><strong>Live Copilot</strong><span className="kt-on">Listening</span></div>
      <div className="kt-question">“Open File Explorer.”</div>
      {p < .32 ? <Signal/> : <div className="kt-explorer"><strong>▰ &nbsp; File Explorer</strong>
        <div>{["Documents","Music","Pictures"].map(t => <span key={t}><i/>{t}</span>)}</div></div>}
    </div>;
    case "draft": return <div className="kt-window">
      <div className="kt-windowBar"><strong>Draft only</strong><span>Live Copilot</span></div>
      <div className="kt-question">“Do not send.”</div>
      <div className="kt-typed">{"The ten labels are ready.".slice(0, Math.floor(p * 50))}<i/></div>
      <div className="kt-answer">Draft · Unsent</div>
    </div>;
    case "vision": return <div className="kt-window">
      <div className="kt-windowBar"><strong>Screen Vision</strong><span>1 frame</span></div>
      <div className="kt-toolbar">{["Edit","View","Export"].map(t=><span key={t} data-hit={t==="Export" && p>.38}>{t}</span>)}</div>
      <div className="kt-question">Where is Export?</div>
      <div className="kt-answer">{p>.38 ? "Top right, beside View." : "Reading the screenshot…"}</div>
    </div>;
    case "notch": case "music": return <div className="kt-deck" data-open={scene==="music" || p>.16 && p<.89}>
      <div className="kt-pill"><i/>KALKI<Signal/></div>
      <div className="kt-tiles">
        <div><div className="kt-disc"/><span>Aurora<small>Kevin Hartnell</small></span><strong>Ⅱ</strong></div>
        <div>Focus<strong>25:00</strong></div>
        <div><span>Volume</span><meter aria-label="Volume" min={0} max={100} value={p>.5 ? 60:33}/></div>
        <div>{scene==="music"?"Study Mode":"File shelf"}</div>
      </div>
    </div>;
    case "pets": return <div className="kt-crew" style={{"--tone":["#75e9ce","#ff9a80","#b6a7ff"][phase]} as CSSProperties}>
      <div className="kt-pill"><i/>KALKI</div>
      <div className="kt-pet" key={phase}>
        <Image unoptimized alt="" width={240} height={240} src={"/art/pets/"+["bolt-wave","cat-happy","fox-dance"][phase]+".png"}/>
      </div>
      <strong>{["Bolt","Cat","Fox"][phase]}</strong>
      <div className="kt-swatches">{["#7be4dc","#ff9785","#b7adff"].map((tone,i)=><i key={tone} style={{background:tone,outlineWidth:i===phase?2:0}}/>)}</div>
    </div>;
    case "activity": case "shield": case "routine": {
      const [title, rows] = scene==="activity" ? ["Activities",["Volume set to 40","Focus started","Review screen time"]] as const :
        scene==="shield" ? ["Shield",["Check link","Clipboard guard","Defender scan"]] as const :
        ["Study routine",["Open notes","Set volume to 40","Start focus"]] as const;
      return <div className="kt-window">
        <div className="kt-windowBar"><strong>{title}</strong><span>Windows</span></div>
        {rows.map((row,i)=><div className="kt-row" data-lit={i<=phase} key={row}>
          <span>0{i+1}</span>{row}<i>{i===phase?"●":"·"}</i>
        </div>)}
        <div className="kt-answer">{scene==="shield" ? "Review warnings" : scene==="routine" ? "Voice  /  Schedule" : "History  /  Undo"}</div>
      </div>;
    }
    case "bolt": case "mic": case "stack": case "timer": case "finish":
      return <Sculpture name={scene === "finish" ? "bolt" : scene} running={running}/>;
  }
}

export function TourStage(props: StageProps) {
  return <div aria-hidden="true" className="kt-stage" lang="en">
    <Demo {...props}/>
  </div>;
}
