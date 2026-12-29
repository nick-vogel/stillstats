// @vitest-environment happy-dom
// Limits: happy-dom lays nothing out, so these tests give the controls bar, the marker and the
// tooltip their boxes by hand, in the figures Chrome drew at 1440px and 600px
// (docs/reviews/stillstats-384/pre-pr-review-1.md, finding 2), and read the side Base UI then opens
// the tooltip on. That the tooltip is seen below the bar is the headless Chrome walk's check.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defaultRoute } from './route.ts'
import { UploadMarkers } from './UploadMarkers.tsx'

const oneRow = 94
const twoRows = 179
const tooltipHeight = 32

let root: Root
let bar: HTMLElement
let barHeight: number
let markerTop: number
let observed: { target: Element; onResize: () => void }[]

function boxOf(element: Element): DOMRect {
  if (element === bar) return new DOMRect(0, 0, 1024, barHeight)
  if (element.matches('.upload-marker')) return new DOMRect(500, markerTop, 24, 24)
  if (element.querySelector('[data-slot="tooltip-content"]') || element.matches('[data-slot]'))
    return new DOMRect(0, 0, 120, tooltipHeight)
  return new DOMRect(0, 0, 0, 0)
}

/** Draws the bar `height` tall, and tells the page as a browser does when a narrower window wraps it. */
async function drawBar(height: number): Promise<void> {
  barHeight = height
  await act(async () => {
    window.dispatchEvent(new Event('resize'))
    for (const { target, onResize } of [...observed]) if (target === bar) onResize()
  })
}

/** Puts the marker's top at `top`, as a scroll does. */
async function scrollMarkerTo(top: number): Promise<void> {
  markerTop = top
  await act(async () => {
    window.dispatchEvent(new Event('scroll'))
  })
}

/** The side of its marker the open tooltip is on. */
function tooltipSide(): string | null {
  const tooltip = document.querySelector('[data-slot="tooltip-content"]')
  if (!tooltip) throw new Error('No tooltip is open')
  return tooltip.getAttribute('data-side')
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  observed = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      readonly #onResize: () => void
      constructor(onResize: () => void) {
        this.#onResize = onResize
      }
      observe(target: Element) {
        observed.push({ target, onResize: this.#onResize })
      }
      unobserve() {}
      disconnect() {
        observed = observed.filter(({ onResize }) => onResize !== this.#onResize)
      }
    },
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return boxOf(this)
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return boxOf(this).width
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return boxOf(this).height
  })
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024)
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768)

  bar = document.createElement('div')
  bar.className = 'controls-bar'
  const container = document.createElement('div')
  document.body.append(bar, container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      createElement(UploadMarkers, {
        uploads: [{ id: 'a', title: 'Title a', publishDay: '2026-10-01', format: 'video' }],
        points: [{ days: ['2026-10-01'] }],
        route: defaultRoute,
        navigate: () => {},
      }),
    ),
  )
})

afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test("a marker's open tooltip goes below its marker once the controls bar wraps to a second row over the room above it", async () => {
  barHeight = oneRow
  markerTop = 400
  await act(async () => document.querySelector<HTMLElement>('.upload-marker')?.focus())
  expect(tooltipSide()).toBe('top')

  await drawBar(twoRows)
  await scrollMarkerTo(twoRows + 2)

  expect(tooltipSide()).toBe('bottom')
})
