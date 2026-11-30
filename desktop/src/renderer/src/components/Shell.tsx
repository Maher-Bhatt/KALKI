/**
 * The main window frame: a 40px title bar (Windows draws its own buttons on the right),
 * a quiet rail, and the page. Screens not rebuilt yet open classic KALKI and say so.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Brain, CalendarDays, ExternalLink, Home, Settings, Shield, SquarePen, Wrench } from 'lucide-react'
import { kalki, type AccountState } from '@/lib/bridge'
import { useStore } from '@/state/store'

export type Page = 'home' | 'settings'

const CLASSIC: Array<[string, string, typeof Home]> = [
  ['today', 'Today', CalendarDays],
  ['memory', 'Memory', Brain],
  ['workbench', 'Workbench', Wrench],
  ['security', 'Security', Shield],
]

function Mark() {
  return (
    <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="none" stroke="#3a3a3a" strokeWidth="1.6" />
      <path d="M10 2 A8 8 0 0 1 18 10" fill="none" stroke="#efe3cf" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="10" r="2.4" fill="#efe3cf" />
    </svg>
  )
}

function TitleBar() {
  const sidecar = useStore((s) => s.sidecar)
  const status = useStore((s) => s.status)
  const waiting = status?.pendingApprovals ?? 0
  let state = { tone: 'bg-lst', text: 'Starting' }
  if (sidecar.phase === 'failed') state = { tone: 'bg-dng', text: 'Service stopped' }
  else if (sidecar.phase === 'ready' && status?.storeError) state = { tone: 'bg-dng', text: 'Data problem' }
  else if (sidecar.phase === 'ready' && waiting) state = { tone: 'bg-warn', text: waiting === 1 ? '1 approval waiting' : `${waiting} approvals waiting` }
  else if (sidecar.phase === 'ready' && status) state = { tone: 'bg-ok', text: 'Ready' }
  return (
    <header className="drag flex h-10 shrink-0 items-center gap-2.5 pl-4 pr-[150px]">
      <Mark />
      <span className="font-mono text-[12px] font-semibold tracking-[0.22em] text-t2">KALKI</span>
      <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-mut" role="status">
        <span className={`size-1.5 rounded-full ${state.tone}`} aria-hidden="true" />
        {state.text}
      </span>
    </header>
  )
}

function RailButton({ label, icon: Icon, active, onClick, external }: {
  label: string; icon: typeof Home; active?: boolean; onClick: () => void; external?: boolean
}) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined}
      className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] transition-colors ${
        active ? 'bg-white/8 text-text' : 'text-mut hover:bg-white/5 hover:text-t2'}`}>
      {active && <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-fil" aria-hidden="true" />}
      <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
      <span className="flex-1">{label}</span>
      {external && <ExternalLink size={12} className="opacity-0 transition-opacity group-hover:opacity-60" aria-label="opens classic KALKI" />}
    </button>
  )
}

function Section({ children }: { children: ReactNode }) {
  return <div className="mt-5 mb-1.5 px-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-faint">{children}</div>
}

export function Shell({ page, onPage, children }: { page: Page; onPage: (p: Page) => void; children: ReactNode }) {
  const newConversation = useStore((s) => s.newConversation)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  useEffect(() => {
    kalki().account.get().then(setAccount)
    return kalki().account.onChange(setAccount)
  }, [])
  const user = account.phase === 'signedIn' ? account.user : null
  const name = (status?.owner && status.owner !== 'YourName' ? status.owner : '') || user?.name || ''
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Main" className="flex w-[216px] shrink-0 flex-col px-3 pb-3">
          <RailButton label="Home" icon={Home} active={page === 'home'} onClick={() => onPage('home')} />
          <RailButton label="New conversation" icon={SquarePen} onClick={() => { newConversation(); onPage('home') }} />
          <RailButton label="Settings" icon={Settings} active={page === 'settings'} onClick={() => onPage('settings')} />
          <Section>In classic KALKI</Section>
          {CLASSIC.map(([route, label, icon]) => (
            <RailButton key={route} label={label} icon={icon} external onClick={() => ready && kalki().openClassic(route)} />
          ))}
          <button type="button" onClick={() => onPage('settings')}
            className="mt-auto flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-white/5">
            {user?.imageUrl
              ? <img src={user.imageUrl} alt="" className="size-8 rounded-full" />
              : <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-[#f3c98f] to-[#e2843a] font-mono text-[12px] font-semibold text-[#1a140d]">{(name || 'K').slice(0, 1).toUpperCase()}</span>}
            <span className="min-w-0">
              <span className="block truncate text-[13px] text-t2">{name || 'Set your name'}</span>
              <span className="block truncate font-mono text-[10.5px] uppercase tracking-wider text-faint">{user ? (account.phase === 'signedIn' && account.offline ? 'Offline' : 'Signed in') : 'Local profile'}</span>
            </span>
          </button>
        </nav>
        <main className="glass-panel flex min-w-0 flex-1 flex-col rounded-tl-2xl bg-black/25">
          {children}
        </main>
      </div>
    </div>
  )
}
