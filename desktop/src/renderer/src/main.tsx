/** One bundle, multiple windows: ?win=main (default), ?win=notch, ?win=pet, ?win=pointer. */
import { applyTheme } from '@/lib/theme'
import { usePlan } from '@/lib/plan'
import { Component, StrictMode, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { kalki, type Prefs } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { isLabPage, Shell, type Page } from '@/components/Shell'
import { SearchPalette } from '@/components/SearchPalette'
import { PersistentMusicPlayer } from '@/components/PersistentMusicPlayer'
import { Home } from '@/pages/Home'
import { DesignsPage } from '@/pages/DesignsPage'
import { ActivitiesPage } from '@/pages/ActivitiesPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { AlertsPage } from '@/pages/AlertsPage'
import { PlanPage } from '@/pages/PlanPage'
import { HelpPage } from '@/pages/HelpPage'
import { PlannerPage, type PlannerTab } from '@/pages/PlannerPage'
import { MemoryPage } from '@/pages/MemoryPage'
import { IntegrationsPage } from '@/pages/IntegrationsPage'
import { RoutinesPage } from '@/pages/RoutinesPage'
import { MusicPage } from '@/pages/MusicPage'
import { SystemPage } from '@/pages/SystemPage'
import { SettingsPage } from '@/pages/Settings'
import { OnboardingPage } from '@/pages/OnboardingPage'
import { NotchWindow } from '@/notch/NotchWindow'
import { PetWindow } from '@/pet/PetWindow'
import { PointerOverlay } from '@/pointer/PointerOverlay'
import { GlitchOverlay } from '@/glitch/GlitchOverlay'
import { AuthWindow } from '@/pages/AuthWindow'

const params = new URLSearchParams(location.search)
const win = params.get('win') ?? 'main'
if (win === 'main' && params.get('glass') === '1') document.documentElement.classList.add('glass')

const ROUTE_MAP: Record<string, { page: Page; sub?: PlannerTab }> = {
  home: { page: 'home' },
  chat: { page: 'chat' },
  designs: { page: 'designs' },
  activities: { page: 'activities' },
  analytics: { page: 'analytics' },
  alerts: { page: 'alerts' },
  plan: { page: 'plan' },
  help: { page: 'help' },
  settings: { page: 'settings' },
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
  const [history, setHistory] = useState<Page[]>(['home'])
  const [idx, setIdx] = useState(0)
  const [plannerTab, setPlannerTab] = useState<PlannerTab>('today')
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const { plan } = usePlan()
  // Mode, palette and accent: re-applied when the prefs or the plan change.
  useEffect(() => { if (prefs) applyTheme(prefs, plan) }, [prefs, plan])
  const [searchOpen, setSearchOpen] = useState(false)
  const newConversation = useStore((s) => s.newConversation)
  const loadThread = useStore((s) => s.loadThread)

  const requestedPage = history[idx] ?? 'home'
  const page = !prefs?.labsEnabled && isLabPage(requestedPage) ? 'settings' : requestedPage

  const navigate = useCallback((next: Page, subTab?: string) => {
    if (next === 'planner' && (subTab === 'today' || subTab === 'notes' || subTab === 'tasks' || subTab === 'reminders')) {
      setPlannerTab(subTab)
    }
    setHistory((h) => {
      const cur = h[idx]
      if (cur === next) return h
      const sliced = [...h.slice(0, idx + 1), next]
      setIdx(sliced.length - 1)
      return sliced
    })
  }, [idx])

  const back = useCallback(() => { setIdx((i) => Math.max(0, i - 1)) }, [])
  const forward = useCallback(() => { setIdx((i) => Math.min(history.length - 1, i + 1)) }, [history.length])

  useEffect(() => {
    requestAnimationFrame(() => {
      const boot = document.getElementById('boot')
      boot?.classList.add('gone')
      setTimeout(() => boot?.remove(), 300)
    })
    const k = kalki()
    const syncPrefs = (p: Prefs) => {
      setPrefs(p)
      document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false'
    }
    void k.prefs.get().then(syncPrefs)
    const offPrefs = k.prefs.onChange(syncPrefs)
    const offRoute = k.onRoute((route) => {
      const mapped = ROUTE_MAP[route]
      if (mapped) navigate(mapped.page, mapped.sub)
    })
    const onKeyDown = (e: KeyboardEvent) => {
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
      offRoute()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [navigate, back, forward])

  if (prefs && !prefs.onboarded) {
    return <OnboardingPage prefs={prefs} />
  }

  return (
    <>
      <Shell
        page={page}
        onPage={(p) => navigate(p)}
        canBack={idx > 0}
        canForward={idx < history.length - 1}
        onBack={back}
        onForward={forward}
        onOpenSearch={() => setSearchOpen(true)}
      >
        {page === 'home' && <Home onOpenIntegrations={() => navigate('integrations')} onNavigate={(p) => navigate(p)} />}
        {page === 'chat' && <Home onOpenIntegrations={() => navigate('integrations')} onNavigate={(p) => navigate(p)} forceChatView onExitChatView={() => navigate('home')} />}
        {page === 'designs' && <DesignsPage onOpenSettings={() => navigate('settings')} />}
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
        {page === 'settings' && <SettingsPage key={requestedPage} onOpenIntegrations={() => navigate('integrations')} openLabPage={navigate} fromLabPage={isLabPage(requestedPage)} />}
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
    </>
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
  }

  render() {
    if (!this.state.hasError) return this.props.children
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

const root = createRoot(document.getElementById('root')!)
if (win === 'auth') {
  root.render(<StrictMode><RootErrorBoundary><AuthWindow /></RootErrorBoundary></StrictMode>)
} else if (win === 'notch') {
  root.render(<StrictMode><RootErrorBoundary><NotchWindow /></RootErrorBoundary></StrictMode>)
} else if (win === 'pet') {
  root.render(<StrictMode><RootErrorBoundary><PetWindow /></RootErrorBoundary></StrictMode>)
} else if (win === 'pointer') {
  root.render(<StrictMode><RootErrorBoundary><PointerOverlay /></RootErrorBoundary></StrictMode>)
} else if (win === 'glitch') {
  root.render(<StrictMode><RootErrorBoundary><GlitchOverlay /></RootErrorBoundary></StrictMode>)
} else {
  startStore()
  root.render(<StrictMode><RootErrorBoundary><MainApp /></RootErrorBoundary></StrictMode>)
}
