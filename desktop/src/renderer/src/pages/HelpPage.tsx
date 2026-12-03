/**
 * Help Centre & Diagnostics Export:
 * - Searchable ecosystem guides, keyboard & mouse shortcuts reference
 * - Redacted diagnostics bundle export (all API keys & tokens stripped server-side)
 */
import { useEffect, useState } from 'react'
import { Download, Eye, FolderOpen, HelpCircle, Keyboard, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { kalki, type DiagnosticsState } from '@/lib/bridge'
import { play } from '@/audio/sfx'

const GUIDES = [
  {
    title: 'Voice Assistant & Hold-to-Talk',
    body: 'Bind any keyboard or mouse side button under Settings -> General -> Talk button, or hold the Voice Assistant tile in the top Notch.',
  },
  {
    title: 'Customizing the 12-Tile Notch',
    body: 'Hover the top Notch pill and click the slider icon (Customize) to enable/disable or reorder AI Chat, Voice, Music, Focus, Clipboard, Tasks, Shortcuts and more.',
  },
  {
    title: 'Companion Rage Lock (Opt-in)',
    body: 'Disabled by default. Arm it in Settings -> Companion with explicit consent, customize 5–10 pokes, test safely via Preview, and press Escape anytime during the 3s glitch countdown to cancel.',
  },
  {
    title: 'Cinema Quiet & Media Detection',
    body: 'Native Spotify, Apple Music, VLC, and streaming sites adapt the Notch pill. Cinema Quiet Guard pauses alerts and floating animations while watching fullscreen or streaming cinema.',
  },
  {
    title: 'Privacy, Quota & Redacted Diagnostics',
    body: 'API keys and memories stay encrypted locally. Free Cloud quota keeps chats effortless; optional BYO keys or local Ollama/LM Studio work cleanly too.',
  },
]

const RELEASE_NOTES = [
  'Beta 10 Release Highlights: Expressive Obsidian Desktop Cat companion + 3D kalki_cat.glb & sprite atlas, rock-solid Mouse 5 Win32 fallback + zero-abort hold-to-talk, instant Windows WinRT Media Notch controls, DDC/CI & Bluetooth hardware capabilities, strict schedule validation & atomic trigger dispatch (manual/voice/app-open/schedule), and hardened encrypted memory & cloud sync.',
  'Note: Live physical hardware checks (microphone audio pickup, Mouse 5 across elevated apps, Sleep/Lock Power, and external monitor DDC/CI) depend on host Windows permissions and connected display hardware.',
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
  const [previewJson, setPreviewJson] = useState('')

  useEffect(() => {
    void kalki().diagnostics?.get().then(setDiag).catch(() => undefined)
  }, [])

  const togglePreviewDiagnostics = async () => {
    play('tick')
    if (previewJson) {
      setPreviewJson('')
      return
    }
    const r = await kalki().get<{ bundle?: Record<string, unknown> }>('/api/diagnostics/export')
    if (r.ok && r.data) {
      setPreviewJson(JSON.stringify(r.data.bundle ?? r.data, null, 2))
    }
  }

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
            <button type="button" onClick={() => void togglePreviewDiagnostics()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <Eye size={13} /> {previewJson ? 'Hide Preview' : 'Preview Redacted Payload'}
            </button>
            <button type="button" onClick={() => void exportDiagnostics()}
              className="kl-btn-press inline-flex items-center gap-1.5 rounded-full bg-fil px-4 py-1.5 text-[12.5px] font-semibold text-on-fil">
              <Download size={13} /> Export Diagnostics
            </button>
          </div>
        </header>

        {previewJson && (
          <section className="glass-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-fil">Redacted Diagnostics Preview (Secrets Stripped)</span>
              <button type="button" onClick={() => setPreviewJson('')} className="text-[11.5px] text-mut hover:text-text">Close</button>
            </div>
            <pre className="scroll-quiet max-h-56 overflow-auto rounded-lg border border-line bg-inset p-3 font-mono text-[11.5px] text-t2">{previewJson}</pre>
          </section>
        )}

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

        <div className="grid gap-3 md:grid-cols-2">
          <section className="glass-card p-5 space-y-2.5">
            <h2 className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Closed-Beta v2.0.0-beta.9 Notes</h2>
            <ul className="m-0 list-disc space-y-1.5 pl-4 text-[12.5px] leading-5 text-t2">
              {RELEASE_NOTES.map((note, idx) => <li key={idx}>{note}</li>)}
            </ul>
          </section>
          <section className="glass-card p-5 space-y-2.5">
            <h2 className="m-0 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <Trash2 size={12} className="text-dng" /> Uninstall & Clean Data Removal
            </h2>
            <p className="m-0 text-[12.5px] leading-5 text-mut">
              Standard Windows uninstall removes the app binaries while preserving your local profile. To wipe all local chats, encrypted memories, API vault keys, and crash logs permanently, delete <code className="rounded bg-inset px-1 py-0.5 font-mono text-[11px] text-t2">%APPDATA%\KALKI</code> and <code className="rounded bg-inset px-1 py-0.5 font-mono text-[11px] text-t2">%APPDATA%\kalki-desktop</code> after closing KALKI.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
