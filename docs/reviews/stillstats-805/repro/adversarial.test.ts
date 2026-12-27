// @vitest-environment happy-dom

import { act, createElement, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { settle } from '../../../../apps/web/src/fake-api.ts'
import { PreferencesContext, useViewInSavedCurrency } from '../../../../apps/web/src/preferences.ts'
import { listRouteOf } from '../../../../apps/web/src/route.ts'
import VideoSheets from '../../../../apps/web/src/VideoSheets.tsx'

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(() => {
  localStorage.clear()
})

describe('stillstats#805 adversarial repros', () => {
  test('Finding 1: useViewInSavedCurrency collapses null and undefined in selection via JSON.stringify', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const settled = async () => {}
    const save = () => {}
    const prefs = { saved: {}, save, settled }
    let calls = 0
    function Probe({ sel }: { sel: readonly (string | null | undefined)[] }) {
      const [view] = useViewInSavedCurrency<string>(async () => {
        calls += 1
        return `answer-${calls}`
      }, sel)
      return createElement(
        'p',
        null,
        view === null ? 'empty' : typeof view === 'string' ? view : view.message,
      )
    }
    const renderProbe = async (sel: readonly (string | null | undefined)[]) => {
      await act(async () =>
        root.render(
          createElement(PreferencesContext, { value: prefs }, createElement(Probe, { sel })),
        ),
      )
      await settle()
    }
    try {
      await renderProbe([null])
      expect(container.textContent).toBe('answer-1')

      await renderProbe([undefined])
      expect(calls).toBe(2)
      expect(container.textContent).toBe('answer-2')
    } finally {
      await act(async () => root.unmount())
      container.remove()
    }
  })

  test('Finding 2: useViewInSavedCurrency never fetches when read transitions from null to a function with unchanged selection', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const settled = async () => {}
    const save = () => {}
    const prefs = { saved: {}, save, settled }
    let calls = 0
    function Probe({ enabled }: { enabled: boolean }) {
      const [view] = useViewInSavedCurrency<string>(
        enabled
          ? async () => {
              calls += 1
              return 'loaded'
            }
          : null,
        ['c-1', 'last28'],
      )
      return createElement(
        'p',
        null,
        view === null ? 'empty' : typeof view === 'string' ? view : view.message,
      )
    }
    const renderProbe = async (enabled: boolean) => {
      await act(async () =>
        root.render(
          createElement(PreferencesContext, { value: prefs }, createElement(Probe, { enabled })),
        ),
      )
      await settle()
    }
    try {
      await renderProbe(false)
      expect(container.textContent).toBe('empty')
      expect(calls).toBe(0)

      await renderProbe(true)
      expect(calls).toBe(1)
      expect(container.textContent).toBe('loaded')
    } finally {
      await act(async () => root.unmount())
      container.remove()
    }
  })

  test('Finding 3: VideoSheets Filters keeps stale aria-invalid and error alert after history toggles false then true', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const sheet = { open: true, setOpen: () => {}, button: createRef<HTMLButtonElement>() }
    const closed = { open: false, setOpen: () => {}, button: createRef<HTMLButtonElement>() }
    const renderSheet = async (history: boolean) => {
      await act(async () =>
        root.render(
          createElement(VideoSheets, {
            choices: {
              route: listRouteOf('?window=last28'),
              history,
              visibility: 'public',
              visibilitySwitch: createElement(
                'button',
                { role: 'switch', type: 'button' },
                'Show unlisted',
              ),
              columns: [],
              sourcesButton: false,
              changeControl: () => {},
            },
            filters: sheet,
            columns: closed,
            filtersLabel: 'Filters',
          }),
        ),
      )
      await settle()
    }
    try {
      await renderSheet(true)
      const dialog = document.querySelector<HTMLElement>('[data-slot="video-filters-sheet"]')
      if (!dialog) throw new Error('No filters dialog')
      const initialField = dialog.querySelector<HTMLInputElement>('input[inputmode="numeric"]')
      if (!initialField) throw new Error('No minimum impressions input')
      await act(async () => {
        initialField.value = '0'
        initialField.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await settle()
      expect(initialField.getAttribute('aria-invalid')).toBe('true')

      await renderSheet(false)
      expect(dialog.querySelector('input[inputmode="numeric"]')).toBeNull()

      await renderSheet(true)
      const remountedField = dialog.querySelector<HTMLInputElement>('input[inputmode="numeric"]')
      if (!remountedField) throw new Error('No remounted minimum impressions input')
      expect(remountedField.value).toBe('')
      expect(remountedField.hasAttribute('aria-invalid')).toBe(false)
      expect(dialog.querySelector('[role="alert"]')).toBeNull()
    } finally {
      await act(async () => root.unmount())
      container.remove()
    }
  })
})
