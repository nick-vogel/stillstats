import { CSPProvider } from '@base-ui/react/csp-provider'
import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './app.css'
import { startAnalytics, track } from './analytics.ts'
import { readBootstrap, readEmbeddedClientSettings } from './bootstrap.ts'
import { installPreloadErrorHandler, unlessReloading } from './chunk-error.ts'
import { readClientSettings } from './client-settings.ts'
import { createDeferredErrorReporting } from './deferred-error-reporting.ts'
import { landingParameters, readLanding } from './landing.ts'
import { type ObserveEntries, startScreenTiming } from './screen-timing.ts'

// Reload once automatically if an open tab requests a chunk hash removed by a newer deploy.
installPreloadErrorHandler()

// Start buffering React and non-React errors immediately so nothing thrown before the lazy Sentry
// chunk finishes loading is lost.
const errorReporting = createDeferredErrorReporting({
  dsn: import.meta.env.VITE_GLITCHTIP_DSN,
  load: () => import('./error-reporting.ts'),
})

/**
 * The browser's own performance observers, buffered so the entries before the start count, and
 * none for an entry type the browser does not support. An event entry of 40ms or more counts
 * towards INP, web-vitals' default threshold (github.com/GoogleChrome/web-vitals).
 */
const observeEntries: ObserveEntries = (type, onEntries) => {
  if (!PerformanceObserver.supportedEntryTypes?.includes(type)) return () => {}
  const observer = new PerformanceObserver((list) => onEntries(list.getEntries()))
  observer.observe({ type, buffered: true, ...(type === 'event' ? { durationThreshold: 40 } : {}) })
  return () => observer.disconnect()
}

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

function mount(element: HTMLElement, clientSettings: ClientSettingsAnswer | null): void {
  void errorReporting.start(clientSettings)
  startAnalytics(clientSettings)
  if (typeof PerformanceObserver !== 'undefined') {
    startScreenTiming({ now: () => performance.now(), observe: observeEntries, document })
  }

  // Read and recorded once, before React renders, and then removed from the address bar, so a
  // reload or a StrictMode second render records nothing twice.
  const landing = readLanding(window.location.search)
  if (landing.event) track(landing.event)
  const url = new URL(window.location.href)
  for (const name of landingParameters) url.searchParams.delete(name)
  window.history.replaceState(null, '', url)

  const initialBootstrap = readBootstrap()

  createRoot(element, {
    onUncaughtError: errorReporting.reportReactError,
    onCaughtError: unlessReloading(errorReporting.reportReactError),
    onRecoverableError: errorReporting.reportReactError,
  }).render(
    <StrictMode>
      {/* Base UI writes no <style> element, which the policy's style-src 'self' would block. */}
      <CSPProvider disableStyleElements>
        <App
          landingMessage={landing.message}
          clientSettings={clientSettings}
          initialBootstrap={initialBootstrap}
        />
      </CSPProvider>
    </StrictMode>,
  )
}

const embeddedSettings = readEmbeddedClientSettings()
if (embeddedSettings) {
  mount(root, embeddedSettings)
} else {
  void readClientSettings().then((settings) => mount(root, settings))
}
