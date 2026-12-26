/**
 * Help Centre & Diagnostics Export:
 * - Searchable ecosystem guides, keyboard & mouse shortcuts reference
 * - Redacted diagnostics bundle export (all API keys & tokens stripped server-side)
 */
import { useEffect, useState } from 'react'
import { Download, Eye, FolderOpen, HelpCircle, Keyboard, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { kalki, type DiagnosticsState } from '@/lib/bridge'
import { uiText } from '@/lib/uiText'
import { play } from '@/audio/sfx'

const GUIDES = [
  {
    title: 'Voice Assistant & Hold-to-Talk',
    body: 'Bind any keyboard or mouse side button under Settings -> Voice -> Talk button, or hold the Voice Assistant tile in the top Notch.',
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
    body: 'Memories stay encrypted on your PC. KALKI Cloud works the moment you sign in: free every day, with more on Pro and Ultra.',
  },
]

const RELEASE_NOTES = [
  'KALKI 2.3: your pets can dress up. Pick a hoodie colour and add goggles, a watch and sneakers in Settings > Companion. Pulling a pet out of the notch works again.',
  'Northern Lights, Deep Space and Sakura Dusk are redrawn in much more detail, every scene gets a soft cinematic finish, and the theme picker shows each scene and palette as a live preview. With a scene on, the notch shows it behind frosted tiles.',
  'On getkalki.xyz: a new Invoices page with a numbered receipt for every payment, each downloadable as a PDF. KALKI is also on the Microsoft Store.',
  'KALKI 2.2: KALKI starts speaking much sooner. Pro voices like Ava, Brian and Emma answer in about a second, a slow voice server no longer leaves a reply unspoken, and a provider whose key stopped working is skipped instead of slowing every answer.',
  'Seven new live scenes, redrawn from scratch: Pookie Pink, Midnight Rain, Amber Horizon, Bioluminescent Sea, Cyber Matrix, Obsidian Forge and Frost Cabin. Free now includes Campfire Night and the Graphite and Rose Quartz palettes. The notch takes the colours of your palette and scene, and always shows the song that is playing.',
  'Your plan page shows how many months you have paid, when you started, your next payment and your payment history. KALKI also opens on PCs where Windows Smart App Control blocks the global talk key, instead of showing an error.',
  'KALKI 2.1: your plan (Free, Pro or Ultra) now shows correctly everywhere, Ultra included. New appearance options: Dark, Light or System, plus extra dark palettes on Pro and Ultra.',
  'Shield link checks no longer flag well-known sites such as instagram.com or microsoft.com for settings that only matter to their owners. Your account, receipts and cancellation are on getkalki.xyz under Account.',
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
            <button type="button" onClick={() => window.dispatchEvent(new Event('kalki:release-guide'))}
              className="min-h-11 rounded-xl bg-fil px-4 text-sm font-medium text-on-fil">{uiText('What’s new in KALKI')}</button>
            <details><summary className="cursor-pointer py-2 text-sm text-mut">{uiText('Earlier releases')}</summary>
            <ul className="m-0 list-disc space-y-1.5 pl-4 text-[12.5px] leading-5 text-t2">
              {RELEASE_NOTES.map((note, idx) => <li key={idx}>{note}</li>)}
            </ul>
            </details>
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
