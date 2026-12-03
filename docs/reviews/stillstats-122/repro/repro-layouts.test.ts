// @vitest-environment happy-dom
// Limits: renders App in happy-dom against the fake API (`fake-api.ts`), which lays nothing out and
// speaks no screen reader, so it shows what the page holds and which requests go, not how a layout
// looks or what a screen reader says. Pre-PR review 1 of stillstats#122, findings 1 to 5. Copy it
// into apps/web/src/ to run it.
import type { Layout, SavedLayout } from '@stillstats/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  type FakeApi,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { everythingSaved } from './layout-seeds.ts'
import { failedSaveNotice } from './preferences.ts'
import { revenueText } from './revenue.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))
vi.mock('./youtube-player.ts', () => import('./fake-youtube-player.ts'))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
})

const savePreferences = 'PUT /api/me/preferences'

const layoutOf = (cards: Layout['cards']): Layout => ({
  version: 1,
  cards,
  audience: true,
  retention: true,
})

const revenueDays = [
  {
    day: '2026-10-03',
    engagedViews: 600,
    views: 700,
    estimatedMinutesWatched: 300,
    estimatedRevenue: 2.74,
    estimatedAdRevenue: 1.37,
    estimatedRedPartnerRevenue: 0,
  },
  {
    day: '2026-10-04',
    engagedViews: 600,
    views: 800,
    estimatedMinutesWatched: 438,
    estimatedRevenue: 2.74,
    estimatedAdRevenue: 1.37,
    estimatedRedPartnerRevenue: 0,
  },
]

function consentedApi(layout: Layout): FakeApi {
  const api = installFakeApi({ layout })
  api.channels = [{ ...fakeChannel, revenueConsentedAt: '2026-10-01T00:00:00.000Z' }]
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 2.74,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0.5,
    everyFormatRevenue: 5.48,
  }
  api.summaryDays = revenueDays
  return api
}

function buttonNamed(container: ParentNode, name: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (each) => each.textContent?.trim() === name,
  )
  if (!button) throw new Error(`No button named ${name}`)
  return button
}

function buttonLabelled(container: ParentNode, label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (each) => each.getAttribute('aria-label') === label,
  )
  if (!button) throw new Error(`No button labelled ${label}`)
  return button
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

async function press(key: string): Promise<void> {
  const target = document.activeElement ?? document.body
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await settle()
}

function editBarIn(container: HTMLElement): HTMLElement {
  const bar = container.querySelector<HTMLElement>('section[aria-label="Editing layout"]')
  if (!bar) throw new Error('No edit mode bar on view')
  return bar
}

async function startEditMode(container: HTMLElement): Promise<void> {
  const footer = container.querySelector<HTMLElement>('[data-slot="sidebar-footer"]')
  if (!footer) throw new Error('No sidebar footer')
  await click(buttonNamed(footer, 'Layout'))
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
  if (!dialog) throw new Error('No layout dialog')
  await click(buttonNamed(dialog, 'Edit layout'))
}

function toastText(): string | null {
  return (
    document
      .querySelector('[role="region"][aria-label="Notifications"]')
      ?.querySelector('[role="status"]')?.textContent ?? null
  )
}

const summaryText = (container: HTMLElement) =>
  container.querySelector('.summary-grid')?.textContent ?? ''

describe('finding 1: revenue notes on a summary whose layout holds no revenue card', () => {
  test('a consented channel with no-format revenue shows no revenue note when the layout has no revenue card', async () => {
    consentedApi(
      layoutOf([
        { type: 'engagedViews', width: 4 },
        { type: 'watchTime', width: 4 },
      ]),
    )
    rendered = await renderApp()
    const text = summaryText(rendered.container)

    expect(text).toContain('Engaged views')
    expect(text).not.toContain(revenueText.currencyNote)
    expect(text).not.toContain('$0.50')
  })

  test('the numbers table shows no other-sources revenue note when the layout has no revenue card', async () => {
    consentedApi(
      layoutOf([
        { type: 'engagedViews', width: 4 },
        { type: 'numbersTable', width: 12 },
      ]),
    )
    rendered = await renderApp()

    expect(summaryText(rendered.container)).not.toContain(revenueText.otherSourcesNote)
  })
})

describe('finding 2: a numbers table card in a layout without engaged views or watch hours', () => {
  test('a layout of the views card and the numbers table draws the table', async () => {
    const api = installFakeApi({
      layout: layoutOf([
        { type: 'views', width: 4 },
        { type: 'numbersTable', width: 12 },
      ]),
    })
    api.summaryDays = revenueDays.map(({ day, engagedViews, views, estimatedMinutesWatched }) => ({
      day,
      engagedViews,
      views,
      estimatedMinutesWatched,
    }))
    rendered = await renderApp()
    const table = rendered.container.querySelector('.summary-grid [data-card-type="numbersTable"]')

    expect(table).not.toBeNull()
    expect(table?.querySelector('table')).not.toBeNull()
  })
})

describe('finding 3: a failed "Done" save', () => {
  test('keeps the edits made in edit mode, so the creator can try again', async () => {
    const api = installFakeApi(everythingSaved)
    rendered = await renderApp()
    const { container } = rendered
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    expect(container.querySelector('.summary-grid > [data-card-type="charts"]')).toBeNull()
    api.failNext(savePreferences)

    await click(buttonNamed(editBarIn(container), 'Done'))

    expect(toastText()).toBe(failedSaveNotice)
    expect(container.querySelector('.summary-grid > [data-card-type="charts"]')).toBeNull()
  })
})

describe('finding 4: "Done" while "Save layout" waits for the API', () => {
  test('sends no preferences save before the saved layout answers', async () => {
    const id = '00000000-0000-4000-9000-000000000001'
    const weekly: SavedLayout = {
      id,
      name: 'Weekly check',
      layout: layoutOf([
        { type: 'revenue', width: 6 },
        { type: 'engagedViews', width: 6 },
        { type: 'charts', width: 12 },
      ]),
    }
    const api = installFakeApi({ layout: { ...weekly.layout, from: { saved: id } } })
    api.savedLayouts = [weekly]
    rendered = await renderApp()
    const { container } = rendered
    await startEditMode(container)
    await click(buttonLabelled(container, 'Remove Charts'))
    const put = api.hold(`PUT /api/me/layouts/${id}`)
    await click(buttonNamed(editBarIn(container), 'Save layout'))

    await click(buttonNamed(editBarIn(container), 'Done'))

    const saves = api.requests.filter(({ method, path }) => `${method} ${path}` === savePreferences)
    expect(saves).toEqual([])
    await act(async () => put.fail())
    await settle()
  })
})

describe('finding 5: a key press at either end of edit mode', () => {
  test('changes the live region, so a screen reader says the place again', async () => {
    installFakeApi(everythingSaved)
    rendered = await renderApp()
    const { container } = rendered
    await startEditMode(container)
    await press('ArrowRight')
    await press('ArrowLeft')
    const region = editBarIn(container).querySelector('[aria-live="polite"]')
    if (!region) throw new Error('No live region')
    expect(region.textContent).toBe('Engaged views, place 1 of 11.')
    const changes: MutationRecord[] = []
    const observer = new MutationObserver((records) => changes.push(...records))
    observer.observe(region, { childList: true, characterData: true, subtree: true })

    await press('ArrowLeft')

    observer.disconnect()
    expect(changes.length).toBeGreaterThan(0)
  })
})
