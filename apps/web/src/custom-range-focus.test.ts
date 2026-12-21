// @vitest-environment happy-dom
// stillstats#209: the custom range's Calendar is a lazy chunk (stillstats#146), so the picker can
// open its Custom range view before the Calendar is on the page. This test holds the chunk back
// with a gate, opens Custom range from the picker, and lets the chunk land after the view mounts:
// focus still has to end on the Calendar's focused day. The browser walk's custom range states
// check the same in Chrome with the real chunk.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ControlsBar } from './ControlsBar.tsx'
import { defaultRoute } from './route.ts'

const chunkGate = vi.hoisted(() => {
  let pending = true
  let release!: () => void
  let blocker = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    reset() {
      pending = true
      blocker = new Promise<void>((resolve) => {
        release = resolve
      })
    },
    isPending: () => pending,
    promise: () => blocker,
    release() {
      pending = false
      release()
    },
  }
})

// The chunk's Calendar, reduced to what the focus reads: a grid whose focused day has tabindex 0.
vi.mock('./CustomRangeCalendar.tsx', async () => {
  const { createElement: h, use: read } = await import('react')
  return {
    CustomRangeCalendar: () => {
      if (chunkGate.isPending()) read(chunkGate.promise())
      return h(
        'div',
        { role: 'grid' },
        h('button', { type: 'button', tabIndex: -1 }, '1'),
        h('button', { type: 'button', tabIndex: 0, 'data-day': 'focused' }, '2'),
      )
    },
  }
})

const bounds = { creationDay: '2019-03-12', lastProcessedDay: '2026-10-07' }

/** Lets the Popover's own timers and frames run, as the browser does between paints. */
async function settle(): Promise<void> {
  for (let frame = 0; frame < 5; frame += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }
}

/** Opens the Date range picker and presses its Custom range action. */
async function openCustomRange(host: HTMLElement): Promise<HTMLElement> {
  const trigger = host.querySelector<HTMLButtonElement>('[data-slot="date-range-trigger"]')
  if (!trigger) throw new Error('the bar shows no date range trigger')
  trigger.focus()
  await act(async () => {
    trigger.click()
  })
  await settle()
  const dialog = document.querySelector<HTMLElement>(
    '[data-slot="date-range-panel"], [data-slot="date-range-sheet"]',
  )
  if (!dialog) throw new Error('the picker did not open')
  const custom = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) =>
      button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ===
      'Custom range',
  )
  if (!custom) throw new Error('the picker shows no Custom range button')
  await act(async () => {
    custom.click()
  })
  return dialog
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  chunkGate.reset()
  document.body.innerHTML = ''
})

afterEach(() => {
  chunkGate.release()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('the custom range Calendar in the picker while its chunk loads', () => {
  test('moves focus onto the Calendar focused day once the Calendar chunk lands', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(createElement(ControlsBar, { route: defaultRoute, navigate: () => {}, bounds }))
    })

    const dialog = await openCustomRange(host)
    await settle()

    expect(dialog).not.toBeNull()
    expect(document.querySelector('[role="grid"]')).toBeNull()

    await act(async () => {
      chunkGate.release()
    })
    await settle()

    expect(document.activeElement?.getAttribute('data-day')).toBe('focused')
    await act(async () => {
      root.unmount()
    })
  })

  test('moves focus onto the day when the popup takes focus after the chunk lands', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        root.render(createElement(ControlsBar, { route: defaultRoute, navigate: () => {}, bounds }))
      })
      const dialog = await openCustomRange(host)
      // Focus stays outside the popup (e.g. on the trigger) until the popup focuses itself on a
      // later frame after the Calendar chunk lands.
      const trigger = host.querySelector<HTMLButtonElement>('[data-slot="date-range-trigger"]')
      trigger?.focus()

      await act(async () => {
        chunkGate.release()
      })
      expect(document.querySelector('[role="grid"]')).not.toBeNull()
      await act(async () => {
        dialog.focus()
      })

      expect(document.activeElement?.getAttribute('data-day')).toBe('focused')
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
  })
})
