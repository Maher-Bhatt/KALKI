/**
 * KALKI 2.1 social images, drawn from the app's own art (pets and scenes).
 * Build: see marketing/version-2.1/README.md. Pick a poster with ?p=story, ?p=x or ?p=linkedin.
 * Copy is factual: features that ship in 2.1, no numbers or quotes we can't stand behind.
 */
import { createRoot } from 'react-dom/client'
import { Bolt } from '../../../desktop/src/renderer/src/pet/Bolt'
import { SceneArt } from '../../../desktop/src/renderer/src/components/SceneBackdrop'
import type { SceneId } from '../../../desktop/src/shared/theme'

const FONT = '"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif'

function Backdrop({ scene, veil, align }: { scene: SceneId; veil: string; align?: 'xMidYMid' | 'xMaxYMid' }) {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <SceneArt scene={scene} className="poster-scene" align={align} />
      <div style={{ position: 'absolute', inset: 0, background: veil }} />
    </div>
  )
}

const Wordmark = ({ size }: { size: number }) => (
  <div style={{ fontWeight: 800, letterSpacing: '0.22em', fontSize: size, color: '#fff' }}>KALKI</div>
)

function Pill({ children, accent }: { children: string; accent: string }) {
  return (
    <span style={{ display: 'inline-block', padding: '10px 20px', borderRadius: 999, background: 'rgba(255,255,255,0.1)', border: `1.5px solid ${accent}66`, color: '#fff', backdropFilter: 'blur(10px)' }}>
      {children}
    </span>
  )
}

const PETS: Array<[string, string]> = [['bolt', 'wave'], ['cat', 'happy'], ['dog', 'celebrate'], ['fox', 'smirk'], ['bunny', 'laugh'], ['panda', 'idle']]

function Story() {
  const accent = '#ff8fab'
  return (
    <div style={{ width: 1080, height: 1920, position: 'relative', fontFamily: FONT, color: '#fff', overflow: 'hidden' }}>
      <Backdrop scene="sakura" veil="linear-gradient(180deg, rgba(10,8,20,0.55) 0%, rgba(10,8,20,0.2) 45%, rgba(10,8,20,0.75) 100%)" />
      <div style={{ position: 'absolute', inset: 0, padding: '120px 80px', display: 'flex', flexDirection: 'column' }}>
        <Wordmark size={40} />
        <div style={{ marginTop: 70, fontSize: 132, fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.03em' }}>
          Meet the<br /><span style={{ color: accent }}>whole crew.</span>
        </div>
        <div style={{ marginTop: 36, fontSize: 40, lineHeight: 1.35, color: 'rgba(255,255,255,0.86)', maxWidth: 860 }}>
          KALKI 2.1 brings a cat, a dog, a fox, a bunny and a panda to your Windows desktop.
        </div>
        <div style={{ marginTop: 'auto', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', rowGap: 10, justifyItems: 'center' }}>
          {PETS.map(([s, pose]) => <Bolt key={s} species={s} pose={pose as never} size={290} paused />)}
        </div>
        <div style={{ marginTop: 50, display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 30 }}>
          <Pill accent={accent}>Animal pets</Pill>
          <Pill accent={accent}>Illustrated scenes</Pill>
          <Pill accent={accent}>Pro &amp; Ultra</Pill>
        </div>
        <div style={{ marginTop: 56, fontSize: 44, fontWeight: 700 }}>getkalki.xyz</div>
      </div>
    </div>
  )
}

function XPost() {
  const accent = '#ff4fd8'
  return (
    <div style={{ width: 1600, height: 900, position: 'relative', fontFamily: FONT, color: '#fff', overflow: 'hidden' }}>
      <Backdrop scene="synthwave" veil="linear-gradient(100deg, rgba(12,4,28,0.88) 0%, rgba(12,4,28,0.55) 50%, rgba(12,4,28,0.1) 100%)" />
      <div style={{ position: 'absolute', inset: 0, padding: '80px 90px', display: 'flex' }}>
        <div style={{ width: 820, display: 'flex', flexDirection: 'column' }}>
          <Wordmark size={30} />
          <div style={{ marginTop: 48, fontSize: 96, fontWeight: 800, lineHeight: 0.98, letterSpacing: '-0.03em' }}>
            KALKI 2.1<br /><span style={{ color: accent }}>is here.</span>
          </div>
          <ul style={{ marginTop: 40, padding: 0, listStyle: 'none', fontSize: 31, lineHeight: 1.7, color: 'rgba(255,255,255,0.9)' }}>
            <li>● Six desktop pets: Bolt, cat, dog, fox, bunny, panda</li>
            <li>● Animated scenes: Neon Drive, Northern Lights and more</li>
            <li>● Settings you can search, a calmer Planner</li>
          </ul>
          <div style={{ marginTop: 'auto', fontSize: 34, fontWeight: 700 }}>getkalki.xyz <span style={{ color: 'rgba(255,255,255,0.6)', fontWeight: 400 }}>· Free for Windows</span></div>
        </div>
        <div style={{ flex: 1, position: 'relative' }}>
          <div style={{ position: 'absolute', right: -10, bottom: 10 }}><Bolt species="fox" pose={'dance' as never} size={420} paused /></div>
          <div style={{ position: 'absolute', right: 300, bottom: 40 }}><Bolt species="cat" pose={'head-bob' as never} size={300} paused /></div>
        </div>
      </div>
    </div>
  )
}

function LinkedIn() {
  const accent = '#5eead4'
  return (
    <div style={{ width: 1200, height: 627, position: 'relative', fontFamily: FONT, color: '#fff', overflow: 'hidden' }}>
      <Backdrop scene="aurora" veil="linear-gradient(100deg, rgba(3,16,22,0.9) 0%, rgba(3,16,22,0.6) 55%, rgba(3,16,22,0.15) 100%)" />
      <div style={{ position: 'absolute', inset: 0, padding: '56px 64px', display: 'flex' }}>
        <div style={{ width: 660, display: 'flex', flexDirection: 'column' }}>
          <Wordmark size={24} />
          <div style={{ marginTop: 34, fontSize: 58, fontWeight: 800, lineHeight: 1.04, letterSpacing: '-0.02em' }}>
            The AI assistant that lives on your <span style={{ color: accent }}>Windows desktop</span>.
          </div>
          <div style={{ marginTop: 22, fontSize: 23, lineHeight: 1.5, color: 'rgba(255,255,255,0.85)' }}>
            Version 2.1: hold-to-talk voice, a notch for music and timers, a planner, Shield security checks, and now six desktop pets and animated scenes for Pro and Ultra.
          </div>
          <div style={{ marginTop: 'auto', fontSize: 24, fontWeight: 700 }}>getkalki.xyz</div>
        </div>
        <div style={{ flex: 1, position: 'relative' }}>
          <div style={{ position: 'absolute', right: -20, bottom: -10 }}><Bolt species="panda" pose={'idle' as never} size={260} paused /></div>
          <div style={{ position: 'absolute', right: 170, bottom: 30 }}><Bolt species="bolt" pose={'wave' as never} size={230} paused /></div>
        </div>
      </div>
    </div>
  )
}

const which = new URLSearchParams(location.search).get('p') || 'story'
createRoot(document.getElementById('poster')!).render(which === 'x' ? <XPost /> : which === 'linkedin' ? <LinkedIn /> : <Story />)
