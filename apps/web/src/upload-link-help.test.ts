// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`). happy-dom lays
// nothing out and applies no stylesheet, so no test here sees where the info button sits, or that a
// touch screen hides it. A dispatched `pointerover` and `mouseenter` stand in for a mouse.

import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { installFakeApi, type RenderedApp, renderApp, setViewport } from './fake-api.ts'
import { click } from './toggletip-presses.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  setViewport({ width: 1024, height: 768 })
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

const help =
  "This leaves Stillstats and opens YouTube's upload screen in a new tab. The best way to get more views is to upload more."

async function render(saved: { sidebarOpen?: boolean } = {}): Promise<HTMLElement> {
  installFakeApi(saved)
  rendered = await renderApp('')
  return rendered.container
}

/** Each button that shows the info icon alone in the one element `place` finds. */
function infoButtonsIn(container: HTMLElement, place: string): HTMLButtonElement[] {
  const found = container.querySelectorAll(place)
  if (found.length !== 1) throw new Error(`${found.length} elements match ${place}`)
  return [...(found[0]?.querySelectorAll('button') ?? [])].filter(
    (button) =>
      button.textContent === '' && button.querySelector('svg.lucide-info[aria-hidden="true"]'),
  )
}

function infoButtonIn(container: HTMLElement, place: string): HTMLButtonElement {
  const [button, ...rest] = infoButtonsIn(container, place)
  if (!button || rest.length > 0) throw new Error(`Not one info button in ${place}`)
  return button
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

describe('the info button beside "Get more views" (stillstats#531)', () => {
  async function buttonAt(place: string, inMenu: boolean): Promise<HTMLButtonElement> {
    if (inMenu) setViewport({ width: 700, height: 768 })
    const container = await render()
    if (inMenu) {
      const menu = container.querySelector<HTMLButtonElement>('.header-menu-button')
      if (!menu) throw new Error('No Menu button')
      await click(menu)
    }
    return infoButtonIn(container, place)
  }

  test.each(places)(
    'in %s, a hover opens what the link does, and a press keeps it open',
    async (_name, place, inMenu) => {
      const button = await buttonAt(place, inMenu)
      expect(openTooltips()).toEqual([])

      await hover(button)
      expect(openTooltips()).toEqual([help])

      await click(button)
      expect(openTooltips()).toEqual([help])
    },
  )

  test.each(places)(
    'in %s, keyboard focus opens it, and a screen reader reads it as the name of the button, which follows the link',
    async (_name, place, inMenu) => {
      const button = await buttonAt(place, inMenu)
      expect(openTooltips()).toEqual([])

      await act(async () => button.focus())
      await settle()

      expect(openTooltips()).toEqual([help])
      expect(button.getAttribute('aria-label')).toBe(help)
      expect(button.previousElementSibling?.textContent).toBe('Get more views')
    },
  )

  test('the open sidebar holds one, and the collapsed sidebar, which shows icons alone, none', async () => {
    const open = await render()
    expect(infoButtonsIn(open, '.sidebar')).toHaveLength(1)
    rendered?.unmount()

    const collapsed = await render({ sidebarOpen: false })
    expect(infoButtonsIn(collapsed, '.sidebar')).toEqual([])
  })
})
