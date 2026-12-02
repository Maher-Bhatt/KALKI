/**
 * The main window frame: a 40px title bar (with sidebar toggle, back/forward history,
 * search trigger, and Windows caption buttons on the right), collapsible rail, notifications
 * popover, and keep-alive content host.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, Brain, CalendarDays, Home, Music2, PanelLeft, Plug,
  Search, Settings, Shield, SquarePen, Workflow,
} from 'lucide-react'
import { kalki, type AccountState, type Prefs, type UpdateState } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { NotificationsPopover } from './NotificationsPopover'

export type Page = 'home' | 'planner' | 'memory' | 'integrations' | 'routines' | 'music' | 'system' | 'settings'

const WORKSPACE_NAV: Array<[Page, string, typeof Home]> = [
  ['planner', 'Planner', CalendarDays],
  ['memory', 'Memory', Brain],
  ['integrations', 'Integrations', Plug],
  ['routines', 'Routines', Workflow],
  ['music', 'Music', Music2],
]

const SYSTEM_NAV: Array<[Page, string, typeof Home]> = [
  ['system', 'System & Security', Shield],
  ['settings', 'Settings', Settings],
]

function Mark() {
  return (
    <svg viewBox="0 0 20 20" className="size-[18px] shrink-0" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="none" stroke="var(--color-lst)" strokeWidth="1.6" />
      <path d="M10 2 A8 8 0 0 1 18 10" fill="none" stroke="var(--color-fil)" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="10" r="2.4" fill="var(--color-fil)" />
    </svg>
  )
}

function TitleBar({
  collapsed,
  onToggleSidebar,
  canBack,
  canForward,
  onBack,
  onForward,
  onOpenSearch,
}: {
  collapsed: boolean
  onToggleSidebar: () => void
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
  onOpenSearch: () => void
}) {
  const sidecar = useStore((s) => s.sidecar)
  const status = useStore((s) => s.status)
  const waiting = status?.pendingApprovals ?? 0
  let state = { tone: 'bg-lst', text: 'Starting' }
  if (sidecar.phase === 'failed') state = { tone: 'bg-dng', text: 'Service stopped' }
  else if (sidecar.phase === 'ready' && status?.storeError) state = { tone: 'bg-dng', text: 'Data problem' }
  else if (sidecar.phase === 'ready' && waiting) state = { tone: 'bg-warn', text: waiting === 1 ? '1 approval waiting' : `${waiting} approvals waiting` }
  else if (sidecar.phase === 'ready' && status) state = { tone: 'bg-ok', text: 'Ready' }

  return (
    <header className="drag flex h-10 shrink-0 items-center gap-1.5 pl-3 pr-[150px]">
      <div className="no-drag flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => { play('tick'); onToggleSidebar() }}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="kl-btn-press grid size-7 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-t2"
        >
          <PanelLeft size={15} />
        </button>
        <button
          type="button"
          disabled={!canBack}
          onClick={() => { play('tick'); onBack() }}
          aria-label="Back"
          title="Back (Alt+Left)"
          className="kl-btn-press grid size-7 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-t2 disabled:opacity-25 disabled:hover:bg-transparent"
        >
          <ArrowLeft size={14} />
        </button>
        <button
          type="button"
          disabled={!canForward}
          onClick={() => { play('tick'); onForward() }}
          aria-label="Forward"
          title="Forward (Alt+Right)"
          className="kl-btn-press grid size-7 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-t2 disabled:opacity-25 disabled:hover:bg-transparent"
        >
          <ArrowRight size={14} />
        </button>
      </div>

      <div className="ml-2 flex items-center gap-2">
        <Mark />
        <span className="font-mono text-[12px] font-semibold tracking-[0.22em] text-t2">KALKI</span>
      </div>

      <button
        type="button"
        onClick={() => { play('tick'); onOpenSearch() }}
        className="no-drag kl-btn-press surface-pill ml-4 hidden h-7 items-center gap-2 rounded-lg px-2.5 text-[12px] text-mut hover:text-t2 sm:inline-flex"
      >
        <Search size={12} aria-hidden="true" />
        <span>Search</span>
        <kbd className="ml-2 rounded bg-overlay px-1.5 py-0.5 font-mono text-[10px] text-faint">Ctrl K</kbd>
      </button>

      <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-mut" role="status">
        <span className={`size-1.5 rounded-full ${state.tone}`} aria-hidden="true" />
        {state.text}
      </span>
    </header>
  )
}

function RailButton({
  label,
  icon: Icon,
  active,
  collapsed,
  onClick,
}: {
  label: string
  icon: typeof Home
  active?: boolean
  collapsed?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={() => { play('tick'); onClick() }}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={`kl-btn-press group relative flex w-full items-center ${
        collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2'
      } rounded-lg text-left text-[13px] ${
        active ? 'surface-pill-active text-text' : 'text-mut hover:bg-overlay hover:text-t2'
      }`}
    >
      {active && <span className="kl-nav-indicator absolute inset-y-2 left-0 w-[2.5px] rounded-full bg-fil" aria-hidden="true" />}
      <Icon size={16} strokeWidth={1.8} className="shrink-0 transition-transform duration-150 group-hover:translate-x-[1.5px]" aria-hidden="true" />
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
    </button>
  )
}

function Section({ children, collapsed }: { children: ReactNode; collapsed: boolean }) {
  if (collapsed) return <div className="my-2.5 border-t border-subtle" aria-hidden="true" />
  return <div className="mt-5 mb-1.5 px-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-faint">{children}</div>
}

export function Shell({
  page,
  onPage,
  canBack,
  canForward,
  onBack,
  onForward,
  onOpenSearch,
  children,
}: {
  page: Page
  onPage: (p: Page) => void
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
  onOpenSearch: () => void
  children: ReactNode
}) {
  const newConversation = useStore((s) => s.newConversation)
  const loadThread = useStore((s) => s.loadThread)
  const activeThreadId = useStore((s) => s.threadId)
  const recentThreads = useStore((s) => s.recentThreads)
  const setStartupGreeting = useStore((s) => s.setStartupGreeting)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [update, setUpdate] = useState<UpdateState | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const coldGreetedRef = useRef(false)
  const lastGreetAtRef = useRef(0)

  useEffect(() => {
    const k = kalki()
    k.account.get().then(setAccount)
    const offAccount = k.account.onChange(setAccount)
    k.prefs.get().then(setPrefs)
    const offPrefs = k.prefs.onChange(setPrefs)
    void k.updates?.get().then(setUpdate).catch(() => undefined)
    const offUpdates = k.updates?.onChange(setUpdate) ?? (() => {})
    return () => { offAccount(); offPrefs(); offUpdates() }
  }, [])

  const triggerGreeting = async (reason: 'boot' | 'reopen', hiddenDurationSec = 0) => {
    const latestPrefs = await kalki().prefs.get().catch(() => prefs)
    if (latestPrefs && !latestPrefs.onboarded) return
    const nowTs = Date.now()
    if (nowTs - lastGreetAtRef.current < 10_000) return
    lastGreetAtRef.current = nowTs
    const r = await kalki().post<{ ok?: boolean; text?: string; mood?: string; shouldSpeak?: boolean; enabled?: boolean }>(
      '/api/greeting/startup',
      { reason, hiddenSec: hiddenDurationSec, speak: true },
    )
    if (!r.ok || !r.data?.enabled || !r.data.text) return
    setStartupGreeting(r.data.text)
    kalki().pet.cue({ pose: r.data.mood === 'savage' ? 'smirk' : reason === 'reopen' ? 'wave' : 'happy' })
    if (r.data.shouldSpeak && !latestPrefs?.speechMuted) {
      void say(r.data.text)
    }
  }

  // Fires ONCE per session on initial sidecar ready — never on route navigation
  useEffect(() => {
    if (!ready || coldGreetedRef.current) return
    coldGreetedRef.current = true
    void triggerGreeting('boot', 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  useEffect(() => {
    if (!kalki().onAppOpened) return
    return kalki().onAppOpened?.((info) => {
      if (!ready) return
      void triggerGreeting(info.reason || 'reopen', info.hiddenDurationSec || 0)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const user = account.phase === 'signedIn' ? account.user : null
  const name = (status?.owner && status.owner !== 'YourName' ? status.owner : '') || user?.name || ''

  return (
    <div className="flex h-full flex-col">
      <TitleBar
        collapsed={collapsed}
        onToggleSidebar={() => setCollapsed((c) => !c)}
        canBack={canBack}
        canForward={canForward}
        onBack={onBack}
        onForward={onForward}
        onOpenSearch={onOpenSearch}
      />
      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Main"
          className={`kl-sidebar-motion flex shrink-0 flex-col px-2.5 pb-3 ${collapsed ? 'w-[60px]' : 'w-[216px]'}`}
        >
          <div className={`mb-2 flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            {!collapsed && <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-faint">Assistant</span>}
            <NotificationsPopover />
          </div>

          <RailButton label="Home" icon={Home} active={page === 'home'} collapsed={collapsed} onClick={() => onPage('home')} />
          <RailButton
            label="New conversation"
            icon={SquarePen}
            collapsed={collapsed}
            onClick={() => { newConversation(); onPage('home') }}
          />
          {!collapsed && recentThreads.length > 0 && (
            <div className="mt-1 space-y-0.5 pl-2">
              {recentThreads.slice(0, 4).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => { void loadThread(th.id); onPage('home') }}
                  title={th.title || 'Conversation'}
                  className={`block w-full truncate rounded-md px-2 py-1 text-left text-[11.5px] transition-colors ${
                    page === 'home' && activeThreadId === th.id ? 'bg-overlay text-text' : 'text-faint hover:bg-overlay/60 hover:text-t2'
                  }`}
                >
                  {th.title || 'Conversation'}
                </button>
              ))}
            </div>
          )}

          <Section collapsed={collapsed}>Workspace</Section>
          {WORKSPACE_NAV.map(([p, label, icon]) => (
            <RailButton key={p} label={label} icon={icon} active={page === p} collapsed={collapsed} onClick={() => onPage(p)} />
          ))}

          <Section collapsed={collapsed}>System</Section>
          {SYSTEM_NAV.map(([p, label, icon]) => (
            <RailButton key={p} label={label} icon={icon} active={page === p} collapsed={collapsed} onClick={() => onPage(p)} />
          ))}

          {update?.phase === 'downloaded' && (
            <button
              type="button"
              onClick={() => { play('tick'); void kalki().updates?.install() }}
              title={`Restart to install v${update.availableVersion ?? ''}`}
              className={`kl-btn-press surface-card mt-auto mb-2 flex items-center rounded-xl text-left text-[12px] hover:bg-overlay ${
                collapsed ? 'justify-center px-1 py-2' : 'justify-between gap-2 px-3 py-2'
              }`}
            >
              {collapsed ? (
                <span className="size-2 rounded-full bg-ok" aria-label="Update ready" />
              ) : (
                <>
                  <span className="min-w-0 truncate text-t2">Update v{update.availableVersion}</span>
                  <span className="shrink-0 rounded-md bg-fil px-2 py-0.5 font-mono text-[10.5px] font-semibold text-on-fil">Restart</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => { play('tick'); onPage('settings') }}
            title={collapsed ? (name || 'Profile & Settings') : undefined}
            className={`kl-btn-press ${update?.phase === 'downloaded' ? '' : 'mt-auto '}flex items-center rounded-xl py-2 text-left hover:bg-overlay ${
              collapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
            }`}
          >
            {user?.imageUrl
              ? <img src={user.imageUrl} alt="" className="size-8 shrink-0 rounded-full" />
              : <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f3c98f] to-[#e2843a] font-mono text-[12px] font-semibold text-[#1a140d]">{(name || 'K').slice(0, 1).toUpperCase()}</span>}
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-[13px] text-t2">{name || 'Set your name'}</span>
                <span className="block truncate font-mono text-[10.5px] uppercase tracking-wider text-faint">
                  {user ? (account.phase === 'signedIn' && account.offline ? 'Offline' : 'Signed in') : 'Local profile'}
                </span>
              </span>
            )}
          </button>
        </nav>

        <main className="glass-panel surface-main kl-bg-grid flex min-w-0 flex-1 flex-col rounded-tl-2xl">
          {children}
        </main>
      </div>
    </div>
  )
}
