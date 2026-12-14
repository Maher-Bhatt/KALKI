/**
 * A short intro in the closed notch when you switch to a known app: a cinema curtain for
 * streaming, a typed prompt for code, bubbles for chat... Every scene is original artwork
 * (shapes and motion only, tinted with the app's colour) and never an app's logo.
 * Reduced motion and low-end mode get the still frame.
 */
import { useEffect, useState, type CSSProperties } from 'react'

export type SceneKind = 'cinema' | 'code' | 'terminal' | 'chat' | 'music' | 'design' | 'game' | 'office' | 'ai'
export interface AppSceneData { kind: SceneKind; name: string; accent: string }

export const SCENE_MS = 2800

/** The app's name typed in, one letter at a time (static when motion is off). */
function Typed({ text, still, delay = 380 }: { text: string; still: boolean; delay?: number }) {
  const [n, setN] = useState(still ? text.length : 0)
  useEffect(() => {
    if (still) { setN(text.length); return }
    let i = 0
    let tick: number | undefined
    const start = window.setTimeout(() => {
      tick = window.setInterval(() => {
        i += 1
        setN(i)
        if (i >= text.length && tick) window.clearInterval(tick)
      }, Math.max(28, Math.min(70, 700 / Math.max(1, text.length))))
    }, delay)
    return () => { window.clearTimeout(start); if (tick) window.clearInterval(tick) }
  }, [text, still, delay])
  return (
    <span className="scene-name truncate">
      {text.slice(0, n)}
      {!still && n < text.length && <span className="scene-caret" aria-hidden="true" />}
    </span>
  )
}

function Glyph({ kind }: { kind: SceneKind }) {
  switch (kind) {
    case 'cinema':
      return (
        <svg viewBox="0 0 40 20" className="scene-glyph scene-cinema" aria-hidden="true">
          <rect className="scene-bar-top" x="0" y="0" width="40" height="5" />
          <rect className="scene-bar-bottom" x="0" y="15" width="40" height="5" />
          <rect className="scene-beam" x="-14" y="5" width="12" height="10" />
          <g className="scene-reel">{[3, 11, 19, 27, 35].map((x) => <rect key={x} x={x} y="1.5" width="3" height="2" rx="0.6" />)}</g>
        </svg>
      )
    case 'code':
      return (
        <svg viewBox="0 0 28 20" className="scene-glyph scene-code" aria-hidden="true">
          <path className="scene-l" d="M9 4 L3 10 L9 16" />
          <path className="scene-slash" d="M16 3 L12 17" />
          <path className="scene-r" d="M19 4 L25 10 L19 16" />
        </svg>
      )
    case 'terminal':
      return (
        <svg viewBox="0 0 28 20" className="scene-glyph scene-term" aria-hidden="true">
          <path className="scene-chevron" d="M4 5 L10 10 L4 15" />
          <rect className="scene-cursor" x="13" y="14" width="10" height="2.4" rx="1" />
        </svg>
      )
    case 'chat':
      return (
        <svg viewBox="0 0 32 20" className="scene-glyph scene-chat" aria-hidden="true">
          <rect className="scene-b1" x="1" y="2" width="16" height="7" rx="3.5" />
          <rect className="scene-b2" x="13" y="11" width="18" height="7" rx="3.5" />
          <g className="scene-dots">{[18, 22, 26].map((x, i) => <circle key={x} cx={x} cy="14.5" r="1.1" style={{ animationDelay: `${i * 120}ms` } as CSSProperties} />)}</g>
        </svg>
      )
    case 'music':
      return (
        <svg viewBox="0 0 28 20" className="scene-glyph scene-eq" aria-hidden="true">
          {[3, 8, 13, 18, 23].map((x, i) => <rect key={x} x={x} y="3" width="3" height="14" rx="1.5" style={{ animationDelay: `${i * 90}ms` } as CSSProperties} />)}
        </svg>
      )
    case 'design':
      return (
        <svg viewBox="0 0 28 20" className="scene-glyph scene-design" aria-hidden="true">
          <g className="scene-orbit">
            <circle cx="11" cy="8" r="5" className="scene-c1" />
            <circle cx="17" cy="8" r="5" className="scene-c2" />
            <circle cx="14" cy="13" r="5" className="scene-c3" />
          </g>
        </svg>
      )
    case 'game':
      return (
        <svg viewBox="0 0 28 20" className="scene-glyph scene-game" aria-hidden="true">
          <path className="scene-pad" d="M5 10 h6 M8 7 v6" />
          <circle className="scene-btn1" cx="19" cy="8" r="1.8" />
          <circle className="scene-btn2" cx="23" cy="12" r="1.8" />
        </svg>
      )
    case 'office':
      return (
        <svg viewBox="0 0 24 20" className="scene-glyph scene-office" aria-hidden="true">
          <rect className="scene-page" x="5" y="1.5" width="14" height="17" rx="2" />
          {[6, 9.5, 13].map((y, i) => <rect key={y} className="scene-line" x="8" y={y} width="8" height="1.4" rx="0.7" style={{ animationDelay: `${200 + i * 160}ms` } as CSSProperties} />)}
        </svg>
      )
    case 'ai':
      return (
        <svg viewBox="0 0 28 20" className="scene-glyph scene-ai" aria-hidden="true">
          <path className="scene-spark1" d="M10 2 L11.6 8.4 L18 10 L11.6 11.6 L10 18 L8.4 11.6 L2 10 L8.4 8.4 Z" />
          <path className="scene-spark2" d="M22 3 L22.8 6.2 L26 7 L22.8 7.8 L22 11 L21.2 7.8 L18 7 L21.2 6.2 Z" />
        </svg>
      )
  }
}

const LEAD: Record<SceneKind, string> = {
  cinema: 'Now showing', code: 'Coding in', terminal: 'Working in', chat: 'Chatting on', music: 'Listening on',
  design: 'Creating in', game: 'Game on', office: 'Writing in', ai: 'Thinking with',
}

export function AppSceneArt({ scene, still }: { scene: AppSceneData; still: boolean }) {
  return (
    <div className={`app-scene is-${scene.kind} ${still ? 'is-still' : ''} flex w-full min-w-0 items-center justify-center gap-2`}
      style={{ '--scene': scene.accent } as CSSProperties} role="status" aria-label={`${LEAD[scene.kind]} ${scene.name}`}>
      <Glyph kind={scene.kind} />
      <span className="flex min-w-0 items-baseline gap-1.5 text-[10.5px]">
        <span className="shrink-0 text-[var(--n-mut)]">{LEAD[scene.kind]}</span>
        <Typed text={scene.name} still={still} delay={scene.kind === 'cinema' ? 700 : 380} />
      </span>
    </div>
  )
}
