/**
 * Collapsible Quick Send & Saver drawer (WhatsApp Quick Send + YouTube Media Saver).
 */
import { useState } from 'react'
import { ChevronDown, ChevronUp, Download, MessageCircle, Send, Video } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'

export function QuickUtilitiesDrawer() {
  const [utilsOpen, setUtilsOpen] = useState(false)
  const [waTo, setWaTo] = useState('')
  const [waMessage, setWaMessage] = useState('')
  const [waConfirming, setWaConfirming] = useState(false)
  const [waBusy, setWaBusy] = useState(false)
  const [waResult, setWaResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [ytdlUrl, setYtdlUrl] = useState('')
  const [ytdlAudio, setYtdlAudio] = useState(false)
  const [ytdlBusy, setYtdlBusy] = useState(false)
  const [ytdlResult, setYtdlResult] = useState<{ ok: boolean; text: string } | null>(null)

  const handleSendWhatsApp = async () => {
    const to = waTo.trim()
    const message = waMessage.trim()
    if (!to || !message) return
    play('tick')
    setWaBusy(true)
    setWaResult(null)
    const r = await kalki().post<{ ok?: boolean; phone?: string; note?: string; error?: string }>('/api/whatsapp/send', { to, message })
    setWaBusy(false)
    setWaConfirming(false)
    if (r.ok && r.data?.ok) {
      setWaResult({ ok: true, text: `Sent to ${r.data.phone || to}${r.data.note ? ` (${r.data.note})` : ''}.` })
      setWaMessage('')
    } else {
      setWaResult({ ok: false, text: r.data?.error || 'Could not send WhatsApp message.' })
    }
  }

  const handleDownloadMedia = async () => {
    const url = ytdlUrl.trim()
    if (!url) return
    play('tick')
    setYtdlBusy(true)
    setYtdlResult(null)
    const r = await kalki().post<{ ok?: boolean; path?: string; dir?: string; error?: string }>('/api/ytdl', { url, audio: ytdlAudio })
    setYtdlBusy(false)
    if (r.ok && r.data?.ok) {
      setYtdlResult({ ok: true, text: `Saved to ${r.data.path || r.data.dir || 'Downloads'}` })
      setYtdlUrl('')
    } else {
      setYtdlResult({ ok: false, text: r.data?.error || 'Download failed.' })
    }
  }

  return (
    <section className="glass-card mt-6 overflow-hidden">
      <button
        type="button"
        aria-expanded={utilsOpen}
        onClick={() => { play('tick'); setUtilsOpen((v) => !v) }}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-raised/60"
      >
        <div className="flex items-center gap-2.5">
          <Send size={14} className="text-fil" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-t2">Quick Send & Saver</span>
          <span className="text-[12px] text-mut">WhatsApp quick message & YouTube media saver</span>
        </div>
        {utilsOpen ? <ChevronUp size={15} className="text-mut" /> : <ChevronDown size={15} className="text-mut" />}
      </button>

      {utilsOpen && (
        <div className="rule-t grid gap-4 p-5 md:grid-cols-2">
          <div className="space-y-2.5 rounded-xl border border-line bg-inset/60 p-4">
            <div className="flex items-center gap-2">
              <MessageCircle size={14} className="text-ok" aria-hidden="true" />
              <span className="text-[13px] font-medium text-text">WhatsApp Quick Send</span>
            </div>
            <input value={waTo} onChange={(e) => { setWaTo(e.target.value); setWaConfirming(false) }}
              placeholder="Contact name or +country phone (e.g. +9198…)"
              className="w-full rounded-lg border border-line bg-void px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst" />
            <textarea rows={2} value={waMessage} onChange={(e) => { setWaMessage(e.target.value); setWaConfirming(false) }}
              placeholder="Message text…"
              className="w-full resize-none rounded-lg border border-line bg-void px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst" />
            {waConfirming ? (
              <div className="space-y-2 rounded-lg border border-warn/35 bg-warn/10 p-2.5 text-[12px]">
                <div className="font-medium text-text">Confirm WhatsApp send</div>
                <div className="text-t2"><span className="font-mono text-[11px] text-mut">To:</span> {waTo.trim()}</div>
                <div className="line-clamp-2 text-t2"><span className="font-mono text-[11px] text-mut">Msg:</span> {waMessage.trim()}</div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button type="button" disabled={waBusy} onClick={() => setWaConfirming(false)} className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-t2">Cancel</button>
                  <button type="button" disabled={waBusy} onClick={() => void handleSendWhatsApp()}
                    className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-3 py-1 text-[11.5px] font-medium text-on-fil disabled:opacity-45">
                    <Send size={11} /> {waBusy ? 'Sending…' : 'Confirm & Send'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-faint">Uses WhatsApp Web with preview</span>
                <button type="button" disabled={!waTo.trim() || !waMessage.trim() || waBusy}
                  onClick={() => { play('tick'); setWaResult(null); setWaConfirming(true) }}
                  className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40">
                  <Send size={12} /> Preview Send
                </button>
              </div>
            )}
            {waResult && <div className={`text-[12px] ${waResult.ok ? 'text-ok' : 'text-dng'}`}>{waResult.text}</div>}
          </div>

          <div className="space-y-2.5 rounded-xl border border-line bg-inset/60 p-4">
            <div className="flex items-center gap-2">
              <Video size={14} className="text-fil" aria-hidden="true" />
              <span className="text-[13px] font-medium text-text">YouTube Media Saver</span>
            </div>
            <input value={ytdlUrl} onChange={(e) => setYtdlUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handleDownloadMedia() } }}
              placeholder="Paste YouTube or video URL…"
              className="w-full rounded-lg border border-line bg-void px-3 py-1.5 text-[12.5px] text-text outline-none placeholder:text-faint focus:border-lst" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => { play('tick'); setYtdlAudio(false) }}
                  className={`rounded-lg px-2.5 py-1 text-[11.5px] ${!ytdlAudio ? 'bg-fil font-medium text-on-fil' : 'surface-pill text-t2'}`}>Video</button>
                <button type="button" onClick={() => { play('tick'); setYtdlAudio(true) }}
                  className={`rounded-lg px-2.5 py-1 text-[11.5px] ${ytdlAudio ? 'bg-fil font-medium text-on-fil' : 'surface-pill text-t2'}`}>Audio (MP3)</button>
              </div>
              <button type="button" disabled={!ytdlUrl.trim() || ytdlBusy} onClick={() => void handleDownloadMedia()}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40">
                <Download size={12} /> {ytdlBusy ? 'Downloading…' : 'Save Media'}
              </button>
            </div>
            {ytdlResult && <div className={`break-all text-[12px] ${ytdlResult.ok ? 'text-ok' : 'text-dng'}`}>{ytdlResult.text}</div>}
          </div>
        </div>
      )}
    </section>
  )
}
