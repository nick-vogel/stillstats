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

import type { ChannelDay, EarlierMatch } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, type RenderedApp, renderApp, settle } from './fake-api.ts'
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

/** The flags of a calendar comparison: the earlier line's, and the date range picker's. */
const pickerFlags = { ...chartFlags, release_date_range_picker: true }

/**
 * The fake API answering `days` against the earlier `earlierDays`, which match them by the
 * calendar (`match`), as the API answers with `release_date_range_picker` on (stillstats#533).
 */
function matchedApi(days: ChannelDay[], earlierDays: ChannelDay[], match: EarlierMatch) {
  const api = earlierApi(days, earlierDays, pickerFlags)
  api.summaryEarlier = { ...api.summaryEarlier, match } as typeof api.summaryEarlier
  return api
}

/**
 * What the chart headed `heading` names and reads at its point `index`, 0 the first, -1 the last:
 * -2 the one before, and so on: its slider's value text, the hover card's title, and the card's values, as its live region
 * announces them after a key step.
 */
async function pointAt(container: HTMLElement, heading: string, index: number) {
  const reading = await readingAt(container, heading, Math.max(index, -1))
  const chart = chartIn(container, heading)
  const plot = chart.querySelector<HTMLElement>('.chart-plot')
  // -2 and below: steps back from the last point.
  for (let step = -1; step > index; step -= 1) {
    await act(async () => {
      plot?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    })
  }
  return {
    title: plot?.getAttribute('aria-valuetext'),
    reading:
      index < -1
        ? chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent
        : reading,
  }
}

/** How many points the chart headed `heading` has, its slider's highest value. */
function pointCountOf(container: HTMLElement, heading: string): number {
  return Number(
    chartIn(container, heading).querySelector('.chart-plot')?.getAttribute('aria-valuemax'),
  )
}

/** The dates the charts' x axis names, first to last. */
function tickNamesOf(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.metric-charts-axis .chart-tick span')].map(
    (tick) => tick.textContent ?? '',
  )
}

/** `count` days from `from`, the day at `index` with `first + index` engaged views. */
const countingFrom = (from: string, count: number, first: number) =>
  daysOf(from, count, (index) => ({ engagedViews: first + index }))

describe('the earlier line pairs its days by matching date (stillstats#534)', () => {
  // November 2025's day k has k + 1 engaged views; October's, 31 days, 100 + k.
  const november = countingFrom('2025-11-01', 30, 1)
  const october = countingFrom('2025-10-01', 31, 100)

  test('November against October: 31 October is a point of its own after 30 November, which the keyboard reaches and the cursor names', async () => {
    matchedApi(november, october, { by: 'month' })
    const container = await render('?window=custom&from=2025-11-01&to=2025-11-30&chart=daily')

    expect([
      pointCountOf(container, heading),
      await pointAt(container, heading, 0),
      await pointAt(container, heading, 29),
      await pointAt(container, heading, -1),
    ]).toEqual([
      31,
      { title: 'Nov 1, 2025', reading: 'Engaged views 1, Views 2, October 2025 100' },
      { title: 'Nov 30, 2025', reading: 'Engaged views 30, Views 2, October 2025 129' },
      { title: 'Oct 31, 2025', reading: 'October 2025 130, No matching day in November' },
    ])
  })

  test("November against October in running total mode: the earlier line's last point counts all 31 October days", async () => {
    matchedApi(november, october, { by: 'month' })
    const container = await render('?window=custom&from=2025-11-01&to=2025-11-30&chart=aggregate')

    // 1 to 30 is 465; 100 to 129 is 3,435, and 130 on 31 October makes 3,565.
    expect([
      await readingAt(container, heading, 29),
      await readingAt(container, heading, -1),
    ]).toEqual([
      'Engaged views 465, Views 60, October 2025 3,435',
      'October 2025 3,565, No matching day in November',
    ])
  })

  test("the upload markers and the plots' upload lines sit at the place of their day, 30 November one place short of the end, where 31 October follows", async () => {
    const api = matchedApi(november, october, { by: 'month' })
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2025-11-30', format: 'video' },
    ]
    const container = await render('?window=custom&from=2025-11-01&to=2025-11-30&chart=daily')

    // The 30th of 31 places, from 0% to 100%: 29 / 30.
    const markers = [
      ...container.querySelectorAll<HTMLElement>('fieldset.upload-markers .upload-marker'),
    ]
    const lines = [...container.querySelectorAll<HTMLElement>('.metric-chart .upload-day-line')]
    expect([
      markers.map((marker) => Number.parseFloat(marker.style.left).toFixed(2)),
      [...new Set(lines.map((line) => Number.parseFloat(line.style.left).toFixed(2)))],
    ]).toEqual([['96.67'], ['96.67']])
  })

  test.for([
    {
      name: 'February against all of January: 29 to 31 January follow 28 February, on the earlier line alone',
      days: countingFrom('2025-02-01', 28, 1),
      earlier: countingFrom('2025-01-01', 31, 100),
      address: '?window=custom&from=2025-02-01&to=2025-02-28&chart=daily',
      points: 31,
      at: [27, 28, 30],
      expected: [
        { title: 'Feb 28, 2025', reading: 'Engaged views 28, Views 2, January 2025 127' },
        { title: 'Jan 29, 2025', reading: 'January 2025 128, No matching day in February' },
        { title: 'Jan 31, 2025', reading: 'January 2025 130, No matching day in February' },
      ],
    },
    {
      name: 'March against all of February: 29 to 31 March are on the chosen line alone',
      days: countingFrom('2025-03-01', 31, 1),
      earlier: countingFrom('2025-02-01', 28, 100),
      address: '?window=custom&from=2025-03-01&to=2025-03-31&chart=daily',
      points: 31,
      at: [27, 28, 30],
      expected: [
        { title: 'Mar 28, 2025', reading: 'Engaged views 28, Views 2, February 2025 127' },
        {
          title: 'Mar 29, 2025',
          reading: 'Engaged views 29, Views 2, No matching day in February',
        },
        {
          title: 'Mar 31, 2025',
          reading: 'Engaged views 31, Views 2, No matching day in February',
        },
      ],
    },
  ])('a short February: $name', async ({ days, earlier, address, points, at, expected }) => {
    matchedApi(days, earlier, { by: 'month' })
    const container = await render(address)

    const read = []
    for (const index of at) read.push(await pointAt(container, heading, index))
    expect([pointCountOf(container, heading), ...read]).toEqual([points, ...expected])
  })

  test.for([
    {
      name: '2025 to 10 March against 2024: 29 February 2024 is drawn on the earlier side alone, with a gap on the chosen side',
      days: countingFrom('2025-01-01', 69, 1),
      earlier: countingFrom('2024-01-01', 70, 100),
      address: '?window=custom&from=2025-01-01&to=2025-03-10&chart=daily&card=engagedViews',
      points: 70,
      expected: [
        { title: 'Feb 29, 2024', reading: '2024 through Mar 10 159, No matching day in 2025' },
        { title: 'Mar 1, 2025', reading: 'Engaged views 60, Views 2, 2024 through Mar 10 160' },
      ],
    },
    {
      name: '2024 to 10 March against 2023: 29 February 2024 is drawn on the chosen side alone, with a gap on the earlier side',
      days: countingFrom('2024-01-01', 70, 1),
      earlier: countingFrom('2023-01-01', 69, 100),
      address: '?window=custom&from=2024-01-01&to=2024-03-10&chart=daily&card=engagedViews',
      points: 70,
      expected: [
        {
          title: 'Feb 29, 2024',
          reading: 'Engaged views 60, Views 2, No matching day in 2023',
        },
        { title: 'Mar 1, 2024', reading: 'Engaged views 61, Views 2, 2023 through Mar 10 159' },
      ],
    },
  ])(
    'a year to date across a leap day: $name',
    async ({ days, earlier, address, points, expected }) => {
      matchedApi(days, earlier, { by: 'yearToDate' })
      const container = await render(address)

      // Points 59 and 60 of 70, reached from the end: ten key steps rather than sixty.
      expect([
        pointCountOf(container, heading),
        await pointAt(container, heading, -11),
        await pointAt(container, heading, -10),
      ]).toEqual([points, ...expected])
    },
  )

  test('the last 24 months through 29 February 2024: 29 February 2020 leads on the earlier line alone, and 29 February 2024 ends on the chosen line alone', async () => {
    // 1 March 2022 to 29 February 2024 against 29 February 2020 to 28 February 2022, 731 days each.
    matchedApi(countingFrom('2022-03-01', 731, 1), countingFrom('2020-02-29', 731, 100), {
      by: 'months',
      months: 24,
    })
    const container = await render('?window=last24months&chart=daily&card=engagedViews')

    expect([
      pointCountOf(container, heading),
      await pointAt(container, heading, 0),
      await pointAt(container, heading, 1),
      await pointAt(container, heading, -2),
      await pointAt(container, heading, -1),
    ]).toEqual([
      732,
      { title: 'Feb 29, 2020', reading: 'Previous 24 months 100, No matching day in 2022' },
      { title: 'Mar 1, 2022', reading: 'Engaged views 1, Views 2, Previous 24 months 101' },
      { title: 'Feb 28, 2024', reading: 'Engaged views 730, Views 2, Previous 24 months 830' },
      { title: 'Feb 29, 2024', reading: 'Engaged views 731, Views 2, No matching day in 2022' },
    ])
    // Its own limit: each key step redraws 732 points, which takes about 1.3s here and has run
    // past the default 5s on a loaded CI runner.
  }, 15_000)

  test('weeks pair in order, each labelled with the dates of both its spans, and an extra week has a point of its own', async () => {
    // March 2026 runs Sunday 1 to Tuesday 31, six weeks; February 2026 Sunday 1 to Saturday 28,
    // five. Each day has one engaged view.
    matchedApi(daysOf('2026-03-01', 31), daysOf('2026-02-01', 28), { by: 'month' })
    const container = await render(
      '?window=custom&from=2026-03-01&to=2026-03-31&group=week&chart=daily',
    )

    expect([
      pointCountOf(container, heading),
      await pointAt(container, heading, 0),
      await pointAt(container, heading, 1),
      await pointAt(container, heading, 4),
      await pointAt(container, heading, -1),
    ]).toEqual([
      6,
      {
        title: 'Mar 1, 2026',
        reading: 'Engaged views 1, Views 2, 1 of 7 days, Feb 1, 2026 1, 1 of 7 days',
      },
      {
        title: 'Mar 2 to 8, 2026',
        reading: 'Engaged views 7, Views 14, Feb 2 to 8, 2026 7',
      },
      {
        title: 'Mar 23 to 29, 2026',
        reading: 'Engaged views 7, Views 14, Feb 23 to 28, 2026 6, 6 of 7 days',
      },
      {
        title: 'Mar 30 to 31, 2026',
        reading: 'Engaged views 2, Views 4, 2 of 7 days, No matching week',
      },
    ])
  })

  test.for([
    {
      name: 'December 2026 against November 2026',
      days: daysOf('2026-12-01', 31),
      earlierDays: daysOf('2026-11-01', 30),
    },
    {
      name: 'September 2026 against August 2026',
      days: daysOf('2026-09-01', 30),
      earlierDays: daysOf('2026-08-01', 31),
    },
  ])(
    'by week, no two ticks of the x axis name the same date, though the earlier month ends on the Monday the chosen one starts in: $name',
    async ({ days, earlierDays }) => {
      matchedApi(days, earlierDays, { by: 'month' })
      const container = await render(
        `?window=custom&from=${days[0]?.day}&to=${days.at(-1)?.day}&group=week&chart=daily`,
      )
      const ticks = tickNamesOf(container)

      expect([ticks.length > 1, new Set(ticks).size]).toEqual([true, ticks.length])
    },
  )

  test('by week with the comparison off, the first tick stays on the Monday its week starts', async () => {
    const api = matchedApi(daysOf('2026-12-01', 31), daysOf('2026-11-01', 30), { by: 'month' })
    api.summaryEarlier = undefined
    const container = await render(
      '?window=custom&from=2026-12-01&to=2026-12-31&group=week&chart=daily',
    )

    expect(tickNamesOf(container)[0]).toBe('Nov 30')
  })

  test("an extra earlier week names how much of its week it holds: 30 November 2026, after December 2026's last week", async () => {
    // December 2026 runs Tuesday 1 to Thursday 31, five weeks; November 2026 Sunday 1 to Monday 30,
    // six, the last of them 30 November alone. Each day has one engaged view.
    matchedApi(daysOf('2026-12-01', 31), daysOf('2026-11-01', 30), { by: 'month' })
    const container = await render(
      '?window=custom&from=2026-12-01&to=2026-12-31&group=week&chart=daily',
    )

    expect([pointCountOf(container, heading), await pointAt(container, heading, -1)]).toEqual([
      6,
      { title: 'Nov 30, 2026', reading: 'November 2026 1, 1 of 7 days, No matching week' },
    ])
  })

  test('an earlier month on the earlier line alone names how much of it the earlier range holds: February 2020, the last 24 months through 29 February 2024 by month', async () => {
    // 1 March 2022 to 29 February 2024 against 29 February 2020 to 28 February 2022, 731 days each.
    matchedApi(daysOf('2022-03-01', 731), daysOf('2020-02-29', 731), { by: 'months', months: 24 })
    const container = await render('?window=last24months&group=month&chart=daily&card=engagedViews')

    expect(await pointAt(container, heading, 0)).toEqual({
      title: 'Feb 2020',
      reading: 'Previous 24 months 1, 1 of 29 days, No matching month',
    })
  })

  test.for([
    {
      name: 'months, 2025 against 2024: February with February, 28 days against 29',
      group: 'month',
      at: 1,
      expected: { title: 'Feb 2025', reading: 'Engaged views 28, Views 56, Feb 2024 29' },
    },
    {
      name: 'quarters, 2025 against 2024: Q1 with Q1, 90 days against 91',
      group: 'quarter',
      at: 0,
      expected: { title: 'Q1 2025', reading: 'Engaged views 90, Views 180, Q1 2024 91' },
    },
  ])('by position: $name', async ({ group, at, expected }) => {
    matchedApi(daysOf('2025-01-01', 365), daysOf('2024-01-01', 366), { by: 'year' })
    const container = await render(
      `?window=custom&from=2025-01-01&to=2025-12-31&group=${group}&chart=daily`,
    )

    expect(await pointAt(container, heading, at)).toEqual(expected)
  })

  test('rolling months pair by position, each partial edge naming its own dates and count', async () => {
    // The last 12 months through 13 October 2026, 14 October 2025 on, against the 12 before.
    matchedApi(daysOf('2025-10-14', 365), daysOf('2024-10-14', 365), { by: 'months', months: 12 })
    const container = await render('?window=last12months&group=month&chart=daily')

    expect([
      pointCountOf(container, heading),
      await pointAt(container, heading, 0),
      await pointAt(container, heading, 1),
      await pointAt(container, heading, -1),
    ]).toEqual([
      13,
      {
        title: 'Oct 2025',
        reading: 'Engaged views 18, Views 36, 18 of 31 days, Oct 14 to 31, 2024 18, 18 of 31 days',
      },
      { title: 'Nov 2025', reading: 'Engaged views 30, Views 60, Nov 2024 30' },
      {
        title: 'Oct 2026',
        reading: 'Engaged views 13, Views 26, 13 of 31 days, Oct 1 to 13, 2025 13, 13 of 31 days',
      },
    ])
  })
})

test('the hover card keeps no partial count from a point where both sides held the same count', async () => {
  // Both partial edges hold 18 of 31 days, so the card lists that count twice. Stepping on to a
  // whole month must leave neither copy behind in the card.
  matchedApi(daysOf('2025-10-14', 365), daysOf('2024-10-14', 365), { by: 'months', months: 12 })
  const container = await render('?window=last12months&group=month&chart=daily')
  const chart = chartIn(container, heading)
  const plot = chart.querySelector<HTMLElement>('.chart-plot')
  await readingAt(container, heading, 0)
  await act(async () => {
    plot?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  })

  expect(
    [...container.querySelectorAll('.chart-hover-card p')].map((line) => line.textContent),
  ).toEqual(['Nov 2025', 'Engaged views 30', 'Views 60', 'Nov 2024 30'])
})

describe('a chart that draws no earlier line under a calendar comparison (stillstats#534)', () => {
  /** Earning days, whose revenue the chosen range's charts draw: `2 + index` dollars a day. */
  const earning = (index: number): Partial<ChannelDay> => ({
    estimatedRevenue: 2 + index,
    estimatedAdRevenue: 1,
    estimatedRedPartnerRevenue: 0,
  })

  /** The API's revenue for a channel that consented: the earlier range's stays refused. */
  function withRevenue(api: FakeApi) {
    api.channels = api.channels.map((channel) => ({
      ...channel,
      revenueConsentedAt: '2024-01-01T00:00:00.000Z',
    }))
    api.summaryRevenue = {
      estimatedRevenue: 500,
      estimatedAdRevenue: 30,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0,
      everyFormatRevenue: 500,
    }
  }

  /**
   * The chart headed `heading`, alone on screen, with the calendar comparison on and then off: its
   * number of points and what it names and reads at its first and last.
   */
  async function aloneWithAndWithout(
    days: ChannelDay[],
    earlierDays: ChannelDay[],
    match: EarlierMatch,
    address: string,
    heading: string,
    card: string,
    setUp: (api: FakeApi) => void,
  ) {
    const read = async (compared: boolean) => {
      const api = matchedApi(days, earlierDays, match)
      setUp(api)
      if (!compared) api.summaryEarlier = undefined
      const container = await render(address)
      await chooseCard(container, card)
      await chooseCard(container, 'Engaged views')
      const reading = {
        count: pointCountOf(container, heading),
        first: await pointAt(container, heading, 0),
        last: await pointAt(container, heading, -1),
      }
      rendered?.unmount()
      rendered = null
      localStorage.clear()
      return reading
    }
    return { compared: await read(true), off: await read(false) }
  }

  test('alone, the revenue chart with the earlier revenue refused keeps its own 30 November days, with no 31 October place', async () => {
    const { compared, off } = await aloneWithAndWithout(
      daysOf('2025-11-01', 30, earning),
      countingFrom('2025-10-01', 31, 100),
      { by: 'month' },
      '?window=custom&from=2025-11-01&to=2025-11-30&chart=daily',
      'Estimated revenue',
      'Estimated revenue',
      withRevenue,
    )

    expect(compared).toEqual(off)
  })

  test('alone, the impressions chart with no stored history for 2024 keeps its own 69 days of 2025 to 10 March, with no 29 February 2024 place to break its line', async () => {
    const { compared, off } = await aloneWithAndWithout(
      daysOf('2025-01-01', 69, (index) => ({ impressions: 100 + index, ctr: 0.05 })),
      countingFrom('2024-01-01', 70, 100),
      { by: 'yearToDate' },
      '?window=custom&from=2025-01-01&to=2025-03-10&chart=daily',
      'Impressions',
      'Impressions',
      (api) => {
        api.summaryHistory = {
          impressions: 50000,
          ctr: 0.05,
          firstDay: '2025-01-01',
          newestDay: '2025-03-10',
        }
      },
    )

    expect(compared).toEqual(off)
  })

  test("under a chart that draws the earlier line, it keeps the shared places, and at a place the earlier line has alone its card names no count of the earlier week's days", async () => {
    // December 2026 against November 2026 by week, whose sixth earlier week is 30 November alone.
    const api = matchedApi(daysOf('2026-12-01', 31, earning), daysOf('2026-11-01', 30), {
      by: 'month',
    })
    withRevenue(api)
    const container = await render(
      '?window=custom&from=2026-12-01&to=2026-12-31&group=week&chart=daily',
    )
    await chooseCard(container, 'Estimated revenue')

    expect([
      pointCountOf(container, 'Estimated revenue'),
      await pointAt(container, 'Estimated revenue', -1),
    ]).toEqual([6, { title: 'Nov 30, 2026', reading: 'No matching week' }])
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
