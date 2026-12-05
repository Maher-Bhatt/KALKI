/**
 * Closed-Beta Bug Report & Rewards Modal.
 * Allows testers to report issues cleanly, attach/paste/capture screenshots,
 * earn points tied to their KALKI account, and view previously submitted reports.
 */
import { useCallback, useEffect, useRef, useState, type ClipboardEvent } from 'react'
import {
  AlertTriangle, Award, Bug, Camera, CheckCircle2, ImagePlus, Loader2, Sparkles, Upload, X,
} from 'lucide-react'
import { kalki, type BugDashboardData, type BugReportSummaryItem } from '@/lib/bridge'
import { useStore } from '@/state/store'

const CATEGORIES = [
  { id: 'voice', label: 'Voice & Mic' },
  { id: 'music', label: 'Music & Apps' },
  { id: 'notch_pet', label: 'Notch & Pet' },
  { id: 'ai', label: 'AI Replies' },
  { id: 'crash', label: 'Crash / Freeze' },
  { id: 'ui', label: 'UI / Other' },
] as const

const SEVERITIES = [
  { id: 'low', label: 'Low', bonus: '' },
  { id: 'medium', label: 'Medium', bonus: '' },
  { id: 'high', label: 'High', bonus: '+15 pts' },
  { id: 'critical', label: 'Crash / Blocker', bonus: '+15 pts' },
] as const

const MAX_SHOTS = 3

/** Downscale large screenshots on canvas cleanly so uploads never exceed server size caps. */
function compressImageFile(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read file'))
    reader.onload = () => {
      const src = String(reader.result || '')
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image'))
      img.onload = () => {
        const maxSide = 1440
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(src)
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        let out = canvas.toDataURL('image/jpeg', 0.82)
        if (out.length > 1_200_000) out = canvas.toDataURL('image/jpeg', 0.68)
        resolve(out)
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}

export function BugReportModal({
  open,
  onClose,
  dashboard,
  onDashboardUpdate,
}: {
  open: boolean
  onClose: () => void
  dashboard: BugDashboardData | null
  onDashboardUpdate: (next: BugDashboardData) => void
}) {
  const status = useStore((s) => s.status)
  const sidecar = useStore((s) => s.sidecar)
  const [tab, setTab] = useState<'submit' | 'history'>('submit')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<string>('ui')
  const [severity, setSeverity] = useState<string>('medium')
  const [description, setDescription] = useState('')
  const [steps, setSteps] = useState('')
  const [screenshots, setScreenshots] = useState<string[]>([])
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true)
  const [capturing, setCapturing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [rewardBanner, setRewardBanner] = useState<{ points: number; total: number; tier: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    const res = await kalki().bugs?.summary?.()
    if (res?.ok && res.account) {
      onDashboardUpdate({
        signedIn: res.signedIn,
        account: res.account,
        recentReports: res.recentReports ?? [],
      })
    } else if (res) {
      onDashboardUpdate({
        signedIn: res.signedIn,
        account: dashboard?.account,
        recentReports: dashboard?.recentReports ?? [],
        error: res.error,
      })
    }
  }, [dashboard?.account, dashboard?.recentReports, onDashboardUpdate])

  useEffect(() => {
    if (!open) return
    setError('')
    setRewardBanner(null)
    void refresh()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose])

  if (!open) return null

  const estPoints =
    25 +
    (description.trim().length >= 40 || steps.trim().length >= 20 ? 15 : 0) +
    (screenshots.length > 0 ? 20 : 0) +
    (severity === 'high' || severity === 'critical' ? 15 : 0)

  const addFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files)
    const remaining = MAX_SHOTS - screenshots.length
    if (remaining <= 0) {
      setError(`Maximum ${MAX_SHOTS} screenshots allowed per report.`)
      return
    }
    setError('')
    const added: string[] = []
    for (const f of arr.slice(0, remaining)) {
      if (!f.type.startsWith('image/')) continue
      try {
        added.push(await compressImageFile(f))
      } catch {
        setError('One of the screenshots could not be processed.')
      }
    }
    if (added.length > 0) setScreenshots((cur) => [...cur, ...added].slice(0, MAX_SHOTS))
  }

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || [])
    const imgFiles = items.filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean) as File[]
    if (imgFiles.length > 0) {
      e.preventDefault()
      void addFiles(imgFiles)
    }
  }

  const captureNow = async () => {
    if (screenshots.length >= MAX_SHOTS) {
      setError(`Maximum ${MAX_SHOTS} screenshots allowed per report.`)
      return
    }
    setCapturing(true)
    setError('')
    try {
      const res = await kalki().bugs?.captureScreen?.()
      if (res?.ok && res.dataUrl) {
        setScreenshots((cur) => [...cur, res.dataUrl!].slice(0, MAX_SHOTS))
      } else {
        setError(res?.error || 'Could not capture screen.')
      }
    } finally {
      setCapturing(false)
    }
  }

  const handleSubmit = async () => {
    setError('')
    setRewardBanner(null)
    if (title.trim().length < 4) {
      setError('Please enter a brief bug title (at least 4 characters).')
      return
    }
    if (description.trim().length < 10) {
      setError('Please explain what happened (at least 10 characters).')
      return
    }
    setSubmitting(true)
    try {
      const res = await kalki().bugs?.submit?.({
        title: title.trim(),
        category,
        severity,
        description: description.trim(),
        steps: steps.trim(),
        includeDiagnostics,
        screenshots,
        model: status?.model || '',
        sidecarPhase: sidecar.phase,
      })
      if (!res?.ok) {
        setError(res?.error || 'Could not submit bug report right now.')
        return
      }
      const nextAcc = res.account ?? dashboard?.account
      if (nextAcc) {
        onDashboardUpdate({
          signedIn: true,
          account: nextAcc,
          recentReports: res.recentReports ?? dashboard?.recentReports ?? [],
        })
      }
      setRewardBanner({
        points: res.report?.pointsAwarded ?? estPoints,
        total: nextAcc?.totalPoints ?? estPoints,
        tier: nextAcc?.tier ?? 'Scout',
      })
      setTitle('')
      setDescription('')
      setSteps('')
      setScreenshots([])
    } finally {
      setSubmitting(false)
    }
  }

  const acc = dashboard?.account
  const recent: BugReportSummaryItem[] = dashboard?.recentReports ?? []
  const progressPct = acc?.nextTierAt ? Math.min(100, Math.round((acc.totalPoints / acc.nextTierAt) * 100)) : 100

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-md"
      onClick={onClose}
      onPaste={handlePaste}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bug report"
        onClick={(e) => e.stopPropagation()}
        className="surface-popover kl-modal-rise flex max-h-[88vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-subtle px-5 py-4">
          <span className="grid size-9 place-items-center rounded-xl bg-fil/15 text-fil">
            <Bug size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="m-0 font-display text-[17px] font-semibold text-text">Report a bug</h2>
              <span className="rounded-full bg-fil/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-fil">
                Earn contributor points
              </span>
            </div>
            <p className="m-0 text-[12px] text-mut">Reports & screenshots save to your KALKI account for upcoming contributor rewards.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bug report dialog"
            className="grid size-8 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-text"
          >
            <X size={16} />
          </button>
        </div>

        {/* Account Rewards Strip */}
        <div className="border-b border-subtle bg-raised/70 px-5 py-3">
          {acc ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Award size={16} className="text-fil" />
                <span className="font-mono text-[15px] font-semibold text-text">{acc.totalPoints} pts</span>
                <span className="rounded-full bg-overlay px-2 py-0.5 font-mono text-[10.5px] font-semibold text-fil">{acc.tier}</span>
                <span className="text-[12px] text-mut">· {acc.reportsCount} submitted</span>
              </div>
              {acc.nextTier && acc.nextTierAt && (
                <div className="ml-auto flex min-w-[180px] flex-1 flex-col gap-1 sm:max-w-[240px]">
                  <div className="flex justify-between font-mono text-[10px] text-faint">
                    <span>Next: {acc.nextTier}</span>
                    <span>{acc.totalPoints}/{acc.nextTierAt}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-overlay">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#f3c98f] to-[#e2843a]" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-[12px] text-mut">
              <span>{dashboard?.error || 'Sign in under Settings → Account so your contributor points are saved to your account.'}</span>
              <span className="shrink-0 font-mono text-[11px] text-fil">Up to +75 pts/report</span>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-subtle px-5 pt-2.5">
          <button
            type="button"
            onClick={() => setTab('submit')}
            className={`border-b-2 pb-2 text-[12.5px] font-medium transition-colors ${
              tab === 'submit' ? 'border-fil text-text' : 'border-transparent text-mut hover:text-t2'
            }`}
          >
            New Bug Report
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`border-b-2 pb-2 text-[12.5px] font-medium transition-colors ${
              tab === 'history' ? 'border-fil text-text' : 'border-transparent text-mut hover:text-t2'
            }`}
          >
            My Submissions ({recent.length})
          </button>
          <span className="ml-auto pb-2 font-mono text-[11px] text-fil">
            Est. reward: +{estPoints} pts
          </span>
        </div>

        {/* Body */}
        <div className="scroll-quiet flex-1 overflow-y-auto px-5 py-4">
          {tab === 'history' ? (
            recent.length > 0 ? (
              <div className="space-y-2.5">
                {recent.map((r) => (
                  <div key={r.id} className="surface-soft flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[13.5px] font-medium text-text">{r.title}</p>
                      <p className="m-0 mt-0.5 font-mono text-[11px] text-mut">
                        {r.category} · {r.severity} · {r.screenshotCount} screenshot{r.screenshotCount === 1 ? '' : 's'} · {new Date(r.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-fil/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-fil">
                      +{r.pointsAwarded} pts
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-[13px] text-mut">
                No bug reports submitted from this account yet. Submit your first bug to earn +25 to +75 contributor points!
              </div>
            )
          ) : (
            <div className="space-y-4">
              {rewardBanner && (
                <div className="flex items-center gap-2.5 rounded-xl border border-ok/40 bg-ok/10 px-4 py-3 text-[13px] text-text">
                  <CheckCircle2 size={18} className="shrink-0 text-ok" />
                  <span>
                    Saved to your KALKI account! Earned <strong className="text-fil">+{rewardBanner.points} contributor points</strong> (Total: {rewardBanner.total} pts · {rewardBanner.tier}).
                  </span>
                </div>
              )}

              {error && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-dng/40 bg-dng/10 px-3.5 py-2.5 text-[12.5px] text-t2">
                  <AlertTriangle size={15} className="shrink-0 text-dng" />
                  <span>{error}</span>
                </div>
              )}

              {/* Category */}
              <div>
                <label className="mb-1.5 block font-mono text-[10.5px] uppercase tracking-wider text-faint">Area</label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                        category === c.id ? 'bg-fil text-on-fil' : 'surface-pill text-t2 hover:text-text'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Severity */}
              <div>
                <label className="mb-1.5 block font-mono text-[10.5px] uppercase tracking-wider text-faint">Impact</label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {SEVERITIES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSeverity(s.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors ${
                        severity === s.id ? 'bg-overlay text-text ring-1 ring-fil/60' : 'surface-pill text-t2'
                      }`}
                    >
                      <span>{s.label}</span>
                      {s.bonus && <span className="ml-1 font-mono text-[10px] text-fil">{s.bonus}</span>}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title */}
              <div>
                <label htmlFor="bug-title" className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-faint">Short title</label>
                <input
                  id="bug-title"
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Apple Music pauses right after starting a playlist"
                  className="w-full rounded-xl border border-line bg-inset px-3.5 py-2 text-[13.5px] text-text placeholder:text-faint outline-none focus:border-fil"
                />
              </div>

              {/* Description */}
              <div>
                <div className="mb-1 flex justify-between font-mono text-[10.5px] uppercase tracking-wider text-faint">
                  <label htmlFor="bug-desc">What happened?</label>
                  <span className="text-fil">+15 pts for 40+ chars</span>
                </div>
                <textarea
                  id="bug-desc"
                  rows={3}
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what you said or clicked, what happened instead, and any error shown..."
                  className="w-full resize-none rounded-xl border border-line bg-inset px-3.5 py-2 text-[13px] leading-relaxed text-text placeholder:text-faint outline-none focus:border-fil"
                />
              </div>

              {/* Steps */}
              <div>
                <label htmlFor="bug-steps" className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-faint">
                  Steps to reproduce <span className="text-faint">(optional)</span>
                </label>
                <textarea
                  id="bug-steps"
                  rows={2}
                  maxLength={2000}
                  value={steps}
                  onChange={(e) => setSteps(e.target.value)}
                  placeholder="1. Open Home... 2. Say 'play music'..."
                  className="w-full resize-none rounded-xl border border-line bg-inset px-3.5 py-2 text-[12.5px] text-text placeholder:text-faint outline-none focus:border-fil"
                />
              </div>

              {/* Screenshots */}
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">
                    Screenshots ({screenshots.length}/{MAX_SHOTS}) <span className="text-fil">· +20 pts</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) void addFiles(e.target.files)
                        e.target.value = ''
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={screenshots.length >= MAX_SHOTS}
                      className="surface-pill inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text disabled:opacity-40"
                    >
                      <Upload size={12} /> Upload image
                    </button>
                    <button
                      type="button"
                      onClick={() => void captureNow()}
                      disabled={capturing || screenshots.length >= MAX_SHOTS}
                      className="surface-pill inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text disabled:opacity-40"
                    >
                      {capturing ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
                      Capture screen
                    </button>
                  </div>
                </div>

                {screenshots.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {screenshots.map((src, idx) => (
                      <div key={idx} className="group relative overflow-hidden rounded-xl border border-subtle bg-black/40">
                        <img src={src} alt={`Screenshot ${idx + 1}`} className="h-24 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setScreenshots((cur) => cur.filter((_, j) => j !== idx))}
                          aria-label={`Remove screenshot ${idx + 1}`}
                          className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-black/75 text-white hover:bg-dng"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line py-4 text-[12px] text-mut hover:border-fil/50 hover:text-t2"
                  >
                    <ImagePlus size={15} /> Click to upload, use Capture screen, or press Ctrl+V to paste a screenshot
                  </button>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-mut">
                <input
                  type="checkbox"
                  checked={includeDiagnostics}
                  onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                  className="accent-[#e2843a]"
                />
                Include app version, OS & crash count diagnostics (never sends API keys or messages)
              </label>
            </div>
          )}
        </div>

        {/* Footer */}
        {tab === 'submit' && (
          <div className="flex items-center justify-between border-t border-subtle px-5 py-3.5">
            <span className="flex items-center gap-1.5 text-[11.5px] text-mut">
              <Sparkles size={13} className="text-fil" /> Saved to your account for contributor rewards
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="surface-pill rounded-xl px-3.5 py-2 text-[12.5px] text-t2">
                Close
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-fil px-4 py-2 text-[12.5px] font-semibold text-on-fil disabled:opacity-45"
              >
                {submitting && <Loader2 size={13} className="animate-spin" />}
                {submitting ? 'Submitting…' : `Submit Bug (+${estPoints} pts)`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
