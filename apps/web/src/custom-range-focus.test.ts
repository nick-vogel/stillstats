// @vitest-environment happy-dom
// stillstats#209: the custom range's Calendar is a lazy chunk (stillstats#146), so the Popover can
// open and move its focus before the Calendar is on the page. This test holds the chunk back with
// a gate, opens the Popover from the select, and lets the chunk land after the Popover's focus
// move: focus still has to end on the Calendar's focused day. The browser walk's custom range
// states check the same in Chrome with the real chunk.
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

describe('the custom range Popover with its Calendar still loading', () => {
  test('moves focus onto the Calendar focused day once the Calendar chunk lands', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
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
    await settle()

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(document.querySelector('[role="grid"]')).toBeNull()

    await act(async () => {
      chunkGate.release()
    })
    await settle()

    expect(document.activeElement?.getAttribute('data-day')).toBe('focused')
    root.unmount()
  })

  test('moves focus onto the day when the chunk lands before the Popover focus frame runs', async () => {
    // The Popover picks its focus target in a microtask and focuses it on the next frame, so the
    // frames are held here to land the chunk between the two.
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
      frames.push(frame)
      return frames.length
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
      expect(document.activeElement).toBe(select)
      expect(frames.length).toBeGreaterThan(0)

      await act(async () => {
        chunkGate.release()
      })
      expect(document.querySelector('[role="grid"]')).not.toBeNull()
      await act(async () => {
        while (frames.length > 0) frames.shift()?.(performance.now())
      })

      expect(document.activeElement?.getAttribute('data-day')).toBe('focused')
    } finally {
      act(() => root.unmount())
    }
  })
})
