import { Wrench } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { fixFor, type Fix } from '@/lib/fixits'

/** Run a fix: open the page or Windows setting it points at, or retry. */
export function runFix(fix: Fix, onRetry?: () => void): void {
  const a = fix.action
  if (a.kind === 'route') void kalki().showMain(a.route)
  else if (a.kind === 'windows') void kalki().openWindowsSettings?.(a.page)
  else onRetry?.()
}

/** One button under a failed reply that goes straight to the fix (nothing when there isn't one). */
export function FixButton({ text, onRetry, className = '' }: { text: string | null | undefined; onRetry?: () => void; className?: string }) {
  const fix = fixFor(text)
  if (!fix || (fix.action.kind === 'retry' && !onRetry)) return null
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); runFix(fix, onRetry) }}
      className={`inline-flex items-center gap-1 rounded-full border border-[#f3b968]/35 bg-[#f3b968]/12 px-2.5 py-1 text-[11.5px] font-medium text-[#f6cf96] hover:bg-[#f3b968]/20 ${className}`}>
      <Wrench size={11} aria-hidden="true" /> {fix.label}
    </button>
  )
}
