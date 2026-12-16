/**
 * Creative Designs Workspace:
 * - Real AI image generation via OpenAI / Gemini / Replicate / Local Stable Diffusion when configured
 * - Honest configuration notice + interactive Canvas Studio overlays when offline/unconfigured
 * - 5 layout templates, resolution presets, reference upload, PNG download & persistent asset library
 */
import { attempt, requestSequence } from '../../../shared/deskRequests'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Download, Image as ImageIcon, Layers, Palette, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface DesignItem {
  id: string
  title: string
  prompt: string
  kind?: string
  templateId?: string
  width?: number
  height?: number
  provider: string
  filePath?: string
  previewData?: string
  createdAt?: number
}

interface ProviderState {
  openai?: boolean
  gemini?: boolean
  replicate?: boolean
  local?: boolean
}

const TEMPLATES = [
  { id: 'youtube_thumbnail', label: 'YouTube Thumbnail', resolution: '1280x720', headline: 'BIGGEST UPDATE YET', subline: 'Full walkthrough & benchmarks', badge: 'NEW' },
  { id: 'presentation_cover', label: 'Presentation Cover', resolution: '1920x1080', headline: 'PROJECT ROADMAP', subline: 'Clean 16:9 deck & slide backdrop', badge: 'DECK' },
  { id: 'social_graphic', label: 'Social Post', resolution: '1024x1024', headline: 'BUILT WITH KALKI', subline: 'Desktop AI Assistant Ecosystem', badge: 'v2.0' },
  { id: 'wide_banner', label: 'Wide Banner', resolution: '1920x480', headline: 'CREATE WITHOUT LIMITS', subline: 'Voice · Automation · Vision', badge: 'PRO' },
  { id: 'background', label: 'Desktop Wallpaper', resolution: '1920x1080', headline: 'KALKI DESKTOP', subline: 'Focused workspace companion', badge: '' },
]

const RESOLUTIONS = ['1280x720', '1920x1080', '1024x1024', '1792x1024', '1024x1792', '1920x480']

export function DesignsPage({ onOpenSettings }: { onOpenSettings: () => void }) {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [designs, setDesigns] = useState<DesignItem[]>([])
  const [providers, setProviders] = useState<ProviderState>({})
  const [templateId, setTemplateId] = useState('youtube_thumbnail')
  const [resolution, setResolution] = useState('1280x720')
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState('obsidian editorial dark studio lighting')
  const [headline, setHeadline] = useState('BIGGEST UPDATE YET')
  const [subline, setSubline] = useState('Desktop AI Assistant Ecosystem')
  const [badgeText, setBadgeText] = useState('KALKI')
  const [accent, setAccent] = useState('#f59e0b')
  const [bgImage, setBgImage] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState('')
  const [err, setErr] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const flash = (m: string) => {
    setNotice(m)
    setTimeout(() => setNotice((cur) => (cur === m ? '' : cur)), 2800)
  }

  const [reads] = useState(requestSequence)
  const loadLibrary = useCallback(async () => {
    if (!ready) return
    const latest = reads.begin()
    const r = await attempt(kalki().get<{ designs?: DesignItem[]; providerStatus?: ProviderState }>('/api/designs/list'))
    if (!latest()) return
    if (r.ok && r.data) {
      setDesigns(r.data.designs ?? [])
      setProviders(r.data.providerStatus ?? {})
    } else setErr('Could not load the design library. Your canvas is still available.')
  }, [ready, reads])

  useEffect(() => {
    void loadLibrary()
  }, [loadLibrary])

  // Render live canvas composition whenever overlays or background change
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const [wStr, hStr] = resolution.split('x')
    const w = Math.max(400, Number(wStr) || 1280)
    const h = Math.max(300, Number(hStr) || 720)
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const drawForeground = () => {
      // Subtle top/bottom vignette for readable typography
      const shade = ctx.createLinearGradient(0, 0, 0, h)
      shade.addColorStop(0, 'rgba(9, 10, 15, 0.28)')
      shade.addColorStop(1, 'rgba(9, 10, 15, 0.88)')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, w, h)

      const pad = Math.round(w * 0.06)
      if (badgeText.trim()) {
        ctx.font = `700 ${Math.max(16, Math.round(h * 0.032))}px monospace`
        const tw = ctx.measureText(badgeText.toUpperCase()).width
        ctx.fillStyle = accent
        ctx.fillRect(pad, pad, tw + 28, Math.round(h * 0.062))
        ctx.fillStyle = '#111216'
        ctx.textBaseline = 'middle'
        ctx.fillText(badgeText.toUpperCase(), pad + 14, pad + Math.round(h * 0.031))
      }

      if (headline.trim()) {
        ctx.fillStyle = '#fafafa'
        ctx.textBaseline = 'bottom'
        ctx.font = `800 ${Math.max(28, Math.round(h * 0.095))}px sans-serif`
        ctx.fillText(headline, pad, h - pad - Math.round(h * 0.07))
      }
      if (subline.trim()) {
        ctx.fillStyle = '#e4e4e7'
        ctx.textBaseline = 'bottom'
        ctx.font = `500 ${Math.max(18, Math.round(h * 0.042))}px sans-serif`
        ctx.fillText(subline, pad, h - pad)
      }
    }

    if (bgImage) {
      const img = new Image()
      img.onload = () => {
        ctx.clearRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        drawForeground()
      }
      img.onerror = () => setErr('Image unavailable. Choose another background.')
      img.src = bgImage
      return () => { img.onload = null; img.onerror = null }
    } else {
      const grad = ctx.createLinearGradient(0, 0, w, h)
      grad.addColorStop(0, '#0c0a09')
      grad.addColorStop(0.55, '#131522')
      grad.addColorStop(1, '#1e1610')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = 'rgba(255,255,255,0.05)'
      ctx.lineWidth = 1
      for (let gx = 0; gx < w; gx += 64) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke()
      }
      for (let gy = 0; gy < h; gy += 64) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke()
      }
      drawForeground()
    }
  }, [bgImage, resolution, headline, subline, badgeText, accent])

  const applyTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id)
    if (!t) return
    play('tick')
    setTemplateId(t.id)
    setResolution(t.resolution)
    setHeadline(t.headline)
    setSubline(t.subline)
    setBadgeText(t.badge)
  }

  const handleUploadRef = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setBgImage(reader.result)
    }
    reader.readAsDataURL(f)
  }

  const generateWithAi = async () => {
    if (!prompt.trim() || generating) return
    play('tick')
    setErr('')
    setGenerating(true)
    const r = await attempt(kalki().post<{ ok?: boolean; needsConfig?: boolean; error?: string; design?: DesignItem }>('/api/designs/generate', {
      prompt: `${prompt.trim()}${style ? ` (${style})` : ''}`,
      title: headline.trim() || prompt.trim().slice(0, 48),
      kind: templateId,
      templateId,
      resolution,
      referenceImage: bgImage,
    }))
    setGenerating(false)
    if (!r.ok || r.data?.ok === false || !r.data?.design?.previewData) {
      setErr(r.data?.error || 'Could not generate image.')
      return
    }
    if (r.data?.design?.previewData) {
      setBgImage(r.data.design.previewData)
      setActiveId(r.data.design.id)
      flash(`Generated with ${r.data.design.provider}`)
      void loadLibrary()
    }
  }

  const exportCanvasPng = async () => {
    const canvas = canvasRef.current
    if (!canvas || exporting) return
    play('tick')
    setExporting(true)
    setErr('')
    let imageDataUrl: string
    try { imageDataUrl = canvas.toDataURL('image/png') }
    catch { setExporting(false); setErr('This background cannot be exported. Try a local image.'); return }
    const [wStr, hStr] = resolution.split('x')
    const r = await attempt(kalki().post<{ ok?: boolean; id?: string }>('/api/designs/export', {
      title: headline.trim() || prompt.trim().slice(0, 48) || 'KALKI Design',
      kind: 'export',
      templateId,
      width: Number(wStr) || 1280,
      height: Number(hStr) || 720,
      imageDataUrl,
    }))
    setExporting(false)
    if (r.ok && r.data?.ok) {
      if (r.data.id) setActiveId(r.data.id)
      const a = document.createElement('a')
      a.href = imageDataUrl
      a.download = `${(headline || 'kalki-design').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
      a.click()
      flash('Exported PNG and saved to Library')
      void loadLibrary()
    } else {
      setErr('Could not save exported PNG.')
    }
  }

  const anyProviderConfigured = Boolean(providers.openai || providers.gemini || providers.replicate || providers.local)

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[1000px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Designs Studio</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Generate AI visuals, apply typography overlays on preset canvases, and export PNG assets.</p>
          </div>
          <div className="flex items-center gap-2">
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{notice}</span>}
            <button type="button" onClick={() => fileRef.current?.click()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <Upload size={13} /> Upload Reference
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleUploadRef} />
            <button type="button" onClick={() => void exportCanvasPng()} disabled={exporting}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-fil px-4 py-1.5 text-[12.5px] font-semibold text-on-fil disabled:opacity-40">
              <Download size={13} /> {exporting ? 'Exporting…' : 'Export PNG'}
            </button>
          </div>
        </header>

        {!anyProviderConfigured && (
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 border border-warn/35 px-4 py-3 text-[12.5px]">
            <span className="text-t2">
              AI image generation requires an OpenAI key, Gemini key, or Local Stable Diffusion URL in Settings. Canvas Studio & PNG export always work locally.
            </span>
            <button type="button" onClick={onOpenSettings} className="text-fil hover:underline">Configure in Settings →</button>
          </div>
        )}

        {err && (
          <div role="alert" className="flex items-center justify-between rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-dng">
            <span>{err}</span>
            <button type="button" onClick={() => setErr('')} className="text-[11px] underline">Dismiss</button>
          </div>
        )}

        {/* Templates */}
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyTemplate(t.id)}
              className={`rounded-xl px-3 py-1.5 text-[12px] transition-colors ${
                templateId === t.id ? 'bg-fil font-semibold text-on-fil' : 'surface-pill text-t2 hover:text-text'
              }`}
            >
              <Layers size={12} className="mr-1.5 inline" />
              {t.label} <span className="opacity-70 font-mono text-[10px]">({t.resolution})</span>
            </button>
          ))}
        </div>

        {/* AI Prompt + Live Canvas Grid */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-card space-y-4 p-5 lg:col-span-5">
            <div className="space-y-2">
              <label className="block font-mono text-[10.5px] uppercase tracking-wider text-faint">AI Image Prompt</label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Futuristic obsidian workspace with warm amber lighting, high contrast, editorial…"
                className="w-full resize-none rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-text outline-none focus:border-lst"
              />
              <div className="grid grid-cols-2 gap-2">
                <input value={style} onChange={(e) => setStyle(e.target.value)} placeholder="Art style…"
                  className="rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none focus:border-lst" />
                <select value={resolution} onChange={(e) => setResolution(e.target.value)}
                  className="rounded-xl border border-line bg-raised px-3 py-1.5 font-mono text-[12px] text-text outline-none">
                  {RESOLUTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <button
                type="button"
                disabled={!prompt.trim() || generating}
                onClick={() => void generateWithAi()}
                className="kl-btn-press flex w-full items-center justify-center gap-1.5 rounded-xl bg-fil py-2 text-[12.5px] font-semibold text-on-fil disabled:opacity-40"
              >
                <Sparkles size={13} /> {generating ? 'Generating…' : 'Generate AI Image'}
              </button>
            </div>

            <div className="space-y-2 border-t border-subtle pt-4">
              <span className="block font-mono text-[10.5px] uppercase tracking-wider text-faint">Canvas Typography Overlay</span>
              <input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Headline text"
                className="w-full rounded-xl border border-line bg-inset px-3 py-1.5 text-[13px] text-text outline-none focus:border-lst" />
              <input value={subline} onChange={(e) => setSubline(e.target.value)} placeholder="Subtitle / caption"
                className="w-full rounded-xl border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst" />
              <div className="flex items-center gap-2">
                <input value={badgeText} onChange={(e) => setBadgeText(e.target.value)} placeholder="Badge pill"
                  className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none focus:border-lst" />
                <label className="flex items-center gap-1.5 rounded-xl border border-line bg-inset px-2.5 py-1 text-[11.5px] text-t2">
                  <Palette size={12} />
                  <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="size-5 cursor-pointer bg-transparent" />
                </label>
                {bgImage && (
                  <button type="button" onClick={() => setBgImage(null)} className="surface-pill rounded-xl px-2.5 py-1.5 text-[11px] text-mut hover:text-text">
                    Clear BG
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="glass-card flex flex-col items-center justify-center p-4 lg:col-span-7">
            <canvas ref={canvasRef} className="max-h-[420px] w-full rounded-xl border border-line bg-black object-contain" />
            <div className="mt-2 flex w-full items-center justify-between font-mono text-[11px] text-faint">
              <span>Preview · {templateId}</span>
              <span>{resolution} px</span>
            </div>
          </div>
        </div>

        {/* Asset Library */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <ImageIcon size={13} /> Saved Assets ({designs.length})
            </h2>
            <button type="button" onClick={() => { setActiveId(null); setBgImage(null); applyTemplate('youtube_thumbnail') }}
              className="inline-flex items-center gap-1 text-[12px] text-fil hover:underline">
              <Plus size={12} /> New Canvas
            </button>
          </div>
          {designs.length === 0 ? (
            <div className="glass-card py-10 text-center text-[13px] text-mut">
              No exported designs yet. Click <strong>Export PNG</strong> to save your first visual asset here.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {designs.map((d) => (
                <div key={d.id} className="glass-card overflow-hidden p-3 space-y-2">
                  {d.previewData ? (
                    <img src={d.previewData} alt={d.title} className="h-36 w-full rounded-lg bg-black object-cover" />
                  ) : (
                    <div className="grid h-36 place-items-center rounded-lg bg-overlay text-faint"><ImageIcon size={20} /></div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[13px] font-medium text-text">{d.title}</p>
                      <p className="m-0 font-mono text-[10.5px] text-faint">{d.width ?? 1280}x{d.height ?? 720} · {d.provider}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {d.previewData && (
                        <button type="button" onClick={() => {
                          setBgImage(d.previewData!)
                          setActiveId(d.id)
                          if (d.width && d.height) setResolution(`${d.width}x${d.height}`)
                        }}
                          className="surface-pill rounded-lg px-2 py-1 text-[11px] text-t2 hover:text-text">Edit</button>
                      )}
                      <button type="button" aria-label={`Delete ${d.title}`}
                        onClick={() => void kalki().post('/api/designs/delete', { id: d.id }).then(() => void loadLibrary())}
                        className="rounded-lg p-1.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={13} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
