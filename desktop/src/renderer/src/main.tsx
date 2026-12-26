import { changeUiLanguage, useUiLanguage } from '@/lib/uiText'
/** One bundle, multiple windows: ?win=main (default), ?win=notch, ?win=pet, ?win=pointer. */
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import { startLiveAudioAndScreen, stopLiveAudioAndScreen } from '@/audio/liveEngine'
import { applyTheme } from '@/lib/theme'
import { usePlan } from '@/lib/plan'
import { Component, StrictMode, Suspense, lazy, startTransition, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { kalki, type LiveCopilotState, type Prefs } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { isLabPage, Shell, type Page } from '@/components/Shell'
import { SearchPalette } from '@/components/SearchPalette'
import { PersistentMusicPlayer } from '@/components/PersistentMusicPlayer'
import { Home } from '@/pages/Home'
import type { PlannerTab } from '@/pages/PlannerPage'
import type { SettingsTab } from '@/components/settings/settingsData'

const DesignsPage = lazy(() => import('@/pages/DesignsPage').then((m) => ({ default: m.DesignsPage })))
const ActivitiesPage = lazy(() => import('@/pages/ActivitiesPage').then((m) => ({ default: m.ActivitiesPage })))
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })))
const AlertsPage = lazy(() => import('@/pages/AlertsPage').then((m) => ({ default: m.AlertsPage })))
const PlanPage = lazy(() => import('@/pages/PlanPage').then((m) => ({ default: m.PlanPage })))
const HelpPage = lazy(() => import('@/pages/HelpPage').then((m) => ({ default: m.HelpPage })))
const PlannerPage = lazy(() => import('@/pages/PlannerPage').then((m) => ({ default: m.PlannerPage })))
const MemoryPage = lazy(() => import('@/pages/MemoryPage').then((m) => ({ default: m.MemoryPage })))
const IntegrationsPage = lazy(() => import('@/pages/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })))
const RoutinesPage = lazy(() => import('@/pages/RoutinesPage').then((m) => ({ default: m.RoutinesPage })))
const MusicPage = lazy(() => import('@/pages/MusicPage').then((m) => ({ default: m.MusicPage })))
const SystemPage = lazy(() => import('@/pages/SystemPage').then((m) => ({ default: m.SystemPage })))
const SettingsPage = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.SettingsPage })))
const OnboardingPage = lazy(() => import('@/pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))
const NotchWindow = lazy(() => import('@/notch/NotchWindow').then((m) => ({ default: m.NotchWindow })))
const PetWindow = lazy(() => import('@/pet/PetWindow').then((m) => ({ default: m.PetWindow })))
const PointerOverlay = lazy(() => import('@/pointer/PointerOverlay').then((m) => ({ default: m.PointerOverlay })))
const GlitchOverlay = lazy(() => import('@/glitch/GlitchOverlay').then((m) => ({ default: m.GlitchOverlay })))
const AuthWindow = lazy(() => import('@/pages/AuthWindow').then((m) => ({ default: m.AuthWindow })))

const params = new URLSearchParams(location.search)
const win = params.get('win') ?? 'main'
if (win === 'main' && params.get('glass') === '1') document.documentElement.classList.add('glass')
if (win === 'main' && params.get('ob') === '0') void import('@/pages/OnboardingPage')

function dismissBootSplash(): void {
  const boot = document.getElementById('boot')
  if (!boot || boot.classList.contains('gone')) return
  boot.classList.add('gone')
  setTimeout(() => boot.remove(), 320)
}

const ROUTE_MAP: Record<string, { page: Page; sub?: string }> = {
  home: { page: 'home' },
  chat: { page: 'chat' },
  designs: { page: 'designs' },
  activities: { page: 'activities' },
  analytics: { page: 'analytics' },
  alerts: { page: 'alerts' },
  plan: { page: 'plan' },
  help: { page: 'help' },
  settings: { page: 'settings' },
  themes: { page: 'settings', sub: 'themes' },
  planner: { page: 'planner', sub: 'today' },
  today: { page: 'planner', sub: 'today' },
  notes: { page: 'planner', sub: 'notes' },
  tasks: { page: 'planner', sub: 'tasks' },
  reminders: { page: 'planner', sub: 'reminders' },
  memory: { page: 'memory' },
  integrations: { page: 'integrations' },
  routines: { page: 'routines' },
  music: { page: 'music' },
  system: { page: 'system' },
  workbench: { page: 'system' },
  security: { page: 'system' },
}

function MainApp() {
  useUiLanguage()
  const [history, setHistory] = useState<Page[]>(['home'])
  const [idx, setIdx] = useState(0)
  const [plannerTab, setPlannerTab] = useState<PlannerTab>('today')
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>(undefined)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [themeReady, setThemeReady] = useState(false)
  const [onboardingReady, setOnboardingReady] = useState(params.get('ob') === '1')
  const [installedThemes, setInstalledThemes] = useState<import('@/lib/theme').CustomThemeManifest[]>([])
  const { plan, ownedMarketplaceIds } = usePlan()
  // The main window owns the stream even when the optional notch is disabled.
  const [live, setLive] = useState<LiveCopilotState | null>(null)
  useEffect(() => {
    const bridge = kalki().live
    if (!bridge) return
    let initial = true
    const update = (value: LiveCopilotState) => {
      initial = false
      setLive(value)
      if (value.active) {
        void startLiveAudioAndScreen({
          mic: value.streamingMic !== false,
          screen: Boolean(value.streamingScreen),
          nativeScreen: Boolean(value.nativeScreen),
        })
      } else stopLiveAudioAndScreen()
    }
    const off = bridge.onState(update)
    void bridge.getState().then(r => {
      if (initial && r.ok && r.data) update(r.data)
    }).catch(() => undefined)
    return () => { initial = false; off(); stopLiveAudioAndScreen() }
  }, [])
  const ownershipKey = JSON.stringify([plan,...ownedMarketplaceIds])
  useEffect(()=>{
    let current=true
    void kalki().themes?.list().then(items=>{if(current)setInstalledThemes(items??[])})
      .catch(()=>{if(current)setInstalledThemes([])})
    return ()=>{current=false}
  },[ownershipKey])
  // Mode, palette, custom packs and accent: re-applied when prefs, plan, or installed packs change.
  useEffect(() => {
    if (!prefs) return
    applyTheme(prefs, plan, installedThemes, ownedMarketplaceIds)
    setThemeReady(true)
  }, [prefs, plan, installedThemes, ownedMarketplaceIds])
  const [searchOpen, setSearchOpen] = useState(false)
  const newConversation = useStore((s) => s.newConversation)
  const loadThread = useStore((s) => s.loadThread)

  const requestedPage = history[idx] ?? 'home'
  const page = !prefs?.labsEnabled && isLabPage(requestedPage) ? 'settings' : requestedPage

  const navigate = useCallback((next: Page, subTab?: string) => {
    startTransition(() => {
      if (next === 'planner' && (subTab === 'today' || subTab === 'notes' || subTab === 'tasks' || subTab === 'reminders')) {
        setPlannerTab(subTab)
      }
      if (next === 'settings') {
        setSettingsTab((subTab as SettingsTab | undefined) || undefined)
      }
      setHistory((h) => {
        const cur = h[idx]
        if (cur === next) return h
        const sliced = [...h.slice(0, idx + 1), next]
        setIdx(sliced.length - 1)
        return sliced
      })
    })
  }, [idx])

  const back = useCallback(() => { setIdx((i) => Math.max(0, i - 1)) }, [])
  const forward = useCallback(() => { setIdx((i) => Math.min(history.length - 1, i + 1)) }, [history.length])

  useEffect(() => {
    const failSafe = window.setTimeout(dismissBootSplash, 900)
    return () => clearTimeout(failSafe)
  }, [])

  useEffect(() => {
    if (!prefs || !themeReady) return
    if (prefs.onboarded || onboardingReady) {
      requestAnimationFrame(() => dismissBootSplash())
    }
  }, [prefs, themeReady, onboardingReady])

  useEffect(() => {
    const k = kalki()
    const syncPrefs = (p: Prefs) => {
      setPrefs(p)
      document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false'
    }
    void k.prefs.get().then(syncPrefs)
    const offPrefs = k.prefs.onChange(syncPrefs)
    const offThemes = k.themes?.onChanged((items) => setInstalledThemes(items ?? []))
    const offRoute = k.onRoute((route) => {
      const mapped = ROUTE_MAP[route]
      if (mapped) navigate(mapped.page, mapped.sub)
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog.release-guide[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        back()
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        forward()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      offPrefs()
      offThemes?.()
      offRoute()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [navigate, back, forward])

  if (!prefs) {
    return <div className="h-full bg-void" />
  }

  if (!prefs.onboarded) {
    return (
      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>
          <Suspense fallback={<div className="h-full bg-void" />}>
            <OnboardingPage prefs={prefs} onReady={() => setOnboardingReady(true)} />
          </Suspense>
        </LazyMotion>
      </MotionConfig>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation}>
      {live?.active && page !== 'home' && page !== 'chat' && (
        <button type="button" className="fixed bottom-5 right-5 z-50 rounded-full bg-fil px-5 py-3 font-semibold text-black"
          onClick={() => { stopLiveAudioAndScreen(); void kalki().live?.stop() }}>
          {live.streamingScreen ? 'Sharing primary screen · Stop Live' : 'Microphone active · Stop Live'}
        </button>
      )}
      <Shell
        page={page}
        onPage={navigate}
        liveActive={Boolean(live?.active)}
        canBack={idx > 0}
        canForward={idx < history.length - 1}
        onBack={back}
        onForward={forward}
        onOpenSearch={() => setSearchOpen(true)}
      >
        <Suspense fallback={<div className="flex-1" />}>
          {page === 'home' && <Home onOpenIntegrations={() => navigate('integrations')} onNavigate={navigate} />}
          {page === 'chat' && <Home onOpenIntegrations={() => navigate('integrations')} onNavigate={navigate} forceChatView onExitChatView={() => navigate('home')} />}
          {page === 'designs' && <DesignsPage onOpenSettings={() => navigate('settings', 'themes')} />}
          {page === 'activities' && <ActivitiesPage />}
          {page === 'analytics' && <AnalyticsPage />}
          {page === 'alerts' && <AlertsPage onOpenAlertSettings={() => navigate('settings')} />}
          {page === 'plan' && <PlanPage />}
          {page === 'help' && <HelpPage />}
          {page === 'planner' && <PlannerPage initialTab={plannerTab} />}
          {page === 'memory' && <MemoryPage />}
          {page === 'integrations' && <IntegrationsPage key={String(prefs?.labsEnabled)} labsEnabled={prefs?.labsEnabled === true} />}
          {page === 'routines' && <RoutinesPage />}
          {page === 'music' && <MusicPage />}
          {page === 'system' && <SystemPage />}
          {page === 'settings' && (
            <SettingsPage
              key={`${requestedPage}:${settingsTab ?? 'default'}`}
              onOpenIntegrations={() => navigate('integrations')}
              openLabPage={navigate}
              fromLabPage={isLabPage(requestedPage)}
              initialTab={settingsTab}
            />
          )}
        </Suspense>
      </Shell>
      <SearchPalette
        labsEnabled={prefs?.labsEnabled === true}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={navigate}
        onNewConversation={newConversation}
        onLoadThread={(tid) => void loadThread(tid)}
      />
      <PersistentMusicPlayer onOpenMusicPage={() => navigate('music')} />
      </LazyMotion>
    </MotionConfig>
  )
}

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string; diagId: string }
> {
  state = { hasError: false, message: '', diagId: '' }

  static getDerivedStateFromError(error: Error) {
    const cleanMsg = String(error?.message || 'Unexpected render error')
      .replace(/[A-Za-z]:\\Users\\[^\\/\s"']+/gi, 'C:\\Users\\<user>')
      .slice(0, 180)
    const diagId = `ERR-${Date.now().toString(36).toUpperCase()}`
    return { hasError: true, message: cleanMsg, diagId }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[kalki] UI boundary caught error:', error, info.componentStack)
    if (win === 'notch') {
      kalki().notch?.resize?.({ width: 260, height: 56, expanded: true, closing: false })
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    if (win === 'notch') {
      return (
        <div data-hit className="flex items-center justify-between gap-2 rounded-full border border-white/15 bg-[#12100d] px-3 py-2 text-[#f8efe2]">
          <span className="truncate font-mono text-[10.5px] text-[#f0a24f]">Notch recovered · {this.state.diagId}</span>
          <button
            type="button"
            onClick={() => location.reload()}
            className="shrink-0 rounded-full bg-[#f0a24f] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#1a1008]"
          >
            Reload
          </button>
        </div>
      )
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0a09] p-6 text-[#f8efe2]">
        <div className="w-full max-w-[440px] space-y-4 rounded-2xl border border-white/10 bg-[#12100d] p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#f0a24f]">
            KALKI Recovery · {this.state.diagId}
          </div>
          <h1 className="m-0 text-[18px] font-semibold">Something hit a snag</h1>
          <p className="m-0 text-[13px] leading-5 text-[#a6a4a0]">{this.state.message}</p>
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => location.reload()}
              className="rounded-xl bg-[#f0a24f] px-4 py-2 text-[13px] font-semibold text-[#1a1008]"
            >
              Reload view
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '', diagId: '' })}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-[13px] text-[#f4f0e8]"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    )
  }
}

if (win !== 'auth') {
  const bridge = kalki()
  let received = false
  bridge.prefs.onChange(next => { received = true; void changeUiLanguage(next.uiLanguage) })
  void bridge.prefs.get().then(initial => { if (!received) void changeUiLanguage(initial.uiLanguage) })
}

const root = createRoot(document.getElementById('root')!)
if (win === 'auth') {
  dismissBootSplash()
  root.render(<StrictMode><RootErrorBoundary><Suspense fallback={null}><AuthWindow /></Suspense></RootErrorBoundary></StrictMode>)
} else if (win === 'notch') {
  root.render(<StrictMode><RootErrorBoundary><Suspense fallback={null}><NotchWindow /></Suspense></RootErrorBoundary></StrictMode>)
} else if (win === 'pet') {
  root.render(<StrictMode><RootErrorBoundary><Suspense fallback={null}><PetWindow /></Suspense></RootErrorBoundary></StrictMode>)
} else if (win === 'pointer') {
  root.render(<StrictMode><RootErrorBoundary><Suspense fallback={null}><PointerOverlay /></Suspense></RootErrorBoundary></StrictMode>)
} else if (win === 'glitch') {
  root.render(<StrictMode><RootErrorBoundary><Suspense fallback={null}><GlitchOverlay /></Suspense></RootErrorBoundary></StrictMode>)
} else {
  startStore()
  root.render(<StrictMode><RootErrorBoundary><MainApp /></RootErrorBoundary></StrictMode>)
}
