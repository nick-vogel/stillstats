// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`). happy-dom lays
// nothing out and applies no stylesheet, so no test here sees where the "(?)" sits, or that a touch
// screen hides it. A dispatched `pointerover` and `mouseenter` stand in for a mouse.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp } from './fake-api.ts'
import { click } from './toggletip-presses.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

/** happy-dom's window, 1024px wide unless a test sets it; the header's Menu shows on a narrow one. */
function setViewport(viewport: { width: number; height: number }): void {
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport(size: typeof viewport): void }
  }
  happyDOM.setViewport(viewport)
}

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const help = "This leaves Stillstats and opens YouTube's upload screen in a new tab."

async function render(saved: { sidebarOpen?: boolean } = {}): Promise<HTMLElement> {
  installFakeApi(saved)
  rendered = await renderApp('')
  return rendered.container
}

/** Each "(?)" in the one element `place` finds. */
function questionMarksIn(container: HTMLElement, place: string): HTMLButtonElement[] {
  const found = container.querySelectorAll(place)
  if (found.length !== 1) throw new Error(`${found.length} elements match ${place}`)
  return [...(found[0]?.querySelectorAll('button') ?? [])].filter(
    ({ textContent }) => textContent === '(?)',
  )
}

function questionMarkIn(container: HTMLElement, place: string): HTMLButtonElement {
  const [mark, ...rest] = questionMarksIn(container, place)
  if (!mark || rest.length > 0) throw new Error(`Not one "(?)" in ${place}`)
  return mark
}

/** The text of each open tooltip, which Base UI portals to the document's body. */
function openTooltips(): (string | null)[] {
  return [...document.querySelectorAll('[data-slot="tooltip-content"]')].map(
    ({ textContent }) => textContent,
  )
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function hover(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.dispatchEvent(
      new PointerEvent('pointerover', {
        bubbles: true,
        pointerType: 'mouse',
        relatedTarget: document.body,
      }),
    )
    element.dispatchEvent(new MouseEvent('mouseenter', { relatedTarget: document.body }))
  })
  await settle()
}

const places = [
  ['the sidebar', '.sidebar', false],
  ["the header's Menu", '.header-menu-panel', true],
  ['the channel summary', '[data-card-type="getMoreViews"]', false],
] as const

describe('the "(?)" beside "Get more views" (stillstats#531)', () => {
  async function markAt(place: string, inMenu: boolean): Promise<HTMLButtonElement> {
    if (inMenu) setViewport({ width: 700, height: 768 })
    const container = await render()
    if (inMenu) {
      const menu = container.querySelector<HTMLButtonElement>('.header-menu-button')
      if (!menu) throw new Error('No Menu button')
      await click(menu)
    }
    return questionMarkIn(container, place)
  }

  test.each(places)(
    'in %s, a hover opens what the link does, and a press keeps it open',
    async (_name, place, inMenu) => {
      const mark = await markAt(place, inMenu)
      expect(openTooltips()).toEqual([])

      await hover(mark)
      expect(openTooltips()).toEqual([help])

      await click(mark)
      expect(openTooltips()).toEqual([help])
    },
  )

  test.each(places)(
    'in %s, keyboard focus opens it, and a screen reader reads it as the name of the "(?)", which follows the link',
    async (_name, place, inMenu) => {
      const mark = await markAt(place, inMenu)
      expect(openTooltips()).toEqual([])

      await act(async () => mark.focus())
      await settle()

      expect(openTooltips()).toEqual([help])
      expect(mark.getAttribute('aria-label')).toBe(help)
      expect(mark.previousElementSibling?.textContent).toBe('Get more views')
    },
  )

  test('the open sidebar holds one, and the collapsed sidebar, which shows icons alone, none', async () => {
    const open = await render()
    expect(questionMarksIn(open, '.sidebar')).toHaveLength(1)
    rendered?.unmount()

    const collapsed = await render({ sidebarOpen: false })
    expect(questionMarksIn(collapsed, '.sidebar')).toEqual([])
  })
})
