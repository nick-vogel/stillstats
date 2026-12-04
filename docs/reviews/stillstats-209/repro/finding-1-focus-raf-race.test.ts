// @vitest-environment happy-dom
// Repro for Finding 1 (stillstats#209): when CustomRangeCalendar resolves after Base UI's
// initialFocus microtask has selected the empty popup container, but before enqueueFocus's
// requestAnimationFrame fires (~1-16ms, typical for localhost or warm HTTP cache), FocusDayOnShow
// mounts while document.activeElement is still the opener select, bails out, and never runs again.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ControlsBar } from '../../../../apps/web/src/ControlsBar.tsx'
import { defaultRoute } from '../../../../apps/web/src/route.ts'

const chunkGate = vi.hoisted(() => {
  let pending = true
  let release = () => {}
  let blocker = Promise.resolve()
  const gate = {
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
  gate.reset()
  return gate
})

vi.mock('../../../../apps/web/src/CustomRangeCalendar.tsx', async () => {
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

describe('Finding 1 repro: ControlsBar FocusDayOnShow rAF race', () => {
  test('moves focus onto the Calendar focused day when the chunk lands between initialFocus microtask and enqueueFocus rAF', async () => {
    const rafQueue: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})

    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        root.render(createElement(ControlsBar, { route: defaultRoute, navigate: () => {}, bounds }))
      })

      const select = host.querySelector('select')
      if (!select) throw new Error('the bar shows no select')
      select.focus()

      await act(async () => {
        select.value = 'custom'
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })

      expect(document.querySelector('[role="dialog"]')).not.toBeNull()
      expect(document.querySelector('[role="grid"]')).toBeNull()
      expect(document.activeElement).toBe(select)
      expect(rafQueue.length).toBeGreaterThan(0)

      await act(async () => {
        chunkGate.release()
      })
      expect(document.querySelector('[role="grid"]')).not.toBeNull()

      await act(async () => {
        while (rafQueue.length > 0) {
          const cb = rafQueue.shift()
          cb?.(performance.now())
        }
      })

      expect(document.activeElement?.getAttribute('data-day')).toBe('focused')
    } finally {
      act(() => root.unmount())
    }
  })
})
