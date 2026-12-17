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

import type { ChannelDay } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type RenderedApp, renderApp, settle } from './fake-api.ts'
import { historyText } from './history.ts'
import { chartFlags, chartIn, daysOf, earlierApi, readingAt } from './summary-charts-fixture.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

async function render(address: string): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

/** The engaged views chart's heading, with its views line (stillstats#481). */
const heading = 'Engaged views and views'

/** Chooses the card named `name`, which puts its chart on. */
async function chooseCard(container: HTMLElement, name: string) {
  const toggle = [
    ...container.querySelectorAll<HTMLButtonElement>('.summary-grid button.card-choose'),
  ].find(({ textContent }) => textContent === name)
  if (!toggle) throw new Error(`No ${name} toggle`)
  await act(async () => toggle.click())
  await settle()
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
      await readingAt(container, heading, 0),
      await readingAt(container, heading, 3),
      await readingAt(container, heading, -1),
    ]).toEqual([
      'Engaged views 10, Views 2, Previous 7 days 100',
      'Engaged views 13, Views 2, Previous 7 days 103',
      'Engaged views 16, Views 2, Previous 7 days 106',
    ])
  })

  test('in running total mode, each earlier point is the earlier running total at the same place', async () => {
    earlierApi(days, earlierDays)
    const container = await render('?window=last7&chart=aggregate')

    // 10 + 11 + 12 against 100 + 101 + 102, then every day of each, with 2 views a day.
    expect([
      await readingAt(container, heading, 2),
      await readingAt(container, heading, -1),
    ]).toEqual([
      'Engaged views 33, Views 6, Previous 7 days 303',
      'Engaged views 91, Views 14, Previous 7 days 721',
    ])
  })

  // Wednesday 2 September to Tuesday 29 September, 28 days: a partial first week of 5 days, three
  // whole weeks, and a partial last week of 2. The earlier range's day k is k engaged views.
  const month = daysOf('2026-09-02', 28)
  const earlierMonth = daysOf('2026-08-05', 28, (index) => ({ engagedViews: index + 1 }))

  test("under Week, each earlier point sums the same days of the earlier range as its point sums of the chosen one, the chosen range's weeks shifted back by 28 days", async () => {
    earlierApi(month, earlierMonth)
    const container = await render('?window=last28&group=week&chart=daily')

    // Days 1 to 5, 6 to 12 and 27 to 28 of each range, with 2 views a day.
    expect([
      await readingAt(container, heading, 0),
      await readingAt(container, heading, 1),
      await readingAt(container, heading, -1),
    ]).toEqual([
      'Engaged views 5, Views 10, Previous 28 days 15, 5 of 7 days',
      'Engaged views 7, Views 14, Previous 28 days 63',
      'Engaged views 2, Views 4, Previous 28 days 55, 2 of 7 days',
    ])
  })

  test('under Week in running total mode, each earlier point is the earlier running total at its shifted week’s end', async () => {
    earlierApi(month, earlierMonth)
    const container = await render('?window=last28&group=week&chart=aggregate')

    // Days 1 to 12 of each range, then all 28: 1 + 2 + ... + 28 is 406.
    expect([
      await readingAt(container, heading, 1),
      await readingAt(container, heading, -1),
    ]).toEqual([
      'Engaged views 12, Views 24, Previous 28 days 78',
      'Engaged views 28, Views 56, Previous 28 days 406, 2 of 7 days',
    ])
  })

  // stillstats#481: the engaged views chart draws the earlier engaged views alone, so the earlier
  // views, which no line draws, leave its scale as it is.
  test("the chart's scale reaches the earlier line's highest point, so the line is never drawn past its top, and not the earlier views, which no line draws", async () => {
    earlierApi(
      days,
      earlierDays.map((day) => ({ ...day, views: 300 })),
    )
    const container = await render('?window=last7&chart=daily')

    expect(topLabelOf(container, heading)).toBe('106')
  })

  test('the charts draw the earlier line only with the chart grouping and the chart toggles flags both on', async () => {
    const drawn = async (flags: Record<string, boolean>, heading: string) => {
      rendered?.unmount()
      earlierApi(days, earlierDays, { ...chartFlags, ...flags })
      const container = await render('?window=last7&chart=daily')
      return /Previous/.test((await readingAt(container, heading, 0)) ?? '')
    }

    // With the toggles flag off, #246's chart layout is off, and the chart keeps the same heading.
    expect([
      await drawn({}, heading),
      await drawn({ release_chart_grouping: false }, heading),
      await drawn({ release_chart_toggles: false }, heading),
    ]).toEqual([true, false, false])
  })

  test("turned off, the switch takes the earlier line off every chart at once, as it takes the cards' change", async () => {
    earlierApi(days, earlierDays)
    const container = await render('?window=last7&chart=daily')
    const before = await readingAt(container, heading, 0)

    const switchInput = container.querySelector<HTMLInputElement>(
      '.controls-bar input[role="switch"]',
    )
    if (!switchInput) throw new Error('No change switch')
    await act(async () => switchInput.click())
    await settle()

    expect([before, await readingAt(container, heading, 0)]).toEqual([
      'Engaged views 10, Views 2, Previous 7 days 100',
      'Engaged views 10, Views 2',
    ])
  })
})

describe('the earlier line draws only an earlier range of the same days just before (stillstats#533)', () => {
  test.for([
    {
      name: 'November against all of October, 31 days before 30, draws no earlier line',
      days: daysOf('2026-11-01', 30),
      earlier: daysOf('2026-10-01', 31, () => ({ engagedViews: 5 })),
      address: '?window=custom&from=2026-11-01&to=2026-11-30&chart=daily',
      reading: 'Engaged views 1, Views 2',
    },
    {
      name: '1 to 12 December against 1 to 12 November, not just before, draws no earlier line',
      days: daysOf('2026-12-01', 12),
      earlier: daysOf('2026-11-01', 12, () => ({ engagedViews: 5 })),
      address: '?window=custom&from=2026-12-01&to=2026-12-12&chart=daily',
      reading: 'Engaged views 1, Views 2',
    },
    {
      name: 'August against all of July, 31 days just before, draws it under the month’s name',
      days: daysOf('2026-08-01', 31),
      earlier: daysOf('2026-07-01', 31, () => ({ engagedViews: 5 })),
      address: '?window=custom&from=2026-08-01&to=2026-08-31&chart=daily',
      reading: 'Engaged views 1, Views 2, July 2026 5',
    },
  ])('$name, while the cards still compare', async ({ days, earlier, address, reading }) => {
    const api = earlierApi(days, earlier)
    api.summaryEarlier = {
      ...api.summaryEarlier,
      match: { by: 'month' },
    } as typeof api.summaryEarlier
    const container = await render(address)

    expect(await readingAt(container, heading, 0)).toBe(reading)
    const change = container.querySelector('.summary-grid .card-change')
    expect(change).not.toBeNull()
    expect(change?.textContent).not.toBe('')
  })
})

describe("the revenue charts' earlier line (stillstats#281)", () => {
  test('a chart draws no earlier line when the earlier days lack its numbers, as when the earlier daily revenue was refused', async () => {
    const earning = (index: number): Partial<ChannelDay> => ({
      estimatedRevenue: 2 + index,
      estimatedAdRevenue: 1,
      estimatedRedPartnerRevenue: 0,
    })
    const api = earlierApi(
      daysOf('2026-09-28', 7, earning),
      daysOf('2026-09-21', 7, (index) => ({ engagedViews: 100 + index })),
    )
    api.channels = api.channels.map((channel) => ({
      ...channel,
      revenueConsentedAt: '2026-09-01T00:00:00.000Z',
    }))
    api.summaryRevenue = {
      estimatedRevenue: 35,
      estimatedAdRevenue: 7,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0,
      everyFormatRevenue: 35,
    }
    const container = await render('?window=last7&chart=daily')
    await chooseCard(container, 'Estimated revenue')

    expect([
      await readingAt(container, heading, 0),
      await readingAt(container, 'Estimated revenue', 0),
    ]).toEqual(['Engaged views 1, Views 2, Previous 7 days 100', 'Estimated revenue $2.00'])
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
    await chooseCard(container, 'Impressions')
    return container
  }

  test('the impressions chart gives the earlier figure only on a day the stored history holds', async () => {
    const container = await paidRender()

    expect([
      await readingAt(container, 'Impressions', 0),
      await readingAt(container, 'Impressions', 2),
    ]).toEqual(['Impressions 100, Previous 4 days', 'Impressions 100, Previous 4 days 302'])
  })

  test('the CTR chart gives the earlier CTR only on a day the stored history holds', async () => {
    const container = await paidRender()
    await chooseCard(container, 'Impressions click-through rate')

    expect([
      await readingAt(container, historyText.ctr, 0),
      await readingAt(container, historyText.ctr, 2),
    ]).toEqual(['CTR 10.0%, Previous 4 days', 'CTR 10.0%, Previous 4 days 10.0%'])
  })
})
