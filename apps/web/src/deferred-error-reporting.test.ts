// @vitest-environment happy-dom
// Limits: these tests pass a fake lazy module loader in happy-dom rather than downloading a built
// Sentry chunk from the network; Nick checks live GlitchTip reporting on staging after a deploy.
import type { ClientSettingsAnswer } from '@creator-analytics/api-types'
import { describe, expect, test, vi } from 'vitest'
import {
  createDeferredErrorReporting,
  type ErrorReportingModule,
} from './deferred-error-reporting.ts'

const settings: ClientSettingsAnswer = {
  environment: 'production',
  version: '2026.12.1',
  commit: null,
  releasePath: null,
  openPanelClientId: null,
  flags: {},
}

describe('deferred error reporting', () => {
  test('buffers React and window startup errors until the lazy chunk loads, then flushes and detaches listeners', async () => {
    let resolveLoad!: (mod: ErrorReportingModule) => void
    const loadPromise = new Promise<ErrorReportingModule>((resolve) => {
      resolveLoad = resolve
    })
    const startErrorReporting = vi.fn()
    const reactHandler = vi.fn()
    const captureEarlyError = vi.fn()

    const target = new EventTarget() as unknown as Window
    const reporting = createDeferredErrorReporting({
      dsn: 'https://publickey@glitchtip.invalid/1',
      load: () => loadPromise,
      target,
    })

    const reactErr = new Error('render boom')
    const windowErr = new Error('global boom')
    const rejectionErr = new Error('unhandled boom')
    reporting.reportReactError(reactErr, { componentStack: '\n  in App' })
    target.dispatchEvent(new ErrorEvent('error', { error: windowErr, message: windowErr.message }))
    const rejectionEvent = new Event('unhandledrejection') as PromiseRejectionEvent
    Object.defineProperty(rejectionEvent, 'reason', { value: rejectionErr })
    target.dispatchEvent(rejectionEvent)

    const started = reporting.start(settings)
    resolveLoad({
      startErrorReporting,
      createSentryReactErrorHandler: () => reactHandler,
      captureEarlyError,
    })
    await started

    expect(startErrorReporting).toHaveBeenCalledWith(settings)
    expect(reactHandler).toHaveBeenCalledWith(reactErr, { componentStack: '\n  in App' })
    expect(captureEarlyError).toHaveBeenCalledTimes(2)
    expect(captureEarlyError).toHaveBeenNthCalledWith(1, windowErr)
    expect(captureEarlyError).toHaveBeenNthCalledWith(2, rejectionErr)

    // Subsequent window errors are handled by Sentry's own GlobalHandlers, not our detached buffer.
    target.dispatchEvent(new ErrorEvent('error', { error: new Error('after load') }))
    expect(captureEarlyError).toHaveBeenCalledTimes(2)

    // Subsequent React errors forward directly to Sentry's React error handler.
    const laterReactErr = new Error('later render boom')
    reporting.reportReactError(laterReactErr, { componentStack: null })
    expect(reactHandler).toHaveBeenCalledWith(laterReactErr, { componentStack: null })
  })

  test('catches a failed lazy chunk load with no unhandled rejection and detaches listeners', async () => {
    const loadFailure = new Error('chunk 404')
    const onLoadError = vi.fn()
    const target = new EventTarget() as unknown as Window
    const reporting = createDeferredErrorReporting({
      dsn: 'https://publickey@glitchtip.invalid/1',
      load: () => Promise.reject(loadFailure),
      target,
      onLoadError,
    })

    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)
    try {
      reporting.reportReactError(new Error('early error'), {})
      await reporting.start(settings)
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(unhandled).toEqual([])
      expect(onLoadError).toHaveBeenCalledWith(loadFailure)
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  test('does not download Sentry or attach listeners when no DSN is configured', async () => {
    const load = vi.fn()
    const addEventListener = vi.fn()
    const removeEventListener = vi.fn()
    const reporting = createDeferredErrorReporting({
      dsn: undefined,
      load,
      target: { addEventListener, removeEventListener },
    })

    reporting.reportReactError(new Error('ignored'), {})
    await reporting.start(settings)

    expect(load).not.toHaveBeenCalled()
    expect(addEventListener).not.toHaveBeenCalled()
  })
})
