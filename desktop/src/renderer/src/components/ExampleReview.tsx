import { useRef, useState } from 'react'
import { exportExample, reviewPair, safeExample } from '../../../shared/trainingExample'
import type { Message } from '@/state/store'

export function ExampleReview({messages}:{messages:Message[]}) {
  const pair=reviewPair(messages)
  if (!pair) return null
  return <Review key={messages[1].id} {...pair}/>
}

function Review({prompt,response}:{prompt:string;response:string}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [question, setQuestion]=useState(prompt)
  const [answer, setAnswer]=useState(response)
  const [allowed,setAllowed]=useState(false)
  const safe=safeExample(question) && safeExample(answer)
  function download() {
    const row=exportExample(question,answer,allowed)
    if (!row) return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(row)+'\n'],{type:'application/x-ndjson'}))
    a.download='kalki-review-'+row.receipt+'.jsonl'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    dialog.current?.close()
  }
  return <div className="mx-auto max-w-3xl px-4 pb-1 text-xs">
    <button type="button" className="text-mut hover:text-text" onClick={()=>dialog.current?.showModal()}>Review this exchange for training · optional</button>
    <dialog ref={dialog} aria-labelledby="review-title" className="m-auto max-h-[85vh] w-[min(92vw,540px)] rounded-2xl border border-line bg-panel p-5 text-sm text-text backdrop:bg-black/65"
      onClose={()=>{setQuestion(prompt);setAnswer(response);setAllowed(false)}}>
      <h2 id="review-title" className="text-lg font-semibold">Review one training example</h2>
      <p className="my-3">This saves a readable file on this device. KALKI does not send it anywhere or enroll future chats. Delete the file to discard it.</p>
      <p className="mb-3 text-mut">Remove names, personal details, secrets and private work. Automatic checks can miss them. Edits here leave your chat unchanged.</p>
      <label>Your question<textarea className="mb-2 block w-full rounded-lg border border-line bg-inset p-2" rows={3} maxLength={2000} spellCheck={false} value={question} onChange={e=>{setAllowed(false);setQuestion(e.target.value)}}/></label>
      <label>Assistant reply<textarea className="mb-3 block w-full rounded-lg border border-line bg-inset p-2" rows={6} maxLength={2000} spellCheck={false} value={answer} onChange={e=>{setAllowed(false);setAnswer(e.target.value)}}/></label>
      {!safe && <p role="alert" className="mb-2 text-warn">Check the length and remove potentially sensitive content.</p>}
      <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={allowed} onChange={e=>setAllowed(e.target.checked)}/>
        I am 18 or older, have permission to share both texts and agree to their use for model training if I choose to submit this file.
      </label>
      <div className="mt-4 flex justify-end gap-4">
        <button onClick={()=>dialog.current?.close()}>Cancel</button>
        <button className="rounded-lg bg-fil px-3 py-2 text-base font-semibold text-black disabled:opacity-40" disabled={!safe || !allowed} onClick={download}>Save example</button>
      </div>
    </dialog>
  </div>
}
