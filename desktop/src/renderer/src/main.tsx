/** One bundle, three windows: ?win=main (default), ?win=notch, ?win=pet. */
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { kalki } from '@/lib/bridge'
import { startStore } from '@/state/store'
import { Shell, type Page } from '@/components/Shell'
import { Home } from '@/pages/Home'
import { SettingsPage } from '@/pages/Settings'
import { NotchWindow } from '@/notch/NotchWindow'
import { PetWindow } from '@/pet/PetWindow'
import { AuthWindow } from '@/pages/AuthWindow'

const params = new URLSearchParams(location.search)
const win = params.get('win') ?? 'main'
// Windows 11 draws real acrylic glass behind the main window; the page lets it show through.
if (win === 'main' && params.get('glass') === '1') document.documentElement.classList.add('glass')

function MainApp() {
  const [page, setPage] = useState<Page>('home')
  useEffect(() => {
    // The first real screen has painted: fade the splash out.
    requestAnimationFrame(() => {
      const boot = document.getElementById('boot')
      boot?.classList.add('gone')
      setTimeout(() => boot?.remove(), 300)
    })
    return kalki().onRoute((route) => { if (route === 'settings' || route === 'home') setPage(route) })
  }, [])
  return (
    <Shell page={page} onPage={setPage}>
      {page === 'settings' ? <SettingsPage /> : <Home />}
    </Shell>
  )
}

const root = createRoot(document.getElementById('root')!)
if (win === 'auth') {
  root.render(<StrictMode><AuthWindow /></StrictMode>)
} else if (win === 'notch') {
  root.render(<StrictMode><NotchWindow /></StrictMode>)
} else if (win === 'pet') {
  root.render(<StrictMode><PetWindow /></StrictMode>)
} else {
  startStore()
  root.render(<StrictMode><MainApp /></StrictMode>)
}
