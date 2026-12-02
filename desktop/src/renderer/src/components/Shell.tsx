/**
 * The main window frame: a 40px title bar (with sidebar toggle, back/forward history,
 * search trigger, and Windows caption buttons on the right), collapsible rail, notifications
 * popover, and keep-alive content host.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity, ArrowLeft, ArrowRight, BarChart3, Bell, Brain, CalendarDays, CreditCard,
  HelpCircle, Home, MessageSquare, Music2, Palette, PanelLeft, Plug, Radio,
  Search, Settings, Shield, Sparkles, SquarePen, Workflow,
} from 'lucide-react'
import { kalki, type AccountState, type Prefs, type UpdateState } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { BrandMark } from './BrandMark'
import { NotificationsPopover } from './NotificationsPopover'

export type Page =
  | 'home'
  | 'stream'
  | 'designs'
  | 'chat'
  | 'activities'
  | 'analytics'
  | 'integrations'
  | 'routines'
  | 'planner'
  | 'music'
  | 'memory'
  | 'alerts'
  | 'system'
  | 'plan'
  | 'help'
  | 'settings'

interface NavItem {
  page: Page
  label: string
  icon: typeof Home
  beta?: boolean
  badge?: number
}

const STREAM_NAV: NavItem[] = [
  { page: 'stream', label: 'Stream Panel', icon: Radio, beta: true },
]

const CREATIVE_NAV: NavItem[] = [
  { page: 'designs', label: 'Designs', icon: Palette },
]

const PRODUCTIVITY_NAV: NavItem[] = [
  { page: 'chat', label: 'Chat', icon: MessageSquare },
  { page: 'activities', label: 'Activities', icon: Activity },
  { page: 'analytics', label: 'Analytics', icon: BarChart3 },
]

const ASSISTANT_NAV: NavItem[] = [
  { page: 'integrations', label: 'Integrations', icon: Plug },
  { page: 'routines', label: 'Routines', icon: Workflow },
  { page: 'planner', label: 'Planner', icon: CalendarDays },
  { page: 'music', label: 'Music', icon: Music2 },
]

const SYSTEM_NAV: NavItem[] = [
  { page: 'memory', label: 'Memory', icon: Brain },
  { page: 'alerts', label: 'Alerts', icon: Bell },
  { page: 'system', label: 'System & Security', icon: Shield },
  { page: 'help', label: 'Help Centre', icon: HelpCircle },
  { page: 'settings', label: 'Settings', icon: Settings },
]

function Mark() {
  return <BrandMark size={20} />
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
  beta,
  badge,
  onClick,
}: {
  label: string
  icon: typeof Home
  active?: boolean
  collapsed?: boolean
  beta?: boolean
  badge?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={() => { play('tick'); onClick() }}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={`kl-btn-press group relative flex w-full items-center ${
        collapsed ? 'justify-center px-2 py-2' : 'gap-2.5 px-3 py-1.5'
      } rounded-lg text-left text-[12.5px] transition-colors ${
        active ? 'surface-pill-active text-text' : 'text-mut hover:bg-overlay hover:text-t2'
      }`}
    >
      {active && <span className="kl-nav-indicator absolute inset-y-1.5 left-0 w-[2.5px] rounded-full bg-fil" aria-hidden="true" />}
      <Icon size={15} strokeWidth={1.8} className="shrink-0 transition-transform duration-150 group-hover:translate-x-[1.5px]" aria-hidden="true" />
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
      {!collapsed && beta && (
        <span className="rounded bg-fil/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-fil">Beta</span>
      )}
      {!collapsed && typeof badge === 'number' && badge > 0 && (
        <span className="rounded-full bg-warn px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none text-[#140f08]">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
      {collapsed && typeof badge === 'number' && badge > 0 && (
        <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-warn" aria-hidden="true" />
      )}
    </button>
  )
}

function Section({ children, collapsed }: { children: ReactNode; collapsed: boolean }) {
  if (collapsed) return <div className="my-2 border-t border-subtle" aria-hidden="true" />
  return <div className="mt-3.5 mb-1 px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{children}</div>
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
  const unreadAlertsCount = useStore((s) => s.unreadAlertsCount)
  const setUnreadAlertsCount = useStore((s) => s.setUnreadAlertsCount)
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

  useEffect(() => {
    if (!ready) return
    void kalki().get<{ alerts?: Array<{ acknowledged?: boolean }> }>('/api/alerts/list').then((r) => {
      if (r.ok && Array.isArray(r.data?.alerts)) {
        setUnreadAlertsCount(r.data.alerts.filter((a) => !a.acknowledged).length)
      }
    }).catch(() => undefined)
  }, [ready, setUnreadAlertsCount])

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
          className={`kl-sidebar-motion flex shrink-0 flex-col px-2.5 pb-3 ${collapsed ? 'w-[60px]' : 'w-[224px]'}`}
        >
          <div className={`mb-1.5 flex shrink-0 items-center ${collapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            {!collapsed && <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Command Deck</span>}
            <NotificationsPopover />
          </div>

          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto pr-0.5">
            <RailButton label="Home" icon={Home} active={page === 'home'} collapsed={collapsed} onClick={() => onPage('home')} />

            <Section collapsed={collapsed}>Stream</Section>
            {STREAM_NAV.map((it) => (
              <RailButton key={it.page} label={it.label} icon={it.icon} beta={it.beta} active={page === it.page} collapsed={collapsed} onClick={() => onPage(it.page)} />
            ))}

            <Section collapsed={collapsed}>Creative</Section>
            {CREATIVE_NAV.map((it) => (
              <RailButton key={it.page} label={it.label} icon={it.icon} active={page === it.page} collapsed={collapsed} onClick={() => onPage(it.page)} />
            ))}

            <Section collapsed={collapsed}>Productivity</Section>
            {PRODUCTIVITY_NAV.map((it) => (
              <RailButton key={it.page} label={it.label} icon={it.icon} active={page === it.page} collapsed={collapsed} onClick={() => onPage(it.page)} />
            ))}
            {!collapsed && (
              <div className="mt-1 space-y-0.5 pl-2">
                <button
                  type="button"
                  onClick={() => { play('tick'); newConversation(); onPage('chat') }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[11.5px] text-mut transition-colors hover:bg-overlay/70 hover:text-t2"
                >
                  <SquarePen size={12} className="shrink-0 text-fil" />
                  <span>New conversation</span>
                </button>
                {recentThreads.slice(0, 4).map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => { void loadThread(th.id); onPage('chat') }}
                    title={th.title || 'Conversation'}
                    className={`block w-full truncate rounded-md px-2 py-1 text-left text-[11.5px] transition-colors ${
                      (page === 'home' || page === 'chat') && activeThreadId === th.id ? 'bg-overlay text-text' : 'text-faint hover:bg-overlay/60 hover:text-t2'
                    }`}
                  >
                    {th.title || 'Conversation'}
                  </button>
                ))}
              </div>
            )}

            <Section collapsed={collapsed}>Assistant</Section>
            {ASSISTANT_NAV.map((it) => (
              <RailButton key={it.page} label={it.label} icon={it.icon} active={page === it.page} collapsed={collapsed} onClick={() => onPage(it.page)} />
            ))}

            <Section collapsed={collapsed}>System</Section>
            {SYSTEM_NAV.map((it) => (
              <RailButton
                key={it.page}
                label={it.label}
                icon={it.icon}
                badge={it.page === 'alerts' ? unreadAlertsCount + (status?.pendingApprovals ?? 0) : undefined}
                active={page === it.page}
                collapsed={collapsed}
                onClick={() => onPage(it.page)}
              />
            ))}
          </div>

          {update?.phase === 'downloaded' && (
            <button
              type="button"
              onClick={() => { play('tick'); void kalki().updates?.install() }}
              title={`Restart to install v${update.availableVersion ?? ''}`}
              className={`kl-btn-press surface-card mt-2 flex shrink-0 items-center rounded-xl text-left text-[12px] hover:bg-overlay ${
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

          <div className="mt-2 shrink-0 space-y-1.5 border-t border-subtle pt-2">
            {!collapsed && (
              <button
                type="button"
                onClick={() => { play('tick'); onPage('plan') }}
                className={`kl-btn-press flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11.5px] transition-colors ${
                  page === 'plan'
                    ? 'bg-fil text-on-fil font-semibold'
                    : 'border border-fil/25 bg-fil/10 text-t2 hover:bg-fil/18'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles size={12} className={page === 'plan' ? 'text-on-fil' : 'text-fil'} />
                  <span>{(user?.profile?.plan ?? 'free') === 'pro' ? 'KALKI Pro' : 'Free Plan'}</span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider">
                  {(user?.profile?.plan ?? 'free') === 'pro' ? 'Manage' : 'Upgrade'}
                </span>
              </button>
            )}
            {collapsed && (
              <button
                type="button"
                onClick={() => { play('tick'); onPage('plan') }}
                title="Plan & Billing"
                className="kl-btn-press mx-auto grid size-8 place-items-center rounded-xl border border-fil/25 bg-fil/10 text-fil hover:bg-fil/20"
              >
                <CreditCard size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={() => { play('tick'); onPage('settings') }}
              title={collapsed ? (name || 'Profile & Settings') : undefined}
              className={`kl-btn-press flex w-full items-center rounded-xl py-1.5 text-left hover:bg-overlay ${
                collapsed ? 'justify-center px-1' : 'gap-2.5 px-2'
              }`}
            >
              {user?.imageUrl
                ? <img src={user.imageUrl} alt="" className="size-8 shrink-0 rounded-full" />
                : <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f3c98f] to-[#e2843a] font-mono text-[12px] font-semibold text-[#1a140d]">{(name || 'K').slice(0, 1).toUpperCase()}</span>}
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium text-t2">{name || 'Set your name'}</span>
                  <span className="block truncate font-mono text-[10px] uppercase tracking-wider text-faint">
                    {user ? (account.phase === 'signedIn' && account.offline ? 'Offline · Settings' : 'Account · Settings') : 'Local profile'}
                  </span>
                </span>
              )}
            </button>
          </div>
        </nav>

        <main className="glass-panel surface-main kl-bg-grid flex min-w-0 flex-1 flex-col rounded-tl-2xl">
          {children}
        </main>
      </div>
    </div>
  )
}
