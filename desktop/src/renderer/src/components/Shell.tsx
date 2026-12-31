import { uiText } from '@/lib/uiText'
/**
 * The main window frame: obsidian workstation shell inspired by KALKI's pixel-squircle K +
 * brand mark, unified header with search & online/companion indicators, uncluttered sidebar,
 * and Get Pro + User profile footer.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity, ArrowLeft, ArrowRight, BarChart3, Bell, Brain, CalendarDays, ChevronRight,
  CreditCard, HelpCircle, Home, MessageSquare, Music2, Palette, PanelLeft, Plug,
  Search, Settings, Shield, Sparkles, Workflow,
} from 'lucide-react'
import { kalki, type AccountState, type Prefs, type UpdateState } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'
import { say } from '@/audio/voiceEngine'
import { BrandMark } from './BrandMark'
import { NotificationsPopover } from './NotificationsPopover'
import { Bolt } from '@/pet/Bolt'
import { usePlan, usePlanSync } from '@/lib/plan'
import { SceneBackdrop } from '@/components/SceneBackdrop'
import { subscribeActiveLive } from '@/lib/theme'
import { effectiveScene, type LiveThemeSpec } from '../../../shared/theme'
import { AppTour, AppTourInvite } from './AppTour'
import { shouldShowRelease } from '@/lib/releaseGuide'
import { shouldOfferTour } from '@/lib/appTour'

const ReleaseGuide = lazy(() => import('./ReleaseGuide').then(module => ({ default: module.ReleaseGuide })))

export type Page =
  | 'home'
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
}

export const LAB_PAGES = ['designs', 'routines', 'activities', 'system', 'analytics'] as const satisfies readonly Page[]

export function isLabPage(page: Page): boolean {
  return LAB_PAGES.some((lab) => lab === page)
}

const PRIMARY_NAV: NavItem[] = [
  { page: 'home', label: 'Home', icon: Home },
  { page: 'chat', label: 'Chat', icon: MessageSquare },
  { page: 'music', label: 'Music', icon: Music2 },
  { page: 'planner', label: 'Planner', icon: CalendarDays },
  { page: 'memory', label: 'Memory', icon: Brain },
  { page: 'alerts', label: 'Alerts', icon: Bell },
]

const LAB_NAV: NavItem[] = [
  { page: 'integrations', label: 'Integrations', icon: Plug },
  { page: 'routines', label: 'Routines', icon: Workflow },
  { page: 'designs', label: 'Designs', icon: Palette },
  { page: 'activities', label: 'Activities', icon: Activity },
  { page: 'system', label: 'System & Security', icon: Shield },
  { page: 'analytics', label: 'Analytics', icon: BarChart3 },
]

const SYSTEM_NAV: NavItem[] = [
  { page: 'help', label: 'Help Centre', icon: HelpCircle },
  { page: 'settings', label: 'Settings', icon: Settings },
]

function RailButton({
  label,
  icon: Icon,
  active,
  collapsed,
  badge,
  onClick,
}: {
  label: string
  icon: typeof Home
  active?: boolean
  collapsed?: boolean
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
        collapsed ? 'justify-center px-2 py-2' : 'gap-2.5 px-3 py-2'
      } rounded-xl text-left text-[13px] transition-all ${
        active
          ? 'border border-fil/35 bg-gradient-to-r from-fil/16 to-fil/[0.03] font-medium text-text shadow-[inset_0_1px_0_var(--rule-subtle)]'
          : 'border border-transparent text-mut hover:bg-overlay/60 hover:text-t2'
      }`}
    >
      <Icon
        size={15}
        strokeWidth={1.85}
        className={`shrink-0 transition-transform duration-150 group-hover:translate-x-[1px] ${
          active ? 'text-fil' : 'text-mut group-hover:text-t2'
        }`}
        aria-hidden="true"
      />
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
      {!collapsed && typeof badge === 'number' && badge > 0 && (
        <span className="rounded-full bg-fil px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none text-on-fil">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
      {collapsed && typeof badge === 'number' && badge > 0 && (
        <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-fil" aria-hidden="true" />
      )}
    </button>
  )
}

export function Shell({
  page,
  onPage,
  liveActive,
  canBack,
  canForward,
  onBack,
  onForward,
  onOpenSearch,
  children,
}: {
  page: Page
  onPage: (p: Page, subTab?: string) => void
  liveActive: boolean
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
  onOpenSearch: () => void
  children: ReactNode
}) {
  const unreadAlertsCount = useStore((s) => s.unreadAlertsCount)
  const setUnreadAlertsCount = useStore((s) => s.setUnreadAlertsCount)
  const setStartupGreeting = useStore((s) => s.setStartupGreeting)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const sidecar = useStore((s) => s.sidecar)
  const [account, setAccount] = useState<AccountState>({ phase: 'checking' })
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [update, setUpdate] = useState<UpdateState | null>(null)
  const [releaseMode, setReleaseMode] = useState<'auto' | 'replay' | 'exploring'>('auto')
  const [visited, setVisited] = useState<number[]>([])
  const version = update?.currentVersion ?? ''
  const releasePending = account.phase === 'signedIn' && (releaseMode !== 'auto' || shouldShowRelease(prefs, version))
  const showRelease = releasePending && releaseMode !== 'exploring' && !liveActive
  const [celebrate, setCelebrate] = useState<{ plan: 'pro' | 'ultra'; founderNumber?: number | null; meetUrl?: string } | null>(null)
  // The app tour: offered once after the notch tour, and started any time from Settings or Help.
  const [tour, setTour] = useState<'off' | 'invite' | 'on'>('off')
  useEffect(() => {
    if (update && !liveActive && !releasePending && !celebrate && tour === 'off' && shouldOfferTour(prefs)) {
      const t = window.setTimeout(() => setTour((m) => (m === 'off' ? 'invite' : m)), 2500)
      return () => window.clearTimeout(t)
    }
  }, [prefs, tour, update, liveActive, releasePending, celebrate])
  useEffect(() => {
    const start = () => setTour('on')
    const replay = () => { setTour('off'); setReleaseMode('replay') }
    window.addEventListener('kalki:app-tour', start)
    window.addEventListener('kalki:release-guide', replay)
    return () => {
      window.removeEventListener('kalki:app-tour', start)
      window.removeEventListener('kalki:release-guide', replay)
    }
  }, [])
  const [collapsed, setCollapsed] = useState(false)
  const coldGreetedRef = useRef(false)
  const lastGreetAtRef = useRef(0)

  useEffect(() => {
    const k = kalki()
    let active = true
    let receivedAccount = false
    let receivedPrefs = false
    void k.account.get().then(next => { if (active && !receivedAccount) setAccount(next) })
    const offAccount = k.account.onChange(next => { receivedAccount = true; setAccount(next) })
    void k.prefs.get().then(next => {
      if (active) setPrefs(current => receivedPrefs && current ? { ...current, hotkeyAvailable: next.hotkeyAvailable } : next)
    })
    const offPrefs = k.prefs.onChange(next => {
      receivedPrefs = true
      setPrefs(current => ({ ...next, hotkeyAvailable: next.hotkeyAvailable ?? current?.hotkeyAvailable }))
    })
    void k.updates?.get().then(setUpdate).catch(() => undefined)
    const offUpdates = k.updates?.onChange(setUpdate) ?? (() => {})
    return () => { active = false; offAccount(); offPrefs(); offUpdates() }
  }, [])

  useEffect(() => {
    if (!ready) return
    void kalki().get<{ unreadCount?: number; alerts?: Array<{ acknowledged?: boolean; dismissed?: boolean }> }>('/api/alerts/list?limit=150').then((r) => {
      if (r.ok && r.data) {
        if (typeof r.data.unreadCount === 'number') {
          setUnreadAlertsCount(r.data.unreadCount)
        } else if (Array.isArray(r.data.alerts)) {
          setUnreadAlertsCount(r.data.alerts.filter((a) => !a.acknowledged && !a.dismissed).length)
        }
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
  usePlanSync(sidecar.phase === 'ready', true)
  const entitlement = usePlan()
  const scene = effectiveScene(prefs?.scene, entitlement.plan)
  const [activeLive, setActiveLive] = useState<LiveThemeSpec | null>(null)
  useEffect(() => subscribeActiveLive(setActiveLive), [])

  useEffect(() => {
    const b = user?.billing
    if (!b || b.provider !== 'razorpay') return
    if (b.plan !== 'pro' && b.plan !== 'ultra') return
    if (b.status !== 'active' && b.status !== 'cancelled') return
    if (b.until <= Date.now()) return
    const key = `kalki:celebrate:${user.id}:${b.plan}:${b.until}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch { /* ignore storage restrictions */ }
    setCelebrate({
      plan: b.plan,
      founderNumber: user.founderMember?.memberNumber ?? null,
      meetUrl: user.founderMember?.meetUrl || user.founderMember?.bookingUrl || '',
    })
    play('pop')
    kalki().pet.cue({ pose: 'happy' })
  }, [user?.id, user?.billing, user?.founderMember])

  let connState = { dot: 'bg-lst', text: 'Starting engine' }
  if (sidecar.phase === 'failed') connState = { dot: 'bg-dng', text: 'Service stopped' }
  else if (sidecar.phase === 'ready' && status?.storeError) connState = { dot: 'bg-dng', text: 'Data problem' }
  else if (sidecar.phase === 'ready' && (status?.pendingApprovals ?? 0) > 0) {
    connState = { dot: 'bg-warn', text: `${status!.pendingApprovals} waiting` }
  } else if (sidecar.phase === 'ready') {
    // Signed in to KALKI Cloud is not the same as it answering: show what the last real
    // check or call found (cloudHealth.ready: true / false / null = not checked yet).
    const cloudReady = status?.cloudHealth?.ready
    connState = status?.cloudConfigured
      ? cloudReady === true
        ? { dot: 'bg-ok', text: 'KALKI Cloud Online' }
        : cloudReady === false
          ? { dot: 'bg-warn', text: 'KALKI Cloud unavailable' }
          : { dot: 'bg-lst', text: 'Connecting to KALKI Cloud' }
      : status?.ollamaOnline
        ? { dot: 'bg-ok', text: 'Local AI Online' }
        : { dot: 'bg-ok', text: 'Ready' }
  }

  const togglePetVisibility = () => {
    play('tick')
    const nextVisible = !(prefs?.petVisible !== false && prefs?.companionVisibility !== 'hidden')
    void kalki().prefs.set({
      petVisible: nextVisible,
      companionVisibility: nextVisible ? 'always' : 'hidden',
      ...(nextVisible ? { petDocked: false } : {}),
    }).then(setPrefs)
  }

  return (
    <div className="kl-shell relative isolate flex h-full bg-inset">
      <SceneBackdrop scene={scene} live={activeLive} />
      {showRelease && prefs && update && (
        <Suspense fallback={null}>
        <ReleaseGuide key={version} prefs={prefs} update={update} visited={visited}
          onTry={(feature, index) => {
            setVisited(old => [...old.filter(i => i !== index), index])
            setReleaseMode('exploring')
            onPage(feature.page, feature.tab)
          }}
          onFinish={async startTour => {
            if (shouldShowRelease(prefs, version)) {
              const saved = await kalki().prefs.set({ seenReleases: [...(prefs.seenReleases ?? []), version] })
              if (!saved.seenReleases?.includes(version)) throw new Error('Release acknowledgement failed')
              setPrefs(saved)
            }
            setReleaseMode('auto')
            if (startTour) setTour('on')
          }}
        />
        </Suspense>
      )}
      {!showRelease && tour === 'on' && <AppTour onPage={onPage} onClose={() => setTour('off')} />}
      {!releasePending && tour === 'invite' && (
        <AppTourInvite
          onStart={() => { play('tick'); setTour('on') }}
          onLater={() => { setTour('off'); void kalki().prefs.set({ appTourDone: true }).then(setPrefs) }}
        />
      )}
      {/* Left Navigation Sidebar */}
      <aside
        aria-label="Sidebar"
        className={`kl-sidebar-motion flex shrink-0 flex-col border-r border-subtle bg-inset ${
          collapsed ? 'w-[64px]' : 'w-[228px]'
        }`}
      >
        <div className={`drag flex h-12 shrink-0 items-center border-b border-subtle px-3 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          <button
            type="button"
            onClick={() => { play('tick'); onPage('home') }}
            className="no-drag flex items-center gap-2.5 text-left"
          >
            <BrandMark size={24} />
            {!collapsed && (
              <span className="flex items-baseline gap-1.5">
                <span className="font-mono text-[13px] font-bold tracking-[0.2em] text-text">KALKI</span>
                <span className="surface-pill rounded px-1.5 py-0.5 font-mono text-[9.5px] text-mut">{version ? `v${version}` : 'v2.5.1'}</span>
              </span>
            )}
          </button>
          {!collapsed && <NotificationsPopover />}
        </div>

        <nav aria-label="Main" className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
          <div className="space-y-0.5">
            {(prefs?.labsEnabled ? [...PRIMARY_NAV, ...LAB_NAV] : PRIMARY_NAV).map((it) => (
              <RailButton
                key={it.page}
                label={uiText(it.label)}
                icon={it.icon}
                badge={it.page === 'alerts' ? unreadAlertsCount + (status?.pendingApprovals ?? 0) : undefined}
                active={page === it.page}
                collapsed={collapsed}
                onClick={() => onPage(it.page)}
              />
            ))}
          </div>

          <div className="my-3 border-t border-subtle" aria-hidden="true" />

          <div className="space-y-0.5">
            {SYSTEM_NAV.map((it) => (
              <RailButton
                key={it.page}
                label={uiText(it.label)}
                icon={it.icon}
                active={page === it.page}
                collapsed={collapsed}
                onClick={() => onPage(it.page)}
              />
            ))}
          </div>
        </nav>

        <div className="shrink-0 space-y-2 border-t border-subtle p-2.5">
          {update?.phase === 'downloaded' && (
            <button
              type="button"
              onClick={() => { play('tick'); void kalki().updates?.install() }}
              title={`Restart to install v${update.availableVersion ?? ''}`}
              className={`kl-btn-press flex w-full items-center rounded-xl border border-ok/35 bg-ok/10 text-left text-[12px] hover:bg-ok/15 ${
                collapsed ? 'justify-center px-1 py-2' : 'justify-between gap-2 px-3 py-2'
              }`}
            >
              {collapsed ? (
                <span className="size-2 rounded-full bg-ok" aria-label="Update ready" />
              ) : (
                <>
                  <span className="min-w-0 truncate text-text">Update v{update.availableVersion}</span>
                  <span className="shrink-0 rounded-md bg-ok px-2 py-0.5 font-mono text-[10px] font-bold text-on-fil">Restart</span>
                </>
              )}
            </button>
          )}

          {!collapsed ? (
            <button
              type="button"
              onClick={() => { play('tick'); onPage('plan') }}
              className={`kl-btn-press flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                page === 'plan'
                  ? 'border-fil bg-fil/20 text-text'
                  : 'border-fil/30 bg-gradient-to-r from-fil/14 via-fil/[0.06] to-transparent text-text hover:border-fil/55'
              }`}
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-fil/20 text-fil">
                <Sparkles size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-text">
                  {entitlement.paid ? `KALKI ${entitlement.label}` : 'Get Pro'}
                </span>
                <span className="block truncate text-[10.5px] text-mut">
                  {entitlement.paid ? 'Manage subscription' : 'Unlock more features'}
                </span>
              </span>
              <ChevronRight size={14} className="shrink-0 text-fil" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => { play('tick'); onPage('plan') }}
              title="Plan & Billing"
              className="kl-btn-press mx-auto grid size-9 place-items-center rounded-xl border border-fil/35 bg-fil/15 text-fil hover:bg-fil/25"
            >
              <CreditCard size={15} />
            </button>
          )}

          <button
            type="button"
            onClick={() => { play('tick'); onPage('settings') }}
            title={collapsed ? (name || 'Profile & Settings') : undefined}
            className={`kl-btn-press flex w-full items-center rounded-xl py-1.5 text-left hover:bg-overlay/60 ${
              collapsed ? 'justify-center px-1' : 'gap-2.5 px-2'
            }`}
          >
            {user?.imageUrl
              ? <img src={user.imageUrl} alt="" className="size-8 shrink-0 rounded-full object-cover" />
              : (
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ffd59a] to-fil font-mono text-[12px] font-bold text-on-fil">
                  {(name || 'K').slice(0, 1).toUpperCase()}
                </span>
              )}
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-text">{name || 'Set your name'}</span>
                <span className="block truncate text-[11px] text-mut">
                  {user
                    ? (account.phase === 'signedIn' && account.offline ? `${entitlement.label} Plan · offline` : `${entitlement.label} Plan`)
                    : 'Local profile'}
                </span>
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="drag flex h-12 shrink-0 items-center gap-2 border-b border-subtle bg-inset px-4 pr-[150px]">
          <div className="no-drag flex items-center gap-1">
            <button
              type="button"
              onClick={() => { play('tick'); setCollapsed((c) => !c) }}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="kl-btn-press grid size-7 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-text"
            >
              <PanelLeft size={15} />
            </button>
            <button
              type="button"
              disabled={!canBack}
              onClick={() => { play('tick'); onBack() }}
              aria-label="Back"
              title="Back (Alt+Left)"
              className="kl-btn-press grid size-7 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-text disabled:opacity-25 disabled:hover:bg-transparent"
            >
              <ArrowLeft size={14} />
            </button>
            <button
              type="button"
              disabled={!canForward}
              onClick={() => { play('tick'); onForward() }}
              aria-label="Forward"
              title="Forward (Alt+Right)"
              className="kl-btn-press grid size-7 place-items-center rounded-lg text-mut hover:bg-overlay hover:text-text disabled:opacity-25 disabled:hover:bg-transparent"
            >
              <ArrowRight size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => { play('tick'); onOpenSearch() }}
            className="no-drag kl-btn-press ml-2 hidden h-8 w-full max-w-[380px] items-center gap-2.5 rounded-xl border border-line bg-raised px-3 text-[12.5px] text-mut transition-colors hover:border-lst hover:text-t2 sm:inline-flex"
          >
            <Search size={13} className="shrink-0 text-faint" aria-hidden="true" />
            <span className="truncate">Search KALKI…</span>
            <kbd className="ml-auto rounded border border-subtle bg-overlay px-1.5 py-0.5 font-mono text-[10px] text-faint">Ctrl K</kbd>
          </button>

          <div className="no-drag ml-auto flex items-center gap-2.5">
            <span
              className="hidden items-center gap-2 rounded-full border border-subtle bg-raised px-3 py-1 text-[11.5px] text-t2 md:inline-flex"
              role="status"
              title={status?.cloudHealth?.detail || connState.text}
            >
              <span className={`size-2 rounded-full ${connState.dot}`} aria-hidden="true" />
              <span>{connState.text}</span>
            </span>

            <button
              type="button"
              onClick={togglePetVisibility}
              title={prefs?.petVisible === false ? 'Show Floating Companion (Alt+Shift+K)' : 'Hide Floating Companion (Alt+Shift+K)'}
              aria-label="Toggle Floating Companion"
              className={`kl-btn-press grid size-8 place-items-center rounded-xl border transition-colors ${
                prefs?.petVisible !== false
                  ? 'border-fil/40 bg-fil/10 hover:border-fil/70'
                  : 'border-subtle bg-raised opacity-60 hover:opacity-100'
              }`}
            >
              <Bolt pose="happy" size={20} headOnly paused />
            </button>
          </div>
        </header>
        {releaseMode === 'exploring' && !liveActive && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-panel px-4">
            <button type="button" className="release-return no-drag" onClick={() => setReleaseMode('replay')}>
              <ArrowLeft size={15}/> {uiText('Back to what’s new')} · {version}
            </button>
          </div>
        )}
        <main className="surface-main kl-bg-grid flex min-h-0 flex-1 flex-col">
          {children}
        </main>
      </div>

      {!releasePending && celebrate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Welcome to KALKI ${celebrate.plan === 'ultra' ? 'Ultra' : 'Pro'}`}
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4 backdrop-blur-sm"
        >
          <div className="glass-card w-full max-w-md space-y-4 border border-fil/50 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-fil/20 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-fil">
                Plan unlocked
              </span>
              <Bolt pose="happy" size={28} headOnly />
            </div>
            <div>
              <h2 className="m-0 font-display text-[24px] font-semibold text-text">
                Welcome to KALKI {celebrate.plan === 'ultra' ? 'Ultra' : 'Pro'}!
              </h2>
              <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-mut">
                Thank you for backing KALKI. Your higher daily limits, new desktop companions, scenes, and palettes are live right now.
              </p>
            </div>
            {celebrate.founderNumber && (
              <div className="rounded-xl border border-fil/40 bg-fil/10 p-3.5 text-[12.5px]">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-fil">
                  Founders Circle · Member #{celebrate.founderNumber} / 100
                </div>
                <p className="m-0 mt-1 text-t2">
                  You unlocked a 1-on-1 online meet with founder Maher Bhatt! Open your account page to pick your slot.
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {celebrate.founderNumber && (
                <button
                  type="button"
                  onClick={() => {
                    void kalki().openExternal?.(celebrate.meetUrl || 'https://getkalki.xyz/account')
                    setCelebrate(null)
                  }}
                  className="kl-btn-press rounded-xl border border-fil/40 bg-fil/15 px-3.5 py-2 text-[12.5px] font-semibold text-fil hover:bg-fil/25"
                >
                  Schedule Founder Meet
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  play('tick')
                  setCelebrate(null)
                  onPage('designs')
                }}
                className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[12.5px] font-semibold text-on-fil hover:opacity-90"
              >
                Explore pets &amp; scenes
              </button>
              <button
                type="button"
                onClick={() => setCelebrate(null)}
                className="rounded-xl bg-raised px-3.5 py-2 text-[12.5px] text-t2 hover:text-text"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
