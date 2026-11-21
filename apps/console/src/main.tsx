import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/query-client'
import './lib/oauth-interceptors'
import { StrictMode } from 'react'
import { IconContext } from '@moc/ui/icons'
import { createRoot } from 'react-dom/client'
import '@moc/ui/styles.css'
import './app.css'
import App from '@/App.tsx'
import { AuthProvider } from '@/lib/auth-context'
import { OverlayProvider } from '@moc/ui/components/overlays/overlay-provider'
import { FeedbackProvider } from '@moc/ui/components/feedback/feedback-provider'
import { Tooltip } from '@moc/ui/components/overlays/tooltip'
import { ConnectivityMonitor } from '@/lib/connectivity-monitor'
import { useSystemTheme } from '@moc/ui/hooks/use-system-theme'

function ConsoleRoot() {
  useSystemTheme()

  return (
    <IconContext.Provider value={{ size: 24, weight: "duotone", "aria-hidden": true }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OverlayProvider>
            <Tooltip.Provider>
              <FeedbackProvider>
                <ConnectivityMonitor />
                <App />
              </FeedbackProvider>
            </Tooltip.Provider>
          </OverlayProvider>
        </AuthProvider>
      </QueryClientProvider>
    </IconContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConsoleRoot />
  </StrictMode>,
)
