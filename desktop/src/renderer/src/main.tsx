/** One bundle, three windows: ?win=main (default), ?win=notch, ?win=pet. */
import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { kalki, type Prefs } from '@/lib/bridge'
import { startStore, useStore } from '@/state/store'
import { Shell, type Page } from '@/components/Shell'
import { SearchPalette } from '@/components/SearchPalette'
import { PersistentMusicPlayer } from '@/components/PersistentMusicPlayer'
import { Home } from '@/pages/Home'
import { StreamPage } from '@/pages/StreamPage'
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
import { AuthWindow } from '@/pages/AuthWindow'

const params = new URLSearchParams(location.search)
const win = params.get('win') ?? 'main'
if (win === 'main' && params.get('glass') === '1') document.documentElement.classList.add('glass')

const ROUTE_MAP: Record<string, { page: Page; sub?: PlannerTab }> = {
  home: { page: 'home' },
  chat: { page: 'chat' },
  stream: { page: 'stream' },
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
  const [searchOpen, setSearchOpen] = useState(false)
  const newConversation = useStore((s) => s.newConversation)
  const loadThread = useStore((s) => s.loadThread)

  const page = history[idx] ?? 'home'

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
      document.documentElement.dataset.theme = p.theme === 'light' ? 'light' : 'dark'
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
        {page === 'home' && <Home onOpenIntegrations={() => navigate('integrations')} />}
        {page === 'chat' && <Home onOpenIntegrations={() => navigate('integrations')} forceChatView onExitChatView={() => navigate('home')} />}
        {page === 'stream' && <StreamPage onOpenIntegrations={() => navigate('integrations')} />}
        {page === 'designs' && <DesignsPage onOpenSettings={() => navigate('settings')} />}
        {page === 'activities' && <ActivitiesPage />}
        {page === 'analytics' && <AnalyticsPage />}
        {page === 'alerts' && <AlertsPage onOpenAlertSettings={() => navigate('settings')} />}
        {page === 'plan' && <PlanPage />}
        {page === 'help' && <HelpPage />}
        {page === 'planner' && <PlannerPage initialTab={plannerTab} />}
        {page === 'memory' && <MemoryPage />}
        {page === 'integrations' && <IntegrationsPage />}
        {page === 'routines' && <RoutinesPage />}
        {page === 'music' && <MusicPage />}
        {page === 'system' && <SystemPage />}
        {page === 'settings' && <SettingsPage />}
      </Shell>
      <SearchPalette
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

const root = createRoot(document.getElementById('root')!)
if (win === 'auth') {
  root.render(<StrictMode><AuthWindow /></StrictMode>)
} else if (win === 'notch') {
  root.render(<StrictMode><NotchWindow /></StrictMode>)
} else if (win === 'pet') {
  root.render(<StrictMode><PetWindow /></StrictMode>)
} else if (win === 'pointer') {
  root.render(<StrictMode><PointerOverlay /></StrictMode>)
} else {
  startStore()
  root.render(<StrictMode><MainApp /></StrictMode>)
}
