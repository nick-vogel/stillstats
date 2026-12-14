// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`) with
// `release_chart_grouping` on in the client settings unless a test turns it off, and read the
// grouping through the numbers table, the "Group by" control, the engaged views chart's slider,
// whose value text and live region need no layout, and the upload markers' row and card. The fake
// answers the days a test gives it whatever the window, so a test's days stand for the range the
// API resolves. happy-dom lays nothing out and TanStack Charts draws nothing here, so no test shows
// a dashed segment on screen, where the control sits beside the chart mode, how the table's "N of M
// days" reads at a narrow width, or where an upload marker lands against a drawn point: the marker
// tests read the place the row writes, and markers never join, since the track has no width here.
// metric-plot.test.ts reads the dashed segment off the chart's scene, and the browser walk (`pnpm
// test:browser`) checks it in Chrome under Week on Last 28 days, and each marker and upload line on
// its week's point there (stillstats#280). Nick checks the look at /app. The rows' names are in
// happy-dom's default locale, en-US, as the app's other dates are in the reader's.

import { addDays, type ChannelDay, type Preferences } from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { axisNameOf, periodsOf } from './chart-grouping.ts'
import {
  type FakeApi,
  installFakeApi,
  type RenderedApp,
  renderApp,
  settle,
  withChartGrouping,
} from './fake-api.ts'
import { averageViewDurationOf } from './views-chart.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** `count` days from `from`, each with one engaged view unless `numbers` gives a day its own. */
function daysOf(
  from: string,
  count: number,
  numbers: (day: string) => Partial<ChannelDay> = () => ({}),
): ChannelDay[] {
  return Array.from({ length: count }, (_, i) => {
    const day = addDays(from, i)
    return { day, engagedViews: 1, views: 2, estimatedMinutesWatched: 60, ...numbers(day) }
  })
}

/**
 * The fake API answering `days`, with `release_chart_grouping` set to `grouping`, on by default,
 * whatever the suite's flags.
 */
function groupingApi(days: ChannelDay[], saved: Preferences = {}, grouping = true): FakeApi {
  const api = withChartGrouping(installFakeApi(saved), grouping)
  api.summaryDays = days
  return api
}

/** A paid channel's answer with revenue in dollars over `days`. */
function earningApi(days: ChannelDay[], saved: Preferences = {}): FakeApi {
  const api = groupingApi(days, saved)
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.summaryRevenue = {
    estimatedRevenue: 2,
    estimatedAdRevenue: 1,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 2,
  }
  return api
}

async function render(address = ''): Promise<HTMLElement> {
  rendered = await renderApp(address)
  return rendered.container
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await settle()
}

/** The "Group by" radio group, found by the label it is named by, or null when it is hidden. */
function groupByIn(container: HTMLElement): HTMLElement | null {
  const groups = [...container.querySelectorAll<HTMLElement>('[role="radiogroup"]')]
  return (
    groups.find(
      (group) =>
        document.getElementById(group.getAttribute('aria-labelledby') ?? '')?.textContent ===
        'Group by',
    ) ?? null
  )
}

/** The groupings the control offers, by their names, or null with no control. */
function offersIn(container: HTMLElement): string[] | null {
  const group = groupByIn(container)
  return group
    ? [...group.querySelectorAll('[role="radio"]')].map(({ textContent }) => textContent ?? '')
    : null
}

/** The grouping the control shows checked. */
function checkedIn(container: HTMLElement): string | null {
  return (
    groupByIn(container)?.querySelector('[role="radio"][aria-checked="true"]')?.textContent ?? null
  )
}

async function chooseGrouping(container: HTMLElement, name: string): Promise<void> {
  const radio = [
    ...(groupByIn(container)?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []),
  ].find(({ textContent }) => textContent === name)
  if (!radio) throw new Error(`No grouping named ${name}`)
  await click(radio)
}

function captionIn(container: HTMLElement): string | null {
  return container.querySelector('.numbers-table caption')?.textContent ?? null
}

/**
 * The numbers table's rows, newest first as it sorts by default, each as its text reads, a partial
 * period's "N of M days" included: its name, and its cells by their column's heading.
 */
function rowsIn(container: HTMLElement) {
  const headings = [...container.querySelectorAll('.numbers-table thead th')].map(
    ({ textContent }) => (textContent ?? '').replace(/[↑↓]/g, ''),
  )
  return [...container.querySelectorAll('.numbers-table tbody tr')].map((row) => ({
    name: row.querySelector('th')?.textContent ?? '',
    cells: Object.fromEntries(
      [...row.querySelectorAll('td')].map((cell, index) => [
        headings[index + 1],
        cell.textContent ?? '',
      ]),
    ),
  }))
}

/** Each row's name and engaged views, newest first. */
function engagedViewsByRow(container: HTMLElement): [string, string | undefined][] {
  return rowsIn(container).map(({ name, cells }) => [name, cells['Engaged views']])
}

describe('the groupings the "Group by" control offers', () => {
  const lastDay = '2026-10-04'
  const rangeOf = (count: number) => `from=${addDays(lastDay, 1 - count)}&to=${lastDay}`

  test.each([
    ['Last 7 days', '?window=last7', 7, null],
    ['Last 28 days', '?window=last28', 28, ['Day', 'Week']],
    ['Last 90 days', '?window=last90', 90, ['Day', 'Week', 'Month']],
    ['Last 365 days', '?window=last365', 365, ['Day', 'Week', 'Month', 'Quarter']],
    ['Lifetime, over 180 days', '?window=lifetime', 400, ['Day', 'Week', 'Month', 'Quarter']],
    ['Lifetime, over 50 days', '?window=lifetime', 50, ['Day', 'Week']],
    ['a custom range of 13 days', `?window=custom&${rangeOf(13)}`, 13, null],
    ['a custom range of 14 days', `?window=custom&${rangeOf(14)}`, 14, ['Day', 'Week']],
    ['a custom range of 59 days', `?window=custom&${rangeOf(59)}`, 59, ['Day', 'Week']],
    ['a custom range of 60 days', `?window=custom&${rangeOf(60)}`, 60, ['Day', 'Week', 'Month']],
    ['a custom range of 179 days', `?window=custom&${rangeOf(179)}`, 179, ['Day', 'Week', 'Month']],
    [
      'a custom range of 180 days',
      `?window=custom&${rangeOf(180)}`,
      180,
      ['Day', 'Week', 'Month', 'Quarter'],
    ],
  ])(
    'on %s are those it holds two periods of, hidden when only Day',
    async (_range, address, count, offers) => {
      groupingApi(daysOf(addDays(lastDay, 1 - count), count))
      const container = await render(address)

      expect(offersIn(container)).toEqual(offers)
    },
  )

  test('with the flag off, there is no control and the charts and table stay daily, whatever is saved', async () => {
    groupingApi(daysOf('2026-09-07', 28), { chartGrouping: 'week' }, false)
    const container = await render('?window=last28&group=week')

    expect(offersIn(container)).toBeNull()
    expect(captionIn(container)).toBe('Numbers by day')
    expect(rowsIn(container)).toHaveLength(28)
  })
})

describe('the grouping in force', () => {
  const days = daysOf('2026-07-07', 90)

  test("is the address's over the saved preference", async () => {
    groupingApi(days, { chartGrouping: 'month' })
    const container = await render('?window=last90&group=week')

    expect(checkedIn(container)).toBe('Week')
    expect(captionIn(container)).toBe('Numbers by week')
  })

  test('is the saved preference with none in the address', async () => {
    groupingApi(days, { chartGrouping: 'month' })
    const container = await render('?window=last90')

    expect(checkedIn(container)).toBe('Month')
    expect(captionIn(container)).toBe('Numbers by month')
  })

  test('is Day with neither', async () => {
    groupingApi(days)
    const container = await render('?window=last90')

    expect(checkedIn(container)).toBe('Day')
    expect(captionIn(container)).toBe('Numbers by day')
  })

  test('on a range too short for the saved one, is the largest the range offers, and leaves the preference saved', async () => {
    const api = groupingApi(daysOf('2026-09-07', 28), { chartGrouping: 'quarter' })
    const container = await render('?window=last28')

    expect(checkedIn(container)).toBe('Week')
    expect(captionIn(container)).toBe('Numbers by week')
    expect(api.requests.filter(({ method }) => method === 'PUT')).toEqual([])
    expect(api.preferences.chartGrouping).toBe('quarter')
  })

  test('once chosen, saves the preference and writes the address', async () => {
    const api = groupingApi(days)
    const container = await render('?window=last90')

    await chooseGrouping(container, 'Month')

    expect(checkedIn(container)).toBe('Month')
    expect(api.preferences.chartGrouping).toBe('month')
    expect(rendered?.address()).toBe('?window=last90&group=month')
  })

  // stillstats#336: the OpenPanel product event, sent as a chart mode change sends its own.
  test('once chosen, sends the grouping alone as its product event', async () => {
    groupingApi(days)
    const container = await render('?window=last90')
    vi.mocked(track).mockClear()

    await chooseGrouping(container, 'Month')
    await chooseGrouping(container, 'Week')

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'chart_grouping_changed', grouping: 'month' }],
      [{ name: 'chart_grouping_changed', grouping: 'week' }],
    ])
  })

  test('after "Reset preferences", is Day again on screen, whatever the address and the preference held', async () => {
    vi.stubGlobal('confirm', () => true)
    groupingApi(days, { chartGrouping: 'month' })
    const container = await render('settings?window=last90&group=week')
    await click(
      [...container.querySelectorAll<HTMLButtonElement>('button')].find(
        ({ textContent }) => textContent === 'Reset preferences',
      ) as HTMLButtonElement,
    )

    await act(async () =>
      window.history.pushState(null, '', `/${rendered?.address().replace('settings', '')}`),
    )
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    await settle()

    expect(rendered?.address()).toBe('?window=last90')
    expect(checkedIn(container)).toBe('Day')
    expect(captionIn(container)).toBe('Numbers by day')
  })
})

// stillstats#336: the numbers table's place counts the rows the grouping in force will give, with the
// window's days from the channel's last answer on this page load. happy-dom lays nothing out, so
// this reads the rows the place is sized for. The browser walk measures the place's height in
// Chrome, but each of its loads is a new page with no answer before it, so it never measures a
// place sized by an earlier answer's days; Nick's check at /app in staging, switching windows under
// Week, covers that.
describe("the numbers table's place under a grouping", () => {
  test("ends a calendar window on the channel's last processed day the page has had an answer for", async () => {
    // The fake's summary ends on Sunday 4 October 2026, so its last 28 days are four whole weeks:
    // the heading row, four weeks and the total, where an unknown last day holds five weeks.
    const api = groupingApi(daysOf('2026-09-07', 28))
    const container = await render('?window=last90&group=week')
    const read = api.hold('GET /api/channels/c-1/summary')

    await act(async () => window.history.pushState(null, '', '/?window=last28&group=week'))
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    await settle()
    const rows = container
      .querySelector<HTMLElement>('.placeholders .placeholder-table')
      ?.style.getPropertyValue('--rows')
    await act(async () => read.release())

    expect(rows).toBe('6')
  })

  // stillstats#336 pre-PR review 1 finding 1: a channel younger than its window lands under the
  // groupings its own days offer, so the place holds the rows and the toolbar of the one in force.
  test.each([
    // 148 days, under the 180 Quarter takes: six months.
    ['lifetime', 'quarter', '2026-05-10', 148, { rows: 8, segments: 3 }],
    // 45 days, under the 60 Month takes: seven weeks.
    ['last90', 'month', '2026-08-21', 45, { rows: 9, segments: 2 }],
    // 10 days, under the 14 Week takes: ten days.
    ['last28', 'week', '2026-09-25', 10, { rows: 12, segments: null }],
  ] as const)(
    '%s under %s on a channel created %s holds the place of the grouping its %i days land under, once the page has had an answer',
    async (windowChoice, grouping, creationDay, count, landed) => {
      const api = groupingApi(daysOf(creationDay, count))
      api.clientSettings = {
        ...api.clientSettings,
        flags: { ...api.clientSettings.flags, release_chart_toggles: true },
      }
      api.creationDay = creationDay
      const container = await render('?window=last7')
      const read = api.hold('GET /api/channels/c-1/summary')

      await act(async () =>
        window.history.pushState(null, '', `/?window=${windowChoice}&group=${grouping}`),
      )
      await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
      await settle()
      const placeholders = container.querySelector('.placeholders')
      const held = {
        rows: Number(
          placeholders
            ?.querySelector<HTMLElement>('.placeholder-table')
            ?.style.getPropertyValue('--rows'),
        ),
        segments: segmentsIn(placeholders?.querySelector('.metric-charts-toolbar')),
      }
      await act(async () => read.release())
      await settle()
      const bodyRows = container.querySelectorAll(
        '[data-card-type="numbersTable"] .numbers-table tbody tr',
      ).length

      expect({
        held,
        landed: {
          rows: 1 + Math.min(bodyRows, 10) + 1,
          segments: segmentsIn(
            container.querySelector('section.metric-charts .metric-charts-toolbar'),
          ),
        },
      }).toEqual({ held: landed, landed })
    },
  )
})

describe('a custom range at the edge of the years an address takes, under a grouping', () => {
  // The address takes December 9999, which the API refuses as outside the channel's days. The
  // placeholder draws first, so it has to finish counting the range's periods for the refusal to
  // land and the page to fall back to the last 28 days.
  test.each(['week', 'month', 'quarter'] as const)(
    'under %s, the placeholder draws, the API refuses the range and the page falls back to the last 28 days',
    async (grouping) => {
      const api = groupingApi(daysOf('2026-09-07', 28))
      const refused = { status: 400, body: { error: 'invalid_range' } }
      api.failNext('GET /api/channels/c-1/summary', refused)
      api.failNext('GET /api/channels/c-1/videos', refused)
      await render(`?window=custom&from=9999-12-01&to=9999-12-31&group=${grouping}`)

      expect(rendered?.address()).toBe(`?group=${grouping}`)
    },
  )
})

/** How many groupings a toolbar offers, or null with no toolbar, as under Day alone. */
function segmentsIn(toolbar: Element | null | undefined): number | null {
  return toolbar ? toolbar.querySelectorAll('[data-slot="radio-group-item"]').length : null
}

describe('the numbers table under a grouping', () => {
  test('sums each Monday-to-Sunday week, a partial first and last week saying how many of its days it holds', async () => {
    // Wednesday 2 September to Tuesday 22 September, each day's engaged views its day of the month.
    groupingApi(daysOf('2026-09-02', 21, (day) => ({ engagedViews: Number(day.slice(8)) })))
    const container = await render('?window=lifetime&group=week')

    expect(engagedViewsByRow(container)).toEqual([
      ['Week of Sep 21, 2 of 7 days', '43'],
      ['Week of Sep 14', '119'],
      ['Week of Sep 7', '70'],
      ['Week of Aug 31, 5 of 7 days', '20'],
    ])
  })

  test('sums each calendar month, never scaling a partial one up', async () => {
    // 15 February to 4 October 2026, one engaged view a day.
    groupingApi(daysOf('2026-02-15', 232))
    const container = await render('?window=lifetime&group=month')

    expect(engagedViewsByRow(container)).toEqual([
      ['Oct 2026, 4 of 31 days', '4'],
      ['Sep 2026', '30'],
      ['Aug 2026', '31'],
      ['Jul 2026', '31'],
      ['Jun 2026', '30'],
      ['May 2026', '31'],
      ['Apr 2026', '30'],
      ['Mar 2026', '31'],
      ['Feb 2026, 14 of 28 days', '14'],
    ])
  })

  test('sums each calendar quarter', async () => {
    groupingApi(daysOf('2026-02-15', 232))
    const container = await render('?window=lifetime&group=quarter')

    expect(captionIn(container)).toBe('Numbers by quarter')
    expect(engagedViewsByRow(container)).toEqual([
      ['Q4 2026, 4 of 92 days', '4'],
      ['Q3 2026', '92'],
      ['Q2 2026', '91'],
      ['Q1 2026, 45 of 90 days', '45'],
    ])
  })

  test("works each period's RPM and CTR out from its own sums, never an average of its days'", async () => {
    // Two full weeks from Monday 7 September. In the first, a day of 100 engaged views and $1 and
    // a day of 300 and $1: $5.00 RPM, where the days' RPMs average $6.67. Their impressions, 100 at
    // 10% and 300 at 2%, give 4.0% CTR, where the days' CTRs average 6.0%.
    const firstWeek: Record<string, Partial<ChannelDay>> = {
      '2026-09-07': { engagedViews: 100, estimatedRevenue: 1, impressions: 100, ctr: 0.1 },
      '2026-09-08': { engagedViews: 300, estimatedRevenue: 1, impressions: 300, ctr: 0.02 },
    }
    earningApi(
      daysOf('2026-09-07', 14, (day) => ({
        engagedViews: 0,
        estimatedRevenue: 0,
        estimatedAdRevenue: 0,
        estimatedRedPartnerRevenue: 0,
        impressions: 0,
        ctr: null,
        ...firstWeek[day],
      })),
    )
    const container = await render('?window=last28&group=week')
    const [, first] = rowsIn(container)

    expect(first?.name).toBe('Week of Sep 7')
    expect([first?.cells.RPM, first?.cells.CTR, first?.cells.Impressions]).toEqual([
      '$5.00',
      '4.0%',
      '400',
    ])
  })

  test('counts only the days the stored history holds for impressions and CTR in the period the history starts in, and says how many', async () => {
    // Two full weeks from Monday 7 September; the history starts on Wednesday 9 September.
    groupingApi(
      daysOf('2026-09-07', 14, (day) =>
        day >= '2026-09-09' ? { impressions: 100, ctr: day === '2026-09-09' ? 0.1 : 0 } : {},
      ),
    )
    const container = await render('?window=lifetime&group=week')

    expect(
      rowsIn(container).map(({ name, cells }) => [name, cells.Impressions, cells.CTR]),
    ).toEqual([
      ['Week of Sep 14', '700', '0.0%'],
      ['Week of Sep 7', '500, 5 of 7 days', '2.0%, 5 of 7 days'],
    ])
  })
})

describe('labels under the charts', () => {
  test('uses short dates, Monday for a week, and full month and quarter names', () => {
    const days = daysOf('2026-10-07', 1)
    const labels = (['day', 'week', 'month', 'quarter'] as const).flatMap((grouping) =>
      periodsOf(days, grouping).map((period) => axisNameOf(period, undefined, 'en-GB')),
    )
    expect(labels).toEqual(['7 Oct', '5 Oct', 'Oct 2026', 'Q4 2026'])
  })

  test('switches from compact calendar dates to day numbers in a window after publish', () => {
    const days = daysOf('2026-10-09', 2)
    const labels = (range: ChannelDay[]) =>
      periodsOf(range, 'day').map((period) => axisNameOf(period, undefined, 'en-US'))
    expect(labels(days)).toEqual(['Oct 9', 'Oct 10'])
    expect(labels(days.map((day, i) => ({ ...day, dayAfterPublish: i + 1 })))).toEqual([
      'Day 1',
      'Day 2',
    ])
  })
})

describe('the charts under a grouping', () => {
  /** The engaged views chart's slider at its last point: its value text and what it announces. */
  async function lastPointOf(container: HTMLElement) {
    const plot = container.querySelector<HTMLElement>('.metric-chart .chart-plot')
    if (!plot) throw new Error('No metric chart plot')
    await act(async () => plot.focus())
    await act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    })
    return {
      title: plot.getAttribute('aria-valuetext'),
      values: container.querySelector('.metric-chart p.visually-hidden[aria-live="polite"] > span')
        ?.textContent,
    }
  }

  // Pinned to release_chart_toggles off, where the engaged views chart reads its views line beside
  // it. The grouped sums outlive the flag: when #297 removes it, keep this test, drop the pin and
  // the ", Views ..." part of the expected values.
  test('in running total mode, each point is the running total at its period’s end, and a partial one says how many days it holds', async () => {
    // Wednesday 2 September to Tuesday 22 September, each day's engaged views its day of the month.
    const api = groupingApi(
      daysOf('2026-09-02', 21, (day) => ({ engagedViews: Number(day.slice(8)) })),
    )
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }
    const container = await render('?window=lifetime&group=week&chart=aggregate')

    expect(await lastPointOf(container)).toEqual({
      title: 'Week of Sep 21',
      values: 'Engaged views 252, Views 42, 2 of 7 days',
    })
  })

  // stillstats#336: Monday 22 December 2025 to Sunday 11 January 2026, three weeks across two
  // calendar years, in happy-dom's en-US.
  test('across two calendar years, a point names its week with its year', async () => {
    groupingApi(daysOf('2025-12-22', 21))
    const container = await render('?window=lifetime&group=week&chart=daily')

    expect((await lastPointOf(container)).title).toBe('Week of Jan 5, 2026')
  })

  // stillstats#336, Nick on 2026-12-10: the axis's labels are read together, so a label carries
  // its year only where the year changes from the label before it, and the first one none. Monday
  // 22 December 2025 to Sunday 11 January 2026.
  test('the x axis under Week across two calendar years gives the year to the label after the change alone', async () => {
    groupingApi(daysOf('2025-12-22', 21))
    const container = await render('?window=lifetime&group=week&chart=daily')

    const axes = container.querySelectorAll('.metric-chart + .metric-charts-axis')
    expect(axes.length).toBeGreaterThan(0)
    expect(axes).toHaveLength(container.querySelectorAll('.metric-chart').length)
    for (const axis of axes) {
      expect([...axis.querySelectorAll('span')].map((label) => label.textContent)).toEqual([
        'Dec 22',
        'Jan 5, 2026',
      ])
    }
  })

  // Pinned to release_chart_toggles off, where the engaged views chart reads its views line beside
  // it. The grouped sums outlive the flag: when #297 removes it, keep this test, drop the pin and
  // the ", Views ..." part of the expected values.
  test('daily, each point is its period’s own sum', async () => {
    const api = groupingApi(
      daysOf('2026-09-02', 21, (day) => ({ engagedViews: Number(day.slice(8)) })),
    )
    api.clientSettings = {
      ...api.clientSettings,
      flags: { ...api.clientSettings.flags, release_chart_toggles: false },
    }
    const container = await render('?window=lifetime&group=week&chart=daily')

    expect(await lastPointOf(container)).toEqual({
      title: 'Week of Sep 21',
      values: 'Engaged views 43, Views 4, 2 of 7 days',
    })
  })
})

// stillstats#294: a period's subscribers gained and net subscribers are the sums of its days.
describe("a period's subscribers", () => {
  test('are the sums of its days, a losing day taking the net down, and absent when its days carry none', () => {
    // Monday 7 September to Wednesday 9 September, one week.
    const subscribers = [
      { subscribersGained: 12, netSubscribers: 10 },
      { subscribersGained: 3, netSubscribers: -5 },
      { subscribersGained: 4, netSubscribers: 3 },
    ]
    const days = daysOf('2026-09-07', 3).map((day, i) => ({ ...day, ...subscribers[i] }))

    expect(
      periodsOf(days, 'week').map(({ point }) =>
        'subscribersGained' in point ? [point.subscribersGained, point.netSubscribers] : null,
      ),
    ).toEqual([[19, 8]])
    // Days that carry none give a period none.
    const [period] = periodsOf(daysOf('2026-09-07', 3), 'week')

    expect(period?.point).not.toHaveProperty('subscribersGained')
    expect(period?.point).not.toHaveProperty('netSubscribers')
  })
})

// stillstats#391: a period's average view duration is its own minutes watched over its own views,
// never an average of its days' figures (ADR 0013).
describe("a period's average view duration", () => {
  test('is its minutes watched over its views, in seconds, 0 with no views, and absent when a day carries none', () => {
    // Monday 7 September to Wednesday 9 September: 60 minutes over 30 views, 10 over 0, and 20 over
    // 10. Their own figures average 80 seconds; 90 minutes over 40 views is 135.
    const timed = [
      { estimatedMinutesWatched: 60, views: 30, averageViewDuration: 120 },
      { estimatedMinutesWatched: 10, views: 0, averageViewDuration: 0 },
      { estimatedMinutesWatched: 20, views: 10, averageViewDuration: 120 },
    ]
    const days = daysOf('2026-09-07', 3).map((day, i) => ({ ...day, ...timed[i] }))
    const unviewed = days.map((day) => ({ ...day, views: 0 }))
    const [first, , third] = days
    if (!first || !third) throw new Error('three days')
    const { averageViewDuration: _, ...older } = third

    expect(periodsOf(days, 'week').map(({ point }) => averageViewDurationOf(point))).toEqual([135])
    expect(periodsOf(unviewed, 'week').map(({ point }) => averageViewDurationOf(point))).toEqual([
      0,
    ])
    expect(
      periodsOf([first, older], 'week').map(({ point }) => averageViewDurationOf(point)),
    ).toEqual([null])
  })
})

describe('the upload markers under a grouping (stillstats#280)', () => {
  /** The markers of the row under the axis, the fieldset "Uploads". */
  function markersIn(container: HTMLElement): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>('fieldset.upload-markers .upload-marker')]
  }

  test('under Week, two uploads in one week share one tile, whose card lists both newest first, each dated by its own publish day', async () => {
    // Monday 7 September to Sunday 4 October: four whole weeks, the uploads both in the second.
    const api = groupingApi(daysOf('2026-09-07', 28))
    api.summaryUploads = [
      { id: 'video-2', title: 'A Short', publishDay: '2026-09-17', format: 'short' },
      { id: 'video-1', title: 'A video', publishDay: '2026-09-15', format: 'video' },
    ]
    const container = await render('?window=last28&group=week')
    const markers = markersIn(container)

    expect(markers.map((marker) => marker.getAttribute('aria-label'))).toEqual(['2 uploads'])
    const [tile] = markers
    if (!tile) throw new Error('No tile')
    await click(tile)

    expect(
      [...document.querySelectorAll('.upload-marker-row')].map(({ textContent }) => textContent),
    ).toEqual(['Short: A ShortSep 17, 2026', 'Video: A videoSep 15, 2026'])
  })

  test("under Month, the marker and every plot's upload line sit at the upload's month's point", async () => {
    // 1 August to 31 October: three whole months, the upload in the second, the middle point.
    const api = groupingApi(daysOf('2026-08-01', 92))
    api.summaryUploads = [
      { id: 'video-1', title: 'A video', publishDay: '2026-09-30', format: 'video' },
    ]
    const container = await render('?window=lifetime&group=month')

    expect(markersIn(container).map((marker) => marker.style.left)).toEqual(['50%'])
    const lines = [...container.querySelectorAll<HTMLElement>('.metric-chart .upload-day-line')]
    expect(lines.length).toBe(container.querySelectorAll('.metric-chart').length)
    expect(new Set(lines.map((line) => line.style.left))).toEqual(new Set(['50%']))
  })
})
