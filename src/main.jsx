import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { onlineManager } from '@tanstack/react-query'
import { App } from '@/app/App'
import '@/styles/index.css'
import { markStartup } from '@/lib/startup-performance'
import { trackInstallEvents } from '@/features/profile/install'

trackInstallEvents()
// Ao reabrir offline, o próximo "online" também precisa reconsultar os dados da conta.
onlineManager.setOnline(navigator.onLine)
markStartup('app-entry')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
