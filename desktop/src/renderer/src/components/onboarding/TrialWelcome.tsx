import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, AudioLines, Check, Eye, MessageCircle, Palette, PawPrint, Sparkles } from 'lucide-react'
import { useUiLanguage } from '@/lib/uiText'
import { Bolt } from '@/pet/Bolt'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import './onboarding.css'

export function TrialWelcome({ until, paused, finish }: {
  until: number; paused: boolean; finish: () => void
}) {
  const [benefits, showBenefits] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    kalki().pet.cue({ pose: benefits ? 'look-left' : 'happy' })
  }, [benefits])
  const date = new Intl.DateTimeFormat(useUiLanguage(), { dateStyle: 'long', timeStyle: 'short' }).format(until)
  return (
    <main className="ob-trial flex h-full flex-col overflow-y-auto text-center" data-calm={paused}>
      <div className="drag h-12 shrink-0" />
      <section key={String(benefits)} className="ob-arrive mx-auto my-auto w-full max-w-[810px] px-8 pb-10">
        {benefits ? <>
          <div className="mb-3 font-mono text-xs tracking-[.23em] text-fil">KALKI ULTRA</div>
          <h1 ref={heading} tabIndex={-1} className="ob-heading">What’s included</h1>
          <div className="ob-perks my-7 grid gap-3 text-left sm:grid-cols-2">
            <article><MessageCircle/><div><b>AI chat</b><p>800 messages and 2 million tokens per day</p></div></article>
            <article><AudioLines/><div><b>Voice</b><p>350 voice turns per day</p></div></article>
            <article><Eye/><div><b>Vision &amp; Live Copilot</b><p>Ask about your screen or get step-by-step help.</p></div></article>
            <article><PawPrint/><div><b>All six companions</b><p>Bolt, Cat, Dog, Fox, Bunny and Panda</p></div></article>
            <article><Palette/><div><b>Make it yours</b><p>15 palettes, 12 live scenes and 71 marketplace themes</p></div></article>
            <article><Sparkles/><div><b>Marketplace</b><p>35% off pets and bundles</p></div></article>
          </div>
          <p className="text-sm text-mut">Includes everything in Pro. <span className="ml-2">Trial ends</span> <time>{date}</time></p>
        </> : <>
          <div className="ob-halo" aria-hidden="true">
            <i/><i/><i/><i/>
            <Bolt pose="happy" size={150} paused={paused}/>
          </div>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-fil/30 px-4 py-2 font-mono text-[11px] tracking-[.16em] text-fil">
            <Sparkles size={14}/>KALKI ULTRA
          </div>
          <h1 ref={heading} tabIndex={-1} className="ob-heading">Congratulations!</h1>
          <p className="mt-3 text-[clamp(18px,2.7vw,26px)] font-medium text-fil">Your free 3-day Ultra trial is active.</p>
          <p className="mx-auto mt-5 max-w-[500px] text-[15px] leading-6 text-mut">
            <span>Trial ends</span> <time className="font-medium text-text">{date}</time>
            <span className="block">No automatic charge. You’ll move to Free unless you subscribe.</span>
          </p>
        </>}
        <div className="mt-8 flex items-center justify-center gap-5">
          {benefits && <button type="button" className="inline-flex min-h-12 items-center gap-2 px-3" onClick={() => showBenefits(false)}>
            <ArrowLeft size={16}/>Back
          </button>}
          <button type="button" className="ob-next" onClick={() => {
            if (benefits) finish()
            else { play('pop'); showBenefits(true) }
          }}>{benefits ? <>Open KALKI<Check size={18}/></> : <>Next<ArrowRight size={18}/></>}</button>
        </div>
      </section>
    </main>
  )
}
