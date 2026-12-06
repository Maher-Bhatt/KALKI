import React from 'react'
import { AbsoluteFill, Audio, Composition, Sequence, staticFile } from 'remotion'
import { B, type Cta, Finish } from './kit'
import { Hook, Moments, Notch, Outro, Pages, Pets, Reveal, Scenes, Voice } from './shots'
import { CAROUSEL, Card, Hero, STORE, StoreArt } from './stills'
import { CommentCta, DayHook, DayMoments, DayOutro, Item, NotchMusic, NumberWall, PetPick, PlanAndShield, PovHook, SceneFlip, Spin, Tease, VoiceBare, VsHook } from './shots2'

type Props = { cta: Cta; audio: boolean }
type Shot = [number, number, React.ReactNode] // start beat, beats, shot

function Cut({ shots, audio, track }: { shots: Shot[]; audio: boolean; track: string }) {
  return (
    <AbsoluteFill style={{ background: '#050407' }}>
      {shots.map(([at, len, node], i) => <Sequence key={i} from={Math.round(at * B)} durationInFrames={Math.round(len * B)}>{node}</Sequence>)}
      <Finish />
      {audio && <Audio src={staticFile(`audio/${track}.wav`)} />}
    </AbsoluteFill>
  )
}

/** The full 32 s edit (64 beats). */
function Main({ cta, audio }: Props) {
  return <Cut audio={audio} track="score-reel" shots={[
    [0, 4, <Hook />], [4, 4, <Reveal />], [8, 8, <Voice />], [16, 8, <Notch />], [24, 12, <Scenes />],
    [36, 8, <Pets />], [44, 4, <Moments />], [48, 8, <Pages />], [56, 8, <Outro cta={cta} />],
  ]} />
}

/** The 15 s story cut (30 beats). */
function Story({ cta, audio }: Props) {
  return <Cut audio={audio} track="score-story" shots={[
    [0, 4, <Hook />], [4, 4, <Reveal />], [8, 6, <Scenes step={7.5} />], [14, 6, <Pets step={7.5} />], [20, 4, <Notch />], [24, 6, <Outro cta={cta} />],
  ]} />
}

/** 2 · POV listicle, 28 s. */
function Pov({ cta, audio }: Props) {
  return <Cut audio={audio} track="score-pov" shots={[
    [0, 4, <PovHook />],
    [4, 8, <Item n={1} title="It listens." scene="rain"><VoiceBare /></Item>],
    [12, 8, <Item n={2} title="Music lives in the notch." scene="sakura"><NotchMusic /></Item>],
    [20, 8, <Item n={3} title="12 vibes."><SceneFlip step={10} /></Item>],
    [28, 8, <Item n={4} title="Plans your day. Guards your clicks." scene="golden"><PlanAndShield /></Item>],
    [36, 4, <Tease />], [40, 8, <Pets step={7.5} />], [48, 4, <Moments />], [52, 4, <CommentCta cta={cta} />],
  ]} />
}

/** 3 · Your desktop vs mine, then stop on your vibe, 24 s. */
function Vibe({ cta, audio }: Props) {
  return <Cut audio={audio} track="score-vibe" shots={[
    [0, 8, <VsHook />], [8, 8, <Spin />], [16, 12, <Scenes />], [28, 4, <NumberWall />], [32, 8, <PetPick />], [40, 8, <Outro cta={cta} />],
  ]} />
}

/** 4 · A day with KALKI: how it helps, 55 s. */
function Day({ cta, audio }: Props) {
  return <Cut audio={audio} track="score-help" shots={[[0, 8, <DayHook />], [8, 84, <DayMoments />], [92, 18, <DayOutro cta={cta} />]]} />
}

const NEW: Array<[string, React.FC<Props>, number]> = [['pov', Pov, 56], ['vibe', Vibe, 48], ['day', Day, 110]]
const SIZES: Array<[string, number, number, Cta]> = [['reel', 1080, 1920, 'web'], ['store', 1920, 1080, 'store'], ['linkedin', 1080, 1350, 'web']]

const v = { fps: 30 }
export function Root() {
  return (
    <>
      {NEW.flatMap(([name, C, beats]) => SIZES.map(([size, wd, ht, cta]) => <Composition key={name + size} id={`${name}-${size}`} component={C} durationInFrames={beats * B} width={wd} height={ht} {...v} defaultProps={{ cta, audio: true }} />))}
      <Composition id="reel" component={Main} durationInFrames={64 * B} width={1080} height={1920} {...v} defaultProps={{ cta: 'web' as Cta, audio: true }} />
      <Composition id="story" component={Story} durationInFrames={30 * B} width={1080} height={1920} {...v} defaultProps={{ cta: 'web' as Cta, audio: true }} />
      <Composition id="trailer" component={Main} durationInFrames={64 * B} width={1920} height={1080} {...v} defaultProps={{ cta: 'store' as Cta, audio: true }} />
      <Composition id="linkedin" component={Main} durationInFrames={64 * B} width={1920} height={1080} {...v} defaultProps={{ cta: 'web' as Cta, audio: true }} />
      {CAROUSEL.map((c, i) => <Composition durationInFrames={60} fps={30} key={i} id={`carousel-${i + 1}`} component={() => <><Card {...c} /><Finish vignette={0.5} /></>} width={1080} height={1350} />)}
      {STORE.map((c, i) => <Composition durationInFrames={60} fps={30} key={i} id={`store-${i + 1}`} component={() => <><Card {...c} /><Finish vignette={0.45} /></>} width={1920} height={1080} />)}
      <Composition durationInFrames={60} fps={30} id="story-still" component={() => <><Card {...CAROUSEL[0]} sub="Voice, notch, 12 live scenes and a pet that dances. Tap the link." /><Finish /></>} width={1080} height={1920} />
      <Composition durationInFrames={60} fps={30} id="linkedin-image" component={() => <><Hero cta="web" /><Finish vignette={0.5} /></>} width={1200} height={627} />
      <Composition durationInFrames={60} fps={30} id="store-poster" component={() => <><StoreArt kind="poster" /><Finish vignette={0.45} /></>} width={1440} height={2160} />
      <Composition durationInFrames={60} fps={30} id="store-box" component={() => <><StoreArt kind="box" /><Finish vignette={0.45} /></>} width={2160} height={2160} />
      <Composition durationInFrames={60} fps={30} id="store-hero" component={() => <><StoreArt kind="hero" /><Finish vignette={0.35} /></>} width={3840} height={2160} />
      <Composition durationInFrames={60} fps={30} id="store-thumbnail" component={() => <><Hero cta="store" /><Finish vignette={0.5} /></>} width={1920} height={1080} />
    </>
  )
}
