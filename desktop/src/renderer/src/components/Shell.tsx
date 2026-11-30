/**
 * The frame: a 36px title bar (Windows draws its own buttons on the right) and a rail.
 * Screens not rebuilt yet open in classic KALKI, and say so.
 */
import type { ReactNode } from 'react'
import { CalendarDays, Brain, Home, ExternalLink, Settings, Shield, SquarePen, Wrench } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'

const CLASSIC: Array<[string, string, typeof Home]> = [
  ['today', 'Today', CalendarDays],
  ['memory', 'Memory', Brain],
  ['workbench', 'Workbench', Wrench],
  ['security', 'Security', Shield],
  ['settings', 'Settings', Settings],
]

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
    <header className="drag flex h-9 shrink-0 items-center gap-3 pl-4 pr-[150px]">
      <span className="font-display text-[12px] font-semibold tracking-[0.18em] text-t2">KALKI</span>
      <span className="ml-auto inline-flex items-center gap-1.5 text-[11.5px] text-mut" role="status">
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
      className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] ${
        active ? 'bg-overlay text-text' : 'text-mut hover:bg-raised hover:text-t2'}`}>
      <Icon size={16} aria-hidden="true" />
      <span className="flex-1">{label}</span>
      {external && <ExternalLink size={12} className="opacity-0 group-hover:opacity-60" aria-label="opens classic KALKI" />}
    </button>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const newConversation = useStore((s) => s.newConversation)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const name = status?.owner && status.owner !== 'YourName' ? status.owner : ''
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Main" className="flex w-[200px] shrink-0 flex-col gap-1 px-3 pb-3">
          <RailButton label="Home" icon={Home} active onClick={() => {}} />
          <RailButton label="New conversation" icon={SquarePen} onClick={newConversation} />
          <div className="mt-4 mb-1 px-2.5 text-[10.5px] font-medium uppercase tracking-[0.12em] text-faint">In classic KALKI</div>
          {CLASSIC.map(([route, label, icon]) => (
            <RailButton key={route} label={label} icon={icon} external onClick={() => ready && kalki().openClassic(route)} />
          ))}
          <div className="mt-auto flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-mut">
            <span className="grid size-7 place-items-center rounded-full bg-overlay text-[12px] text-t2">{(name || 'K').slice(0, 1).toUpperCase()}</span>
            <span className="truncate">{name || 'Set your name in Settings'}</span>
          </div>
        </nav>
        <main className={`flex min-w-0 flex-1 flex-col rounded-tl-xl border-t border-l border-ls bg-base/80`}>
          {children}
        </main>
      </div>
    </div>
  )
}
