import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { startStore } from '@/state/store'
import { Shell } from '@/components/Shell'
import { Home } from '@/pages/Home'

function App() {
  useEffect(() => {
    // The first real screen has painted: fade the splash out.
    requestAnimationFrame(() => {
      const boot = document.getElementById('boot')
      boot?.classList.add('gone')
      setTimeout(() => boot?.remove(), 300)
    })
  }, [])
  return (
    <Shell>
      <Home />
    </Shell>
  )
}

// Acrylic is a Windows 11 backdrop. Anywhere else the window is solid.
if (window.kalki?.platform !== 'win32') document.documentElement.classList.add('solid')
startStore()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
