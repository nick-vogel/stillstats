import { CSPProvider } from '@base-ui/react/csp-provider'
import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './app.css'
import { startAnalytics, track } from './analytics.ts'
import { readBootstrap, readEmbeddedClientSettings } from './bootstrap.ts'
import { readClientSettings } from './client-settings.ts'
import { landingParameters, readLanding } from './landing.ts'
import { type ObserveEntries, startScreenTiming } from './screen-timing.ts'

type ReactErrorInfo = { componentStack?: string | null | undefined }
type ReactErrorCallback = (error: unknown, errorInfo: ReactErrorInfo) => void

let activeReactErrorHandler: ReactErrorCallback | null = null
const bufferedReactErrors: Array<[unknown, ReactErrorInfo]> = []

function reportReactError(error: unknown, errorInfo: ReactErrorInfo) {
  if (activeReactErrorHandler) {
    activeReactErrorHandler(error, errorInfo)
  } else if (import.meta.env.VITE_GLITCHTIP_DSN) {
    bufferedReactErrors.push([error, errorInfo])
  }
}

/**
 * Loads Sentry/GlitchTip off the critical path when a DSN is configured, flushing any React error
 * caught before the chunk finishes loading. When no DSN is set, Sentry is never downloaded.
 */
function loadErrorReporting(clientSettings: ClientSettingsAnswer | null): void {
  if (!import.meta.env.VITE_GLITCHTIP_DSN) return
  void import('./error-reporting.ts').then(
    ({ createSentryReactErrorHandler, startErrorReporting }) => {
      startErrorReporting(clientSettings)
      activeReactErrorHandler = createSentryReactErrorHandler()
      for (const [error, info] of bufferedReactErrors.splice(0)) {
        activeReactErrorHandler(error, info)
      }
    },
  )
}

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
  loadErrorReporting(clientSettings)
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
    onUncaughtError: reportReactError,
    onCaughtError: reportReactError,
    onRecoverableError: reportReactError,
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
