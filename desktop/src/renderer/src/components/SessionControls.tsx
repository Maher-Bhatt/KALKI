import { useCallback, useEffect, useState } from 'react'
import { kalki, type GuideState } from '@/lib/bridge'
import { useStore } from '@/state/store'

/** A single stop target inside the desktop window. Never intercept a global key. */
export function SessionControls({streaming,voiceLive}:{streaming:boolean;voiceLive:boolean}) {
  const [guide,setGuide]=useState<GuideState>()
  const [error,setError]=useState(false)
  const guiding=!!guide?.active
  const active=streaming || voiceLive || guiding

  useEffect(()=>{
    const api=kalki().guide
    if (!api) return
    let pending=true
    const unsubscribe=api.onState(state=>{pending=false;setGuide(state)})
    void api.getState().then(state=>{if(pending)setGuide(state)}).catch(()=>{})
    return ()=>{pending=false;unsubscribe()}
  },[])

  const stop=useCallback(async ()=>{
    setError(false)
    const results=await Promise.allSettled([
      streaming ? useStore.getState().stop() : undefined,
      voiceLive ? kalki().voice.stop() : undefined,
      guiding ? kalki().guide?.stop() : undefined,
    ])
    setError(results.some(r=>r.status==='rejected' || r.value===false))
  },[streaming,voiceLive,guiding])

  useEffect(()=>{
    if (!active) return
    let last=-Infinity
    function escape(e:KeyboardEvent) {
      if (e.key!=='Escape' || e.repeat || e.isComposing || document.querySelector('dialog[open]')) return
      if (e.timeStamp-last<750) {last=-Infinity;void stop()}
      else last=e.timeStamp
    }
    window.addEventListener('keydown',escape,true)
    return ()=>window.removeEventListener('keydown',escape,true)
  },[active,stop])

  if (!active) return null
  return <div className="mx-6 mt-2 flex items-center gap-3 rounded-xl border border-line bg-inset px-3 py-2 text-xs">
    <span className="size-2 shrink-0 rounded-full bg-fil"/>
    <span role="status" className="min-w-0 flex-1 truncate">{error ? 'Could not stop all actions. Try again.'
      : guiding ? guide.instruction || guide.goal || 'Guide active' : voiceLive ? 'Voice active' : 'Writing a reply'}</span>
    <kbd className="text-mut">Esc × 2</kbd>
    <button className="rounded-lg border border-line px-3 py-1 text-text hover:border-fil" onClick={()=>void stop()}>Stop</button>
  </div>
}
