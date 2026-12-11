// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) that answers the
// days and the earlier range a test gives it whatever the window, so a test's days stand for the
// range the API resolves. They read the earlier line (stillstats#281) through a chart's slider,
// whose live region reads the hover card at a point, and a chart's scale labels, neither of which
// needs layout. happy-dom lays nothing out and TanStack Charts draws nothing here, so no test shows
// the line on screen, its quieter stroke, that it sits under the chosen line, or that the charts
// card keeps its height: metric-plot.test.ts reads the stroke and the order off the chart's scene,
// and the browser walk (`pnpm test:browser`) checks the line under the chosen one and the card's
// height in Chrome at 1440px and 375px. Nick checks the look at /app with the flags on in staging.

import {
  addDays,
  type ChannelDay,
  type ChannelSummaryEarlier,
  type Preferences,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

/** Every flag the earlier line needs: the card comparison and the chart grouping and layout. */
const chartFlags = {
  release_card_comparison: true,
  release_summary_rhythm: true,
  release_chart_grouping: true,
  release_chart_toggles: true,
}

/** `count` days from `from`, each with one engaged view unless `numbers` gives a day its own. */
function daysOf(
  from: string,
  count: number,
  numbers: (index: number) => Partial<ChannelDay> = () => ({}),
): ChannelDay[] {
  return Array.from({ length: count }, (_, index) => ({
    day: addDays(from, index),
    engagedViews: 1,
    views: 2,
    estimatedMinutesWatched: 60,
    ...numbers(index),
  }))
}

/** The earlier range over `daily`, its first day to its last, with totals the cards compare. */
function earlierOver(daily: ChannelDay[]): ChannelSummaryEarlier {
  return {
    from: daily[0]?.day ?? '',
    to: daily.at(-1)?.day ?? '',
    totals: {
      engagedViews: 1000,
      views: 1200,
      estimatedMinutesWatched: 600,
      subscribersGained: 40,
      averageViewDuration: 200,
      revenue: { refusal: 'consent_missing' },
    },
    daily,
  }
}

/** The fake API answering `days` and the earlier range's `earlierDays`, with `flags` on. */
function earlierApi(
  days: ChannelDay[],
  earlierDays: ChannelDay[],
  flags: Record<string, boolean> = chartFlags,
  saved: Preferences = {},
): FakeApi {
  const api = installFakeApi(saved)
  api.clientSettings = { ...api.clientSettings, flags: { ...api.clientSettings.flags, ...flags } }
  api.summaryDays = days
  api.summaryEarlier = earlierOver(earlierDays)
  return api
}

async function render(address: string): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

/** The chart headed `heading`. */
function chartIn(container: HTMLElement, heading: string): HTMLElement {
  const chart = [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
    (each) => each.querySelector('h2')?.textContent === heading,
  )
  if (!chart) throw new Error(`No chart headed ${heading}`)
  return chart
}

/**
 * What the chart headed `heading` reads at its point `index`, 0 the first, -1 the last: its
 * hover card's values, as its slider's live region announces them after a key step.
 */
async function readingAt(container: HTMLElement, heading: string, index: number) {
  const chart = chartIn(container, heading)
  const plot = chart.querySelector<HTMLElement>('.chart-plot')
  if (!plot) throw new Error(`No plot in the chart headed ${heading}`)
  const key = (name: string) =>
    act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
    })
  await act(async () => plot.focus())
  // A step from the other end first, so the live region reads this render's card even when the
  // cursor is already at the point.
  if (index < 0) {
    await key('Home')
    await key('End')
  } else {
    await key('End')
    await key('Home')
    for (let step = 0; step < index; step += 1) await key('ArrowRight')
  }
  return chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent
}

/** The number at the top edge of the chart headed `heading`. */
function topLabelOf(container: HTMLElement, heading: string): string | null | undefined {
  return chartIn(container, heading).querySelector('.chart-label')?.textContent
}

describe("the charts' earlier line, with the chart grouping and the card comparison on (stillstats#281)", () => {
  // Seven days from Monday 28 September, and the seven before them, each its own number.
  const days = daysOf('2026-09-28', 7, (index) => ({ engagedViews: 10 + index }))
  const earlierDays = daysOf('2026-09-21', 7, (index) => ({ engagedViews: 100 + index }))

  test("by day, each point's earlier figure is the earlier range's day at the same place", async () => {
    earlierApi(days, earlierDays)
    const container = await render('?window=last7&chart=daily')

    expect([
      await readingAt(container, 'Engaged views', 0),
      await readingAt(container, 'Engaged views', 3),
      await readingAt(container, 'Engaged views', -1),
    ]).toEqual([
      'Engaged views 10, Previous 7 days 100',
      'Engaged views 13, Previous 7 days 103',
      'Engaged views 16, Previous 7 days 106',
    ])
  })

  test('in running total mode, each earlier point is the earlier running total at the same place', async () => {
    earlierApi(days, earlierDays)
    const container = await render('?window=last7&chart=aggregate')

    // 10 + 11 + 12 against 100 + 101 + 102, then every day of each.
    expect([
      await readingAt(container, 'Engaged views', 2),
      await readingAt(container, 'Engaged views', -1),
    ]).toEqual(['Engaged views 33, Previous 7 days 303', 'Engaged views 91, Previous 7 days 721'])
  })

  // Wednesday 2 September to Tuesday 29 September, 28 days: a partial first week of 5 days, three
  // whole weeks, and a partial last week of 2. The earlier range's day k is k engaged views.
  const month = daysOf('2026-09-02', 28)
  const earlierMonth = daysOf('2026-08-05', 28, (index) => ({ engagedViews: index + 1 }))

  test("under Week, each earlier point sums the same days of the earlier range as its point sums of the chosen one, the chosen range's weeks shifted back by 28 days", async () => {
    earlierApi(month, earlierMonth)
    const container = await render('?window=last28&group=week&chart=daily')

    // Days 1 to 5, 6 to 12 and 27 to 28 of each range.
    expect([
      await readingAt(container, 'Engaged views', 0),
      await readingAt(container, 'Engaged views', 1),
      await readingAt(container, 'Engaged views', -1),
    ]).toEqual([
      'Engaged views 5, Previous 28 days 15, 5 of 7 days',
      'Engaged views 7, Previous 28 days 63',
      'Engaged views 2, Previous 28 days 55, 2 of 7 days',
    ])
  })

  test('under Week in running total mode, each earlier point is the earlier running total at its shifted week’s end', async () => {
    earlierApi(month, earlierMonth)
    const container = await render('?window=last28&group=week&chart=aggregate')

    // Days 1 to 12 of each range, then all 28: 1 + 2 + ... + 28 is 406.
    expect([
      await readingAt(container, 'Engaged views', 1),
      await readingAt(container, 'Engaged views', -1),
    ]).toEqual([
      'Engaged views 12, Previous 28 days 78',
      'Engaged views 28, Previous 28 days 406, 2 of 7 days',
    ])
  })

  test("the chart's scale reaches the earlier line's highest point, so the line is never drawn past its top", async () => {
    earlierApi(days, earlierDays)
    const container = await render('?window=last7&chart=daily')

    expect(topLabelOf(container, 'Engaged views')).toBe('106')
  })

  test('the numbers table holds the chosen range’s rows alone, as with the earlier line off', async () => {
    earlierApi(month, earlierMonth)
    const withLine = await render('?window=last28&group=week&chart=daily')
    const rowsWithLine = tableOf(withLine)
    rendered?.unmount()
    earlierApi(month, earlierMonth, chartFlags, { compareToEarlierRange: false })
    const withoutLine = await render('?window=last28&group=week&chart=daily')

    expect(rowsWithLine).toEqual(tableOf(withoutLine))
  })

  test.for([
    ['the chart grouping flag off', { ...chartFlags, release_chart_grouping: false }],
    ['the chart toggles flag off', { ...chartFlags, release_chart_toggles: false }],
  ] as const)('with %s, the charts draw no earlier line', async ([_case, flags]) => {
    earlierApi(days, earlierDays, flags)
    const container = await render('?window=last7&chart=daily')

    const reading = await readingAt(
      container,
      flags.release_chart_toggles ? 'Engaged views' : 'Engaged views and views',
      0,
    )
    expect(reading).not.toMatch(/Previous/)
  })

  test("turned off, the switch takes the earlier line off every chart at once, as it takes the cards' change", async () => {
    earlierApi(days, earlierDays)
    const container = await render('?window=last7&chart=daily')
    const before = await readingAt(container, 'Engaged views', 0)

    const switchInput = container.querySelector<HTMLInputElement>(
      '.controls-bar input[role="switch"]',
    )
    if (!switchInput) throw new Error('No change switch')
    await act(async () => switchInput.click())
    await settle()

    expect([before, await readingAt(container, 'Engaged views', 0)]).toEqual([
      'Engaged views 10, Previous 7 days 100',
      'Engaged views 10',
    ])
  })
})

describe("the impressions and CTR charts' earlier line (stillstats#281)", () => {
  /** A held day: its impressions at a CTR of 10%. */
  const held = (impressions: number): Partial<ChannelDay> => ({ impressions, ctr: 0.1 })
  const days = daysOf('2026-09-28', 4, () => held(100))
  // The stored history holds the earlier range's last two days alone.
  const earlierDays = daysOf('2026-09-24', 4, (index) => (index < 2 ? {} : held(300 + index)))

  async function paidRender(): Promise<HTMLElement> {
    const api = earlierApi(days, earlierDays)
    api.summaryHistory = {
      impressions: 400,
      ctr: 0.1,
      firstDay: '2026-09-26',
      newestDay: '2026-10-01',
    }
    const container = await render('?window=last7&chart=daily')
    const toggle = [
      ...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose'),
    ].find(({ textContent }) => textContent === 'Impressions')
    if (!toggle) throw new Error('No Impressions toggle')
    await act(async () => toggle.click())
    await settle()
    return container
  }

  test('the impressions chart gives the earlier figure only on a day the stored history holds', async () => {
    const container = await paidRender()

    expect([
      await readingAt(container, 'Impressions', 0),
      await readingAt(container, 'Impressions', 2),
    ]).toEqual(['Impressions 100, Previous 4 days', 'Impressions 100, Previous 4 days 302'])
  })
})

/** The numbers table's heading row, then each row's cells, as their text reads. */
function tableOf(container: HTMLElement): string[][] {
  return [...container.querySelectorAll('.numbers-table tr')].map((row) =>
    [...row.querySelectorAll('th, td')].map(({ textContent }) =>
      (textContent ?? '').replace(/[↑↓]/g, ''),
    ),
  )
}
