import type { ClientSettingsAnswer } from '@creator-analytics/api-types'

export type ReactErrorInfo = { componentStack?: string | null | undefined }
export type ReactErrorCallback = (error: unknown, errorInfo: ReactErrorInfo) => void

export interface ErrorReportingModule {
  startErrorReporting: (settings: ClientSettingsAnswer | null) => void
  createSentryReactErrorHandler: () => ReactErrorCallback
  captureEarlyError: (error: unknown) => void
}

interface EarlyErrorTarget {
  addEventListener: Window['addEventListener']
  removeEventListener: Window['removeEventListener']
}

/**
 * Buffers React and non-React (`error` + `unhandledrejection`) startup errors while the Sentry
 * chunk loads off the critical path, then flushes every buffered error once initialized so no
 * startup error is lost. When no DSN is configured, attaches no listeners and never downloads
 * Sentry.
 */
export function createDeferredErrorReporting({
  dsn,
  load,
  target = typeof window === 'undefined' ? undefined : window,
  onLoadError = (error: unknown) => {
    console.error('Failed to load error reporting', error)
  },
}: {
  dsn: string | undefined
  load: () => Promise<ErrorReportingModule>
  target?: EarlyErrorTarget | undefined
  onLoadError?: (error: unknown) => void
}): {
  reportReactError: ReactErrorCallback
  start: (clientSettings: ClientSettingsAnswer | null) => Promise<void>
} {
  let activeReactErrorHandler: ReactErrorCallback | null = null
  let settled = !dsn
  const bufferedReactErrors: Array<[unknown, ReactErrorInfo]> = []
  const bufferedWindowErrors: unknown[] = []

  const onWindowError = (event: ErrorEvent) => {
    bufferedWindowErrors.push(event.error ?? new Error(event.message || 'Uncaught startup error'))
  }
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    bufferedWindowErrors.push(event.reason)
  }

  if (dsn && target) {
    target.addEventListener('error', onWindowError)
    target.addEventListener('unhandledrejection', onUnhandledRejection)
  }

  const detach = () => {
    if (dsn && target) {
      target.removeEventListener('error', onWindowError)
      target.removeEventListener('unhandledrejection', onUnhandledRejection)
    }
  }

  return {
    reportReactError(error, errorInfo) {
      if (activeReactErrorHandler) {
        activeReactErrorHandler(error, errorInfo)
      } else if (!settled) {
        bufferedReactErrors.push([error, errorInfo])
      }
    },
    start(clientSettings) {
      if (!dsn) return Promise.resolve()
      return load().then(
        ({ startErrorReporting, createSentryReactErrorHandler, captureEarlyError }) => {
          settled = true
          detach()
          startErrorReporting(clientSettings)
          activeReactErrorHandler = createSentryReactErrorHandler()
          for (const [error, info] of bufferedReactErrors.splice(0)) {
            activeReactErrorHandler(error, info)
          }
          for (const error of bufferedWindowErrors.splice(0)) {
            captureEarlyError(error)
          }
        },
        (error: unknown) => {
          settled = true
          detach()
          bufferedReactErrors.length = 0
          bufferedWindowErrors.length = 0
          onLoadError(error)
        },
      )
    },
  }
}
