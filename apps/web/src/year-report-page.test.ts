// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against the fake API (`fake-api.ts`), which answers
// the Year report by the shared rules for its years and days, so none sees YouTube's own totals:
// apps/api/src/year-report.test.ts holds those reads against the fake Google. happy-dom lays
// nothing out, so they read each bar's place as the page sets it and not as Chrome draws it. The
// browser walk (`pnpm test:browser`) measures the page at 1280, 728 and 390 pixels, and Nick listens
// to it with VoiceOver on staging before the flag's flip (stillstats#675).

import type { YearRevenue, YearTotals } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import {
  type FakeApi,
  fakeChannel,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
} from './fake-api.ts'
import { loadingText } from './loading.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

const reportRoute = `GET /api/channels/${fakeChannel.id}/year-report`

let rendered: RenderedApp | null = null

beforeEach(() => {
  vi.mocked(track).mockClear()
})

afterEach(() => {
  rendered?.unmount()
  rendered = null
})

async function render(address: string): Promise<RenderedApp> {
  rendered = await renderApp(address)
  return rendered
}

function dollars(estimatedRevenue: number): YearRevenue {
  return { currency: 'USD', estimatedRevenue }
}

/** A year's totals: engaged views, watch hours and revenue, the rest alike in every year. */
function totals(engagedViews: number, hours: number, revenue: YearRevenue): YearTotals {
  return {
    views: 9000,
    engagedViews,
    estimatedMinutesWatched: hours * 60,
    averageViewDuration: 180,
    averageViewPercentage: 42.5,
    likes: 90,
    comments: 9,
    shares: 3,
    subscribersGained: 60,
    subscribersLost: 6,
    revenue,
  }
}

/**
 * The fake API with `release_year_report` set, whatever the suite's flags say, and a channel started
 * on 12 May 2023, processed to 28 December 2026.
 */
function apiWithFlag(on: boolean): FakeApi {
  const api = installFakeApi()
  api.clientSettings = {
    ...api.clientSettings,
    flags: { ...api.clientSettings.flags, release_year_report: on },
  }
  api.creationDay = '2023-05-12'
  api.lastProcessedDay = '2026-12-28'
  api.yearTotals = {
    2026: totals(5000, 1000, dollars(1250)),
    2025: totals(4000, 800, dollars(1000)),
    2024: totals(1000, 100, dollars(250)),
    2023: totals(500, 50, dollars(125)),
  }
  return api
}

/** What a screen reader reads in an element: its text less what `aria-hidden` takes out. */
function heardIn(element: Element): string {
  if (element.getAttribute('aria-hidden') === 'true') return ''
  const heard = element.cloneNode(true) as Element
  for (const hidden of heard.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
  return heard.textContent?.trim() ?? ''
}

/** Each card as it reads on sight: its label, its number or sentence, its change and its rows. */
function cardsIn(container: HTMLElement) {
  return [...container.querySelectorAll('.year-cards > .card')].map((card) => ({
    label: card.querySelector('dt')?.textContent,
    text: card.querySelector('.card-number, .card-message')?.textContent,
    change: card.querySelector('.card-change [aria-hidden]')?.textContent,
    rows: [...card.querySelectorAll('tbody tr')].map(
      (row) => `${row.querySelector('th')?.firstChild?.textContent}: ${row.lastChild?.textContent}`,
    ),
  }))
}

function yearSelect(container: HTMLElement): HTMLSelectElement {
  const select = container.querySelector<HTMLSelectElement>('.year-report .controls-bar select')
  if (!select) throw new Error('No Year select')
  return select
}

async function pick(container: HTMLElement, year: number): Promise<void> {
  const select = yearSelect(container)
  await act(async () => {
    select.value = String(year)
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}

function navTexts(container: HTMLElement): string[] {
  return [...container.querySelectorAll('nav a')].map((link) => link.textContent?.trim() ?? '')
}

/** The Year report's own events, each as it was sent. */
function reportEvents() {
  return vi
    .mocked(track)
    .mock.calls.map(([event]) => event)
    .filter(({ name }) => name.startsWith('year_report'))
}

const cardsOf2026 = [
  {
    label: 'Estimated revenue',
    text: '$1,250.00',
    change: '+$250.00 (+25.0%)',
    rows: ['2026: $1,250.00', '2025: $1,000.00', '2024: $250.00', '2023: $125.00'],
  },
  {
    label: 'Engaged views',
    text: '5,000',
    change: '+1,000 (+25.0%)',
    rows: ['2026: 5,000', '2025: 4,000', '2024: 1,000', '2023: 500'],
  },
  {
    label: 'Watch hours',
    text: '1,000.0',
    change: '+200.0 (+25.0%)',
    rows: ['2026: 1,000.0', '2025: 800.0', '2024: 100.0', '2023: 50.0'],
  },
]

const cardsOf2025 = [
  {
    label: 'Estimated revenue',
    text: '$1,000.00',
    change: '+$750.00 (+300%)',
    rows: ['2025: $1,000.00', '2024: $250.00', '2023: $125.00'],
  },
  {
    label: 'Engaged views',
    text: '4,000',
    change: '+3,000 (+300%)',
    rows: ['2025: 4,000', '2024: 1,000', '2023: 500'],
  },
  {
    label: 'Watch hours',
    text: '800.0',
    change: '+700.0 (+700%)',
    rows: ['2025: 800.0', '2024: 100.0', '2023: 50.0'],
  },
]

describe('with release_year_report on (stillstats#677)', () => {
  test('the sidebar opens the page, which reads the report alone and sends one event', async () => {
    const api = apiWithFlag(true)
    const { container, address } = await render('')
    const link = [...container.querySelectorAll<HTMLAnchorElement>('nav a')].find(
      ({ textContent }) => textContent?.trim() === 'Year report',
    )
    const before = api.requests.length
    await act(async () => link?.click())
    await settle()
    expect(address()).toBe('year-report')
    expect(container.querySelector('nav a[aria-current="page"]')?.textContent?.trim()).toBe(
      'Year report',
    )
    expect(cardsIn(container)).toEqual(cardsOf2026)
    // StrictMode sends each of a screen's first reads twice.
    expect(new Set(api.requests.slice(before).map(({ path }) => path))).toEqual(
      new Set([`/api/channels/${fakeChannel.id}/year-report`]),
    )
    expect(reportEvents()).toEqual([{ name: 'year_report_opened' }])
  })

  test('a pick changes the heading at once and every card together, once the year lands', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    const { release } = api.hold(reportRoute)
    await pick(container, 2025)
    expect(container.querySelector('h1')?.textContent).toBe('2025')
    expect(yearSelect(container).value).toBe('2025')
    expect(cardsIn(container)).toEqual([])
    release()
    await settle()
    expect(cardsIn(container)).toEqual(cardsOf2025)
  })

  test('a pick keeps the focus on the select and sends how many years back, and nothing else', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const select = yearSelect(container)
    select.focus()
    await pick(container, 2024)
    expect(document.activeElement).toBe(select)
    expect(reportEvents()).toEqual([
      { name: 'year_report_opened' },
      { name: 'year_report_year_changed', yearsBack: 2 },
    ])
  })

  test('the address keeps the year, for a reload and for Back', async () => {
    apiWithFlag(true)
    const { container, address } = await render('year-report?year=2025')
    expect(cardsIn(container)).toEqual(cardsOf2025)
    await pick(container, 2026)
    expect(address()).toBe('year-report?year=2026')
    expect(cardsIn(container)).toEqual(cardsOf2026)
    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setTimeout(resolve))
    })
    await settle()
    expect(address()).toBe('year-report?year=2025')
    expect(cardsIn(container)).toEqual(cardsOf2025)
  })

  test('a screen reader hears each year with its total, which is selected, and the days one covers', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const table = container.querySelectorAll('.year-cards table')[1]
    expect(table?.querySelector('caption')?.textContent).toBe('Engaged views by year')
    const rows = [...(table?.querySelectorAll('tbody tr') ?? [])]
    expect(rows.map((row) => [...row.children].map(heardIn).filter(Boolean))).toEqual([
      ['2026, selected year', '5,000'],
      ['2025', '4,000'],
      ['2024', '1,000'],
      ['2023, 231 of 362 days', '500'],
    ])
    expect(rows.every((row) => row.querySelector('th')?.scope === 'row')).toBe(true)
  })

  test('a year landing after a pick is announced, and the one the page opened on is not', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const status = container.querySelector('.year-report [role="status"]')
    expect(status?.textContent).toBe('')
    await pick(container, 2025)
    expect(status?.textContent).toBe('2025. Compared to 2024.')
  })

  test('the line on how current the numbers are shows on the running year alone', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    expect(container.querySelector('.processed-line')?.textContent).toContain('2026')
    await pick(container, 2025)
    expect(container.querySelector('.processed-line')).toBeNull()
  })

  test('a refused earlier year costs its rows and the change against it, and no card', async () => {
    const api = apiWithFlag(true)
    api.yearTotals[2025] = 'refused'
    const { container } = await render('year-report')
    expect(cardsIn(container)).toEqual(
      cardsOf2026.map((card) => ({
        ...card,
        change: 'Unavailable',
        rows: card.rows.map((row) => (row.startsWith('2025') ? '2025: Unavailable' : row)),
      })),
    )
  })

  test('without revenue consent the revenue card alone asks for it, and its button opens the consent', async () => {
    const api = apiWithFlag(true)
    for (const year of [2026, 2025, 2024, 2023]) {
      const each = api.yearTotals[year]
      if (each && each !== 'refused') each.revenue = { refusal: 'consent_missing' }
    }
    const { container } = await render('year-report')
    const [revenue, ...others] = cardsIn(container)
    expect(revenue).toMatchObject({ text: 'Revenue needs your consent.', rows: [] })
    expect(others).toEqual(cardsOf2026.slice(1))
    const button = container.querySelector<HTMLButtonElement>('.year-cards button')
    expect(button?.textContent).toBe('Give revenue consent')
    await act(async () => button?.click())
    await settle()
    expect(container.querySelector('.signed-in-view')?.hasAttribute('hidden')).toBe(true)
  })

  test('an older pick that lands last never replaces the newer one', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report?year=2024')
    const { release } = api.hold(reportRoute, { answerAt: 'request' })
    await pick(container, 2025)
    await pick(container, 2026)
    release()
    await settle()
    expect(cardsIn(container)).toEqual(cardsOf2026)
  })

  test("each year's bar starts at zero and is as long as its share of the largest", async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const card = container.querySelectorAll('.year-cards > .card')[1]
    const bars = [...(card?.querySelectorAll<HTMLElement>('.year-bar') ?? [])]
    expect(bars.map(({ style }) => [style.insetInlineStart, style.width])).toEqual([
      ['0%', '100%'],
      ['0%', '80%'],
      ['0%', '20%'],
      ['0%', '10%'],
    ])
    expect(card?.querySelector('.year-zero')).toBeNull()
  })

  test('a year below zero marks where zero lies on its card alone', async () => {
    const api = apiWithFlag(true)
    api.yearTotals[2025] = totals(4000, 800, dollars(-1250))
    const { container } = await render('year-report')
    const zeros = [...container.querySelectorAll('.year-cards > .card')].map((card) =>
      [...card.querySelectorAll<HTMLElement>('.year-zero')].map(
        ({ style }) => style.insetInlineStart,
      ),
    )
    expect(zeros).toEqual([['50%', '50%', '50%', '50%'], [], []])
  })

  test('on sight, the heading says where a running year stops, the line under it what it is set against, and a part year its days', async () => {
    apiWithFlag(true)
    const { container } = await render('year-report')
    const head = container.querySelector('.year-head')
    expect(head?.querySelector('h1')?.textContent).toBe('2026 through Dec 28')
    expect(head?.querySelector('p')?.textContent).toContain('2025 through Dec 28')
    const days = container
      .querySelectorAll('.year-cards > .card')[1]
      ?.querySelectorAll('.year-days')
    expect([...(days ?? [])].map(({ textContent }) => textContent)).toEqual(['231 of 362 days'])
  })

  test('while the report is read a screen reader hears that it loads', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    const { release } = api.hold(reportRoute)
    await pick(container, 2025)
    const status = container.querySelector('.year-report [role="status"]')
    expect(status?.textContent).toBe(loadingText.channel)
    release()
    await settle()
    expect(status?.textContent).not.toBe(loadingText.channel)
  })

  test('a refused year refuses the page, and the select stays to leave it by', async () => {
    const api = apiWithFlag(true)
    const { container } = await render('year-report')
    api.failNext(reportRoute, { status: 502, body: { refusal: 'google_failed' } })
    await pick(container, 2025)
    expect(container.querySelector('.year-report [role="alert"]')?.textContent).toBe(
      'YouTube did not answer. Try again in a few minutes.',
    )
    expect(cardsIn(container)).toEqual([])
    expect(container.querySelector('.year-head p')).toBeNull()
    await pick(container, 2026)
    expect(container.querySelector('.year-report [role="alert"]')).toBeNull()
    expect(cardsIn(container)).toEqual(cardsOf2026)
  })
})

describe('with release_year_report off (stillstats#677)', () => {
  test('the sidebar has no item, and the address opens the video list and says so', async () => {
    const api = apiWithFlag(false)
    const entries = window.history.length
    const { container, address } = await render('year-report?year=2025&sort=-views')
    expect(window.history.length).toBe(entries)
    expect(address()).toBe('?sort=-views')
    expect(container.querySelector('.video-list')?.textContent).toContain('A video')
    expect(navTexts(container)).toContain('Videos')
    expect(navTexts(container)).not.toContain('Year report')
    expect(api.requests.filter(({ path }) => path.endsWith('/year-report'))).toEqual([])
    expect(reportEvents()).toEqual([])
  })
})
