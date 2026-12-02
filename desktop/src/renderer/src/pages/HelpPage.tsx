/**
 * Help Centre & Diagnostics Export:
 * - Searchable ecosystem guides, keyboard & mouse shortcuts reference
 * - Redacted diagnostics bundle export (all API keys & tokens stripped server-side)
 */
import { useEffect, useState } from 'react'
import { Download, FolderOpen, HelpCircle, Keyboard, Search, ShieldCheck } from 'lucide-react'
import { kalki, type DiagnosticsState } from '@/lib/bridge'
import { play } from '@/audio/sfx'

const GUIDES = [
  {
    title: 'Voice Assistant & Hold-to-Talk',
    body: 'Bind any keyboard or mouse side button under Settings -> General -> Talk button, or hold the Voice Assistant tile in the top Notch.',
  },
  {
    title: 'Customizing the 11-Tile Notch',
    body: 'Hover the top Notch pill and click the slider icon (Customize) to enable/disable or reorder AI Chat, Voice, OBS Control, Clipboard, Tasks, Shortcuts and more.',
  },
  {
    title: 'Stream Panel & Going Live Safety',
    body: 'Enable OBS WebSocket v5 in OBS Studio (Tools -> WebSocket Server Settings on port 4455). KALKI always asks for explicit confirmation before starting/stopping a stream or posting announcements.',
  },
  {
    title: 'Routines, Triggers & Schedules',
    body: 'Chain app launches, OBS actions, focus sprints, delays, and announcements. Duplicate built-in templates like "Going Live" or schedule recurring triggers.',
  },
  {
    title: 'Privacy & Redacted Diagnostics',
    body: 'API keys and OAuth tokens are encrypted locally via DPAPI/Keychain. Exporting diagnostics automatically redacts all secrets.',
  },
]

const SHORTCUTS = [
  ['Ctrl + K', 'Open Search & Command Palette'],
  ['Alt + Left / Right', 'Navigate Back / Forward'],
  ['Alt + Shift + K', 'Toggle Floating Companion visibility'],
  ['Configured Talk Key', 'Hold anywhere to speak with KALKI'],
  ['Ctrl + Enter', 'Send message / submit prompt'],
]

export function HelpPage() {
  const [query, setQuery] = useState('')
  const [diag, setDiag] = useState<DiagnosticsState | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    void kalki().diagnostics?.get().then(setDiag).catch(() => undefined)
  }, [])

  const exportDiagnostics = async () => {
    play('tick')
    const r = await kalki().get<{ bundle?: Record<string, unknown> }>('/api/diagnostics/export')
    if (r.ok && r.data) {
      const payload = r.data.bundle ?? r.data
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kalki-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      setNotice('Exported redacted diagnostics JSON')
      setTimeout(() => setNotice(''), 2500)
    }
  }

  const filtered = GUIDES.filter(
    (g) => !query.trim() || g.title.toLowerCase().includes(query.toLowerCase()) || g.body.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[880px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Help Centre & Diagnostics</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Guides, keyboard shortcuts, and privacy-safe troubleshooting exports.</p>
          </div>
          <div className="flex items-center gap-2">
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{notice}</span>}
            {diag?.folder && (
              <button type="button" onClick={() => void kalki().diagnostics?.openFolder?.()}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
                <FolderOpen size={13} /> Crash Logs ({diag.localCount})
              </button>
            )}
            <button type="button" onClick={() => void exportDiagnostics()}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-fil px-4 py-1.5 text-[12.5px] font-semibold text-on-fil">
              <Download size={13} /> Export Diagnostics
            </button>
          </div>
        </header>

        <div className="surface-pill flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px]">
          <Search size={14} className="text-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search help topics…"
            className="min-w-0 flex-1 bg-transparent text-text outline-none placeholder:text-faint" />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((g) => (
            <div key={g.title} className="glass-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-[14px] font-medium text-text">
                <HelpCircle size={14} className="text-fil" /> {g.title}
              </div>
              <p className="m-0 text-[12.5px] leading-5 text-mut">{g.body}</p>
            </div>
          ))}
        </div>

        <section className="glass-card p-5 space-y-3">
          <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
            <Keyboard size={13} className="text-fil" /> Keyboard & Shortcut Reference
          </h2>
          <div className="divide-subtle divide-y">
            {SHORTCUTS.map(([keys, desc]) => (
              <div key={keys} className="flex items-center justify-between py-2 text-[13px]">
                <span className="text-t2">{desc}</span>
                <kbd className="surface-pill rounded-md px-2 py-0.5 font-mono text-[11.5px] text-text">{keys}</kbd>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-2 text-[12px] text-mut">
            <ShieldCheck size={14} className="text-ok" />
            All diagnostic exports strip API keys, passwords, and OAuth tokens before saving.
          </div>
        </section>
      </div>
    </div>
  )
}
