import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/query-client'
import { StrictMode } from 'react'
import { IconContext } from '@moc/ui/icons'
import { createRoot } from 'react-dom/client'
import '@moc/ui/styles.css'
import App from '@/App.tsx'
import { OverlayProvider } from '@moc/ui/components/overlays/overlay-provider'
import { FeedbackProvider } from '@moc/ui/components/feedback/feedback-provider'
import { Tooltip } from '@moc/ui/components/overlays/tooltip'
import { registerServiceWorker } from '@/lib/register-service-worker'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <IconContext.Provider value={{ size: 24, weight: "duotone", "aria-hidden": true }}>
      <QueryClientProvider client={queryClient}>
        <OverlayProvider>
          <Tooltip.Provider>
            <FeedbackProvider>
              <App />
            </FeedbackProvider>
          </Tooltip.Provider>
        </OverlayProvider>
      </QueryClientProvider>
    </IconContext.Provider>
  </StrictMode>,
)
