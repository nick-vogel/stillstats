// @vitest-environment happy-dom
// Limits: these tests render App in happy-dom against a fake API (`fake-api.ts`), whose summary
// answers engaged views 1,200, views 1,500, 738 minutes watched (12.3 watch hours), 46 subscribers
// gained and, as set here, $5.48 of revenue, and the earlier range each test sets. happy-dom lays
// nothing out and evaluates no stylesheet, so no test here sees that the change line is plain text
// with no colour or emphasis, where it sits, or that it holds one line: the browser walk and Nick's
// check of the summary at 1440x900 and 375px with the flags on in staging cover those.

import {
  appliedCopyOf,
  type ChannelSummaryEarlier,
  type EarlierTotals,
} from '@creator-analytics/api-types'
import { act } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { track } from './analytics.ts'
import { dateRangeLabel } from './controls-bar.ts'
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
import { videosLinkText } from './sidebar.ts'
import { windowOptions } from './windows.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

const cardFlag = { release_card_comparison: true }

/** The Last 28 days' earlier range. */
const previous28 = { from: '2026-08-10', to: '2026-09-06' }

/**
 * A creator with revenue consent whose channel earned $5.48 over the range, with these flags in the
 * client settings and this earlier range in the summary's answer.
 */
function comparingApi(
  earlier: ChannelSummaryEarlier | undefined,
  flags: Record<string, boolean> = cardFlag,
): FakeApi {
  const api = installFakeApi(everythingSaved)
  api.clientSettings = { ...api.clientSettings, flags }
  api.channels = api.channels.map((channel) => ({
    ...channel,
    revenueConsentedAt: '2026-10-01T00:00:00.000Z',
  }))
  api.summaryDays = [
    {
      day: '2026-10-04',
      engagedViews: 1200,
      views: 1500,
      estimatedMinutesWatched: 738,
      estimatedRevenue: 5.48,
      estimatedAdRevenue: 4,
      estimatedRedPartnerRevenue: 0,
    },
  ]
  api.summaryRevenue = {
    estimatedRevenue: 5.48,
    estimatedAdRevenue: 4,
    estimatedRedPartnerRevenue: 0,
    currency: 'USD',
    noFormatRevenue: 0,
    everyFormatRevenue: 5.48,
  }
  if (earlier) api.summaryEarlier = earlier
  return api
}

/** Earlier totals in USD: engaged views, views, minutes watched, subscribers gained, revenue. */
function totalsOf(
  engagedViews: number,
  views: number,
  estimatedMinutesWatched: number,
  subscribersGained: number,
  estimatedRevenue: number,
): EarlierTotals {
  return {
    engagedViews,
    views,
    estimatedMinutesWatched,
    subscribersGained,
    averageViewDuration: 200,
    revenue: { estimatedRevenue, currency: 'USD' },
  }
}

type Line = { shown: string; spoken: string }

/**
 * Each card on the summary grid by its type, with its change line, what it shows and what a screen
 * reader reads in its place, or null with none. An empty line shows and reads nothing.
 */
async function changeLinesIn(address = '?window=last28'): Promise<Record<string, Line | null>> {
  rendered = await renderApp(address)
  return linesOnView()
}

/** Each card's change line on the app already rendered, as `changeLinesIn` reads it. */
function linesOnView(): Record<string, Line | null> {
  if (!rendered) throw new Error('No app rendered')
  const children = rendered.container.querySelectorAll<HTMLElement>(
    '.summary-grid > [data-card-type]',
  )
  return Object.fromEntries(
    [...children].map((child) => {
      const line = child.querySelector<HTMLElement>('.card-change')
      if (!line) return [child.dataset.cardType, null]
      const spoken = line.cloneNode(true) as HTMLElement
      for (const hidden of spoken.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
      return [
        child.dataset.cardType,
        {
          shown: line.querySelector('[aria-hidden="true"]')?.textContent ?? '',
          spoken: line.getAttribute('aria-hidden') === 'true' ? '' : (spoken.textContent ?? ''),
        },
      ]
    }),
  )
}

/** The five comparing cards' lines, in the layout's order. */
function comparingLines(lines: Record<string, Line | null>) {
  const { engagedViews, watchTime, revenue, views, subscribersGained } = lines
  return { engagedViews, watchTime, revenue, views, subscribersGained }
}

/**
 * Every comparing card's line when its figure has not changed: a zero in the card's own unit
 * (stillstats#336, Nick on 2026-12-10).
 */
const noChange = Object.fromEntries(
  (
    [
      ['engagedViews', '0 (0.0%)'],
      ['watchTime', '0.0 (0.0%)'],
      ['revenue', '$0.00 (0.0%)'],
      ['views', '0 (0.0%)'],
      ['subscribersGained', '0 (0.0%)'],
    ] as const
  ).map(([type, shown]) => [type, { shown, spoken: 'No change from the previous 28 days' }]),
)

describe("the five comparing cards' change against the earlier range (stillstats#248)", () => {
  test.for([
    {
      case: 'a rise',
      totals: totalsOf(1000, 1200, 600, 40, 5),
      lines: {
        engagedViews: {
          shown: '+200 (+20.0%)',
          spoken: 'Up 20.0%, 200 more than the previous 28 days',
        },
        watchTime: {
          shown: '+2.3 (+23.0%)',
          spoken: 'Up 23.0%, 2.3 more than the previous 28 days',
        },
        revenue: {
          shown: '+$0.48 (+9.6%)',
          spoken: 'Up 9.6%, $0.48 more than the previous 28 days',
        },
        views: { shown: '+300 (+25.0%)', spoken: 'Up 25.0%, 300 more than the previous 28 days' },
        subscribersGained: {
          shown: '+6 (+15.0%)',
          spoken: 'Up 15.0%, 6 more than the previous 28 days',
        },
      },
    },
    {
      case: 'a fall, a count by fewer and money or time by less, with a true minus sign',
      totals: totalsOf(1250, 1600, 780, 50, 6),
      lines: {
        engagedViews: {
          shown: '−50 (−4.0%)',
          spoken: 'Down 4.0%, 50 fewer than the previous 28 days',
        },
        watchTime: {
          shown: '−0.7 (−5.4%)',
          spoken: 'Down 5.4%, 0.7 less than the previous 28 days',
        },
        revenue: {
          shown: '−$0.52 (−8.7%)',
          spoken: 'Down 8.7%, $0.52 less than the previous 28 days',
        },
        views: {
          shown: '−100 (−6.3%)',
          spoken: 'Down 6.3%, 100 fewer than the previous 28 days',
        },
        subscribersGained: {
          shown: '−4 (−8.0%)',
          spoken: 'Down 8.0%, 4 fewer than the previous 28 days',
        },
      },
    },
    {
      case: 'no change, a zero in the card’s own unit',
      totals: totalsOf(1200, 1500, 738, 46, 5.48),
      lines: noChange,
    },
    {
      // stillstats#336: 736 minutes against 738 is 0.03 hours, and $5.476 against $5.48 under a
      // cent, so neither card can write the difference.
      case: 'a difference below the card’s unit, which reads as no change, never a signed zero',
      totals: totalsOf(1200, 1500, 736, 46, 5.476),
      lines: noChange,
    },
    {
      case: 'a zero base, with an en dash in the percent',
      totals: totalsOf(0, 0, 0, 0, 0),
      lines: {
        engagedViews: {
          shown: '+1,200 (–)',
          spoken: '1,200 more than the previous 28 days, which had none',
        },
        watchTime: {
          shown: '+12.3 (–)',
          spoken: '12.3 more than the previous 28 days, which had none',
        },
        revenue: {
          shown: '+$5.48 (–)',
          spoken: '$5.48 more than the previous 28 days, which had none',
        },
        views: {
          shown: '+1,500 (–)',
          spoken: '1,500 more than the previous 28 days, which had none',
        },
        subscribersGained: {
          shown: '+46 (–)',
          spoken: '46 more than the previous 28 days, which had none',
        },
      },
    },
  ])(
    '$case reads as the approved text, and in words to a screen reader',
    async ({ totals, lines }) => {
      comparingApi({ ...previous28, totals })

      expect(comparingLines(await changeLinesIn())).toEqual(lines)
    },
  )

  test.for([
    {
      case: 'a channel newer than the earlier range',
      refusal: 'too_new',
      line: { shown: 'Too new', spoken: 'Channel is newer than the previous 28 days' },
    },
    {
      case: 'a refused earlier read',
      refusal: 'google_failed',
      line: { shown: 'Unavailable', spoken: 'Previous 28 days unavailable' },
    },
    {
      case: 'an earlier read refused for the quota',
      refusal: 'quota_reserved',
      line: { shown: 'Unavailable', spoken: 'Previous 28 days unavailable' },
    },
  ] as const)(
    'for $case, each card shows its short form in its change line, and a screen reader reads the whole sentence',
    async ({ refusal, line }) => {
      comparingApi({ ...previous28, refusal })

      expect(comparingLines(await changeLinesIn())).toEqual({
        engagedViews: line,
        watchTime: line,
        revenue: line,
        views: line,
        subscribersGained: line,
      })
    },
  )

  test.for([
    {
      refusal: 'too_new',
      line: { shown: 'Too new', spoken: 'Channel is newer than the previous day' },
    },
    {
      refusal: 'google_failed',
      line: { shown: 'Unavailable', spoken: 'Previous day unavailable' },
    },
  ] as const)(
    'an earlier range of one day is "the previous day" to a screen reader: $line.spoken',
    async ({ refusal, line }) => {
      comparingApi({ from: '2026-10-03', to: '2026-10-03', refusal })

      expect((await changeLinesIn()).engagedViews).toEqual(line)
    },
  )

  test('an earlier range of one day reads "the previous day" in words too', async () => {
    comparingApi({ from: '2026-10-03', to: '2026-10-03', totals: totalsOf(1000, 0, 0, 0, 0) })

    expect((await changeLinesIn()).engagedViews).toEqual({
      shown: '+200 (+20.0%)',
      spoken: 'Up 20.0%, 200 more than the previous day',
    })
  })

  test('the Subscribers card and "Get more views" show no change while the comparing cards do', async () => {
    comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })

    const lines = await changeLinesIn()

    expect([lines.subscribers, lines.getMoreViews]).toEqual([null, null])
    expect(lines.engagedViews).not.toBeNull()
  })

  test.for([
    ['without revenue consent', 'consent_missing'],
    ['outside the YouTube Partner Program', 'not_monetized'],
  ] as const)(
    'a revenue card %s shows no figure, so its change line is empty, while the others compare',
    async ([_case, refusal]) => {
      const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
      api.summaryRevenue = { refusal }

      const lines = await changeLinesIn()

      expect(lines.revenue).toEqual({ shown: '', spoken: '' })
      expect(lines.engagedViews?.shown).toBe('+200 (+20.0%)')
    },
  )

  test('an earlier revenue refused on its own reads as unavailable on the revenue card alone', async () => {
    comparingApi({
      ...previous28,
      totals: { ...totalsOf(1000, 1200, 600, 40, 5), revenue: { refusal: 'not_monetized' } },
    })

    const lines = await changeLinesIn()

    expect([lines.revenue, lines.views?.shown]).toEqual([
      { shown: 'Unavailable', spoken: 'Previous 28 days unavailable' },
      '+300 (+25.0%)',
    ])
  })

  test('with release_card_comparison off, no card shows a change, whatever the answer holds', async () => {
    comparingApi(
      { ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) },
      { release_card_comparison: false },
    )

    const lines = await changeLinesIn()

    expect(Object.keys(lines).length).toBeGreaterThan(0)
    expect(Object.values(lines).every((line) => line === null)).toBe(true)
  })
})

/**
 * A paid channel's summary, with its history's 12,350 impressions at a CTR of 5.2% on its one day,
 * an average view duration of 3:32, and this earlier range.
 */
function paidComparingApi(earlier: ChannelSummaryEarlier): FakeApi {
  const api = comparingApi(earlier)
  api.summaryDays = api.summaryDays.map((day) => ({ ...day, impressions: 12350, ctr: 0.052 }))
  api.summaryHistory = {
    impressions: 12350,
    ctr: 0.052,
    firstDay: '2026-01-01',
    newestDay: '2026-10-04',
  }
  return api
}

/**
 * Earlier totals with these impressions and CTR from the stored history, or its reason for none,
 * and this average view duration over this many views.
 */
function ratioTotalsOf(
  history: EarlierTotals['history'],
  averageViewDuration: number,
  views = 1400,
): EarlierTotals {
  return {
    ...totalsOf(1000, views, 600, 40, 5),
    averageViewDuration,
    ...(history ? { history } : {}),
  }
}

/** A line that shows and reads the same text, or, with '', an empty line. */
const same = (text: string): Line => ({ shown: text, spoken: text })

/** The three cards' lines this ticket adds. */
function ratioLines(lines: Record<string, Line | null>) {
  const { impressions, ctr, averageViewDuration } = lines
  return { impressions, ctr, averageViewDuration }
}

describe("the impressions, CTR and average view duration cards' change (stillstats#278)", () => {
  test.for([
    {
      case: 'a rise',
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
      lines: {
        impressions: {
          shown: '+1,204 (+10.8%)',
          spoken: 'Up 10.8%, 1,204 more than the previous 28 days',
        },
        ctr: { shown: '+1.0 pt', spoken: 'Up 1.0 point on the previous 28 days' },
        averageViewDuration: {
          shown: '+0:12',
          spoken: '12 seconds longer than the previous 28 days',
        },
      },
    },
    {
      case: 'a fall',
      totals: ratioTotalsOf({ impressions: 13554, ctr: 0.062 }, 224),
      lines: {
        impressions: {
          shown: '−1,204 (−8.9%)',
          spoken: 'Down 8.9%, 1,204 fewer than the previous 28 days',
        },
        ctr: { shown: '−1.0 pt', spoken: 'Down 1.0 point on the previous 28 days' },
        averageViewDuration: {
          shown: '−0:12',
          spoken: '12 seconds shorter than the previous 28 days',
        },
      },
    },
    {
      case: 'no change',
      totals: ratioTotalsOf({ impressions: 12350, ctr: 0.052 }, 212),
      lines: {
        impressions: { shown: '0 (0.0%)', spoken: 'No change from the previous 28 days' },
        ctr: { shown: '0.0 pt', spoken: 'No change from the previous 28 days' },
        averageViewDuration: { shown: '0:00', spoken: 'No change from the previous 28 days' },
      },
    },
    {
      case: 'a difference under the unit each card writes, CTR in tenths of a point and time in seconds',
      totals: ratioTotalsOf({ impressions: 12350, ctr: 0.0521 }, 211.6),
      lines: {
        impressions: { shown: '0 (0.0%)', spoken: 'No change from the previous 28 days' },
        ctr: { shown: '0.0 pt', spoken: 'No change from the previous 28 days' },
        averageViewDuration: { shown: '0:00', spoken: 'No change from the previous 28 days' },
      },
    },
    {
      case: 'a larger difference, in points and in seconds past a minute',
      totals: ratioTotalsOf({ impressions: 12350, ctr: 0.027 }, 140),
      lines: {
        impressions: { shown: '0 (0.0%)', spoken: 'No change from the previous 28 days' },
        ctr: { shown: '+2.5 pt', spoken: 'Up 2.5 points on the previous 28 days' },
        averageViewDuration: {
          shown: '+1:12',
          spoken: '72 seconds longer than the previous 28 days',
        },
      },
    },
  ])(
    'for $case, impressions read as a sum card, CTR in points and average view duration in time, with no percent on either',
    async ({ totals, lines }) => {
      paidComparingApi({ ...previous28, totals })

      expect(ratioLines(await changeLinesIn())).toEqual(lines)
    },
  )

  test('with no earlier figure, no impressions and no views, CTR and average view duration show a dash, and impressions a dash for the percent', async () => {
    paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 0, ctr: null }, 0, 0),
    })

    expect(ratioLines(await changeLinesIn())).toEqual({
      impressions: {
        shown: '+12,350 (–)',
        spoken: '12,350 more than the previous 28 days, which had none',
      },
      ctr: { shown: '–', spoken: 'No figure for the previous 28 days' },
      averageViewDuration: { shown: '–', spoken: 'No figure for the previous 28 days' },
    })
  })

  test('with no earlier figure over a one-day range, the dash reads "the previous day"', async () => {
    paidComparingApi({
      from: '2026-10-03',
      to: '2026-10-03',
      totals: ratioTotalsOf({ impressions: 0, ctr: null }, 0, 0),
    })

    expect((await changeLinesIn()).averageViewDuration).toEqual({
      shown: '–',
      spoken: 'No figure for the previous day',
    })
  })

  test('with the earlier range\'s stored history unread, impressions and CTR show "Unavailable" and read the whole sentence, and average view duration compares', async () => {
    paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ refusal: 'history_failed' }, 200),
    })
    const unavailable = { shown: 'Unavailable', spoken: 'Previous 28 days unavailable' }

    expect(ratioLines(await changeLinesIn())).toEqual({
      impressions: unavailable,
      ctr: unavailable,
      averageViewDuration: {
        shown: '+0:12',
        spoken: '12 seconds longer than the previous 28 days',
      },
    })
  })

  test('with a history that does not hold the earlier range, impressions and CTR show the short form "No history" and read the whole sentence, and average view duration compares', async () => {
    paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ refusal: 'history_not_held' }, 200),
    })
    const noHistory = { shown: 'No history', spoken: 'No stored history for the previous 28 days' }

    expect(ratioLines(await changeLinesIn())).toEqual({
      impressions: noHistory,
      ctr: noHistory,
      averageViewDuration: {
        shown: '+0:12',
        spoken: '12 seconds longer than the previous 28 days',
      },
    })
  })

  test.for([
    { refusal: 'too_new', shown: 'Too new', spoken: 'Channel is newer than the previous 28 days' },
    { refusal: 'google_failed', shown: 'Unavailable', spoken: 'Previous 28 days unavailable' },
  ] as const)(
    'for a $refusal earlier read, the three cards say so as the sum cards do',
    async ({ refusal, shown, spoken }) => {
      paidComparingApi({ ...previous28, refusal })

      expect(ratioLines(await changeLinesIn())).toEqual({
        impressions: { shown, spoken },
        ctr: { shown, spoken },
        averageViewDuration: { shown, spoken },
      })
    },
  )

  test("a free channel's impressions and CTR cards, which say no history is stored, keep their change line empty", async () => {
    comparingApi({ ...previous28, totals: ratioTotalsOf(undefined, 200) })

    expect(ratioLines(await changeLinesIn())).toEqual({
      impressions: same(''),
      ctr: same(''),
      averageViewDuration: {
        shown: '+0:12',
        spoken: '12 seconds longer than the previous 28 days',
      },
    })
  })

  test('a CTR card with no impressions in the range, a sentence in place of a rate, keeps its change line empty', async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    api.summaryDays = api.summaryDays.map((day) => ({ ...day, impressions: 0, ctr: null }))
    api.summaryHistory = {
      impressions: 0,
      ctr: null,
      firstDay: '2026-01-01',
      newestDay: '2026-10-04',
    }

    expect((await changeLinesIn()).ctr).toEqual(same(''))
  })

  test('a range the history holds with a gap, against an earlier range it holds whole, keeps the impressions and CTR lines empty, as no change is worked out from part of a range', async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    const [day] = api.summaryDays
    if (!day) throw new Error('The fake summary has no day')
    api.summaryDays = [
      { ...day, day: '2026-10-02' },
      { day: '2026-10-03', engagedViews: 0, views: 0, estimatedMinutesWatched: 0 },
      day,
    ]

    const lines = await changeLinesIn()

    expect([lines.impressions, lines.ctr]).toEqual([same(''), same('')])
  })

  test('a range whose last days the history has not delivered yet compares impressions and CTR, which the API counts over the same days of the earlier range', async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    const [day] = api.summaryDays
    if (!day) throw new Error('The fake summary has no day')
    api.summaryDays = [
      { ...day, day: '2026-10-03' },
      { day: '2026-10-04', engagedViews: 0, views: 0, estimatedMinutesWatched: 0 },
    ]
    api.summaryHistory = {
      impressions: 12350,
      ctr: 0.052,
      firstDay: '2026-01-01',
      newestDay: '2026-10-03',
    }

    const lines = await changeLinesIn()

    expect([lines.impressions?.shown, lines.ctr?.shown]).toEqual(['+1,204 (+10.8%)', '+1.0 pt'])
  })

  test('impressions and CTR compared over the days the history has delivered say on each card how many of the range they count', async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    const [day] = api.summaryDays
    if (!day) throw new Error('The fake summary has no day')
    api.summaryDays = [
      { ...day, day: '2026-10-03' },
      { day: '2026-10-04', engagedViews: 0, views: 0, estimatedMinutesWatched: 0 },
    ]
    api.summaryHistory = {
      impressions: 12350,
      ctr: 0.052,
      firstDay: '2026-01-01',
      newestDay: '2026-10-03',
    }

    rendered = await renderApp('?window=last28')
    const { container } = rendered
    const countOf = (type: string) =>
      container
        .querySelector(`[data-card-type="${type}"] .card-detail:not(.card-change)`)
        ?.textContent?.trim()

    expect([countOf('impressions'), countOf('ctr')]).toEqual(['1 of 2 days', '1 of 2 days'])
  })

  test('a range whose last days the history lacks while it holds a later day, a gap and not a lag, keeps the impressions and CTR lines empty against an earlier range it holds', async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    const [day] = api.summaryDays
    if (!day) throw new Error('The fake summary has no day')
    api.summaryDays = [
      { ...day, day: '2026-10-03' },
      { day: '2026-10-04', engagedViews: 0, views: 0, estimatedMinutesWatched: 0 },
    ]
    api.summaryHistory = {
      impressions: 12350,
      ctr: 0.052,
      firstDay: '2026-01-01',
      newestDay: '2026-10-05',
    }

    const lines = await changeLinesIn()

    expect([lines.impressions, lines.ctr]).toEqual([same(''), same('')])
  })

  test('a range the history holds every day of compares impressions and CTR, whatever later days it holds', async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    api.summaryHistory = {
      impressions: 12350,
      ctr: 0.052,
      firstDay: '2026-01-01',
      newestDay: '2026-12-07',
    }

    const lines = await changeLinesIn()

    expect([lines.impressions?.shown, lines.ctr?.shown]).toEqual(['+1,204 (+10.8%)', '+1.0 pt'])
  })

  test("an ended channel's range whose last days its history lacks keeps the impressions and CTR lines empty, as its history delivers no more days", async () => {
    const api = paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ impressions: 11146, ctr: 0.042 }, 200),
    })
    const [day] = api.summaryDays
    if (!day) throw new Error('The fake summary has no day')
    api.summaryDays = [
      { ...day, day: '2026-10-03' },
      { day: '2026-10-04', engagedViews: 0, views: 0, estimatedMinutesWatched: 0 },
    ]
    api.summaryHistory = {
      impressions: 12350,
      ctr: 0.052,
      firstDay: '2026-01-01',
      newestDay: '2026-10-03',
      purgeDate: '2026-11-06',
    }

    const lines = await changeLinesIn()

    expect([lines.impressions, lines.ctr]).toEqual([same(''), same('')])
  })
})

// stillstats#277: the change line's place. happy-dom lays nothing out, so no test here sees the
// place itself, that the placeholder holds it, or that the line takes one line at a card's width:
// the browser walk measures those in Chrome, and Nick's check of the summary at 1440x900 and 375px
// with the flags on in staging covers what the sample channel's figures do not.
describe("the change line's place and its text at a card's width (stillstats#277)", () => {
  /** A creator on Everything with each card of `types` at `width` columns. */
  function everythingWith(types: string[], width: number) {
    const layout = appliedCopyOf('everything')
    return {
      ...everythingSaved,
      layout: {
        ...layout,
        cards: layout.cards.map((card) => (types.includes(card.type) ? { ...card, width } : card)),
      },
    }
  }

  test('a card 3 columns wide shows the percent alone where the number and the percent do not both fit, and a screen reader reads the whole change', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = everythingWith(['engagedViews', 'revenue'], 3)

    const { engagedViews, revenue } = await changeLinesIn()

    expect({ engagedViews, revenue }).toEqual({
      engagedViews: { shown: '(+20.0%)', spoken: 'Up 20.0%, 200 more than the previous 28 days' },
      revenue: { shown: '(+9.6%)', spoken: 'Up 9.6%, $0.48 more than the previous 28 days' },
    })
  })

  test('from 100% up the percent has no decimal place, in the line and to a screen reader, and below 100% it keeps one', async () => {
    comparingApi({ ...previous28, totals: totalsOf(600, 1200, 370, 40, 2.7402) })

    const { engagedViews, watchTime, revenue } = await changeLinesIn()

    expect({ engagedViews, watchTime, revenue }).toEqual({
      engagedViews: {
        shown: '+600 (+100%)',
        spoken: 'Up 100%, 600 more than the previous 28 days',
      },
      watchTime: { shown: '+6.1 (+99.5%)', spoken: 'Up 99.5%, 6.1 more than the previous 28 days' },
      // 99.98%, which one decimal place would write as 100.0%.
      revenue: { shown: '+$2.74 (+100%)', spoken: 'Up 100%, $2.74 more than the previous 28 days' },
    })
  })

  test('a rise of more than 10,000% shows whole as the percent alone on a card 3 columns wide', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1, 600, 40, 5) })
    api.preferences = everythingWith(['views'], 3)

    expect((await changeLinesIn()).views?.shown).toBe('(+149,900%)')
  })

  test('a zero base at a width where both do not fit shows the en dash alone in its brackets', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(0, 0, 0, 0, 0) })
    api.summaryRevenue = {
      estimatedRevenue: 12_345.67,
      estimatedAdRevenue: 4,
      estimatedRedPartnerRevenue: 0,
      currency: 'USD',
      noFormatRevenue: 0,
      everyFormatRevenue: 12_345.67,
    }
    api.preferences = everythingWith(['revenue'], 3)

    expect((await changeLinesIn()).revenue).toEqual({
      shown: '(–)',
      spoken: '$12,345.67 more than the previous 28 days, which had none',
    })
  })

  test.for([
    ['with the compareToEarlierRange preference off', '?window=last28', false],
    ['on Lifetime', '?window=lifetime', true],
  ] as const)(
    '%s no card shows a change, even when the answer carries an earlier range',
    async ([_case, address, compare]) => {
      const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
      api.preferences = { ...api.preferences, compareToEarlierRange: compare }

      const lines = await changeLinesIn(address)

      expect(Object.keys(lines).length).toBeGreaterThan(0)
      expect(Object.values(lines).every((line) => line === null)).toBe(true)
    },
  )
})

describe('the switch in the controls bar that turns the change on and off (stillstats#279)', () => {
  const summaryRead = `GET /api/channels/${fakeChannel.id}/summary`

  /** The switch in the controls bar, or null with none. */
  function changeSwitch(): HTMLInputElement | null {
    return (
      rendered?.container.querySelector<HTMLInputElement>('.controls-bar input[role="switch"]') ??
      null
    )
  }

  function changeSwitchName(): string | null {
    return changeSwitch()?.closest('label')?.textContent ?? null
  }

  async function press(element: HTMLElement): Promise<void> {
    await act(async () => element.click())
    await settle()
  }

  function summaryReadsOf(api: FakeApi): number {
    return api.requests.filter(({ method, path }) => `${method} ${path}` === summaryRead).length
  }

  /** Picks a window in the controls bar's Date range control (select or picker). */
  async function chooseWindow(value: string): Promise<void> {
    const trigger = rendered?.container.querySelector<HTMLButtonElement>(
      '.controls-bar button[aria-label^="Date range,"]',
    )
    if (trigger) {
      await act(async () => trigger.click())
      await settle()
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
      if (!dialog) throw new Error('No Date range picker dialog')
      const label = windowOptions.find((option) => option.value === value)?.label
      if (!label) throw new Error(`Unknown window ${value}`)
      if (value.startsWith('first') && !dialog.textContent?.includes('Day one is the day')) {
        const afterPublish = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
          (button) =>
            button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() ===
            'After publish',
        )
        if (!afterPublish) throw new Error('No After publish action')
        await act(async () => afterPublish.click())
        await settle()
      }
      const row = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) =>
          button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() === label,
      )
      if (!row) throw new Error(`No picker row ${label}`)
      await act(async () => row.click())
      await settle()
      return
    }
    const select = [...(rendered?.container.querySelectorAll('label') ?? [])]
      .find((label) => label.firstChild?.textContent === dateRangeLabel)
      ?.querySelector('select')
    if (!select) throw new Error(`No ${dateRangeLabel} select`)
    await act(async () => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
  }

  function savesOf(api: FakeApi): unknown[] {
    return api.requests
      .filter(({ method, path }) => method === 'PUT' && path === '/api/me/preferences')
      .map(({ body }) => body)
  }

  test.for([
    ['Last 7 days', '?window=last7', 'Compare to the previous 7 days'],
    ['Last 28 days', '?window=last28', 'Compare to the previous 28 days'],
    ['Last 90 days', '?window=last90', 'Compare to the previous 90 days'],
    ['Last 365 days', '?window=last365', 'Compare to the previous 365 days'],
    [
      'a custom range of 10 days',
      '?window=custom&from=2026-09-01&to=2026-09-10',
      'Compare to the previous 10 days',
    ],
    [
      'a one-day range',
      '?window=custom&from=2026-09-05&to=2026-09-05',
      'Compare to the previous day',
    ],
  ] as const)('on %s the switch names its earlier range', async ([_case, address, name]) => {
    comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp(address)

    expect(changeSwitchName()).toBe(name)
    expect(changeSwitch()?.checked).toBe(true)
  })

  test.for([
    ['on Lifetime', '?window=lifetime', cardFlag],
    ['in a window after publish', '?window=first28', cardFlag],
    ['with the card comparison flag off', '?window=last28', {}],
  ] as const)('there is no switch %s', async ([_case, address, flags]) => {
    comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) }, flags)
    rendered = await renderApp(address)

    expect(rendered.container.querySelector('.controls-bar')).not.toBeNull()
    expect(changeSwitch()).toBeNull()
  })

  test('pressing it off saves the preference and takes every change line away at once, with no read again', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const switchOn = changeSwitch()
    if (!switchOn) throw new Error('No switch in the controls bar')
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')

    await press(switchOn)

    expect(changeSwitch()?.checked).toBe(false)
    expect(savesOf(api)).toEqual([{ compareToEarlierRange: false }])
    const lines = linesOnView()
    expect(Object.values(lines).every((line) => line === null)).toBe(true)
    expect(summaryReadsOf(api)).toBe(reads)
  })

  test('pressing it on saves the preference and reads the summary again with the cards kept on view, and the change fills when the read lands', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const switchOff = changeSwitch()
    if (!switchOff) throw new Error('No switch in the controls bar')
    expect(Object.values(linesOnView()).every((line) => line === null)).toBe(true)
    const read = api.hold(summaryRead)

    await press(switchOff)

    expect(changeSwitch()?.checked).toBe(true)
    expect(savesOf(api)).toEqual([{ compareToEarlierRange: true }])
    // The cards stay on view with their figures while the summary is read again, with no change
    // yet. The line's place they hold meanwhile is layout, which the browser walk measures.
    expect(rendered.container.querySelector('.placeholders')).toBeNull()
    const engagedViews = rendered.container.querySelector(
      '.summary-grid > [data-card-type="engagedViews"] .card dd',
    )
    expect(engagedViews?.textContent).toBe('1,200')
    expect(Object.values(linesOnView()).every((line) => line === null)).toBe(true)
    expect(summaryReadsOf(api)).toBe(reads + 1)

    await act(async () => read.release())
    await settle()

    expect(comparingLines(linesOnView())).toMatchObject({
      engagedViews: { shown: '+200 (+20.0%)' },
      views: { shown: '+300 (+25.0%)' },
    })
  })

  test('pressed off and on again, the change fills from the summary read again, never from the answer before it', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp('?window=last28')
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    await press(shown)
    api.summaryEarlier = { ...previous28, totals: totalsOf(1100, 1200, 600, 40, 5) }
    const read = api.hold(summaryRead)

    await press(shown)

    expect(Object.values(linesOnView()).every((line) => line === null)).toBe(true)

    await act(async () => read.release())
    await settle()

    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+100 (+9.1%)')
  })

  test('a turn on whose save fails reads nothing again, and the landed summary stays', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    api.failNext('PUT /api/me/preferences')
    api.failNext(summaryRead)

    await press(shown)

    expect(changeSwitch()?.checked).toBe(false)
    expect(document.body.textContent).toContain(failedSaveNotice)
    expect(summaryReadsOf(api)).toBe(reads)
    expect(rendered.container.querySelector('.summary-grid')).not.toBeNull()
  })

  test('pressed on then off before the first save lands, it reads nothing again', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    const save = api.hold('PUT /api/me/preferences')

    await press(shown)
    await press(shown)
    await act(async () => save.release())
    await settle()

    expect(changeSwitch()?.checked).toBe(false)
    expect(summaryReadsOf(api)).toBe(reads)
  })

  test('a turn off whose save fails keeps the change it showed, and reads nothing again', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    api.failNext('PUT /api/me/preferences')
    api.failNext(summaryRead)

    await press(shown)

    expect(changeSwitch()?.checked).toBe(true)
    expect(document.body.textContent).toContain(failedSaveNotice)
    expect(summaryReadsOf(api)).toBe(reads)
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
  })

  test('turned off while its read waits behind another save, the change reads nothing, and the landed summary stays', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    const views = [...rendered.container.querySelectorAll('label.list-switch')]
      .find((label) => label.textContent === 'Views')
      ?.querySelector('input')
    if (!shown || !views) throw new Error('No change switch or Views switch')
    const onSave = api.hold('PUT /api/me/preferences')
    const viewsSave = api.hold('PUT /api/me/preferences')

    await press(shown)
    await press(views)
    await act(async () => onSave.release())
    await settle()
    await press(shown)
    api.failNext(summaryRead)
    await act(async () => viewsSave.release())
    await settle()

    expect(changeSwitch()?.checked).toBe(false)
    expect(summaryReadsOf(api)).toBe(reads)
    expect(rendered.container.querySelector('.summary-grid')).not.toBeNull()
  })

  test("pressed on, then another window chosen before the save lands, that window's one read fills the change", async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    const onSave = api.hold('PUT /api/me/preferences')

    await press(shown)
    await chooseWindow('last7')
    await act(async () => onSave.release())
    await settle()

    expect(summaryReadsOf(api)).toBe(reads + 1)
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
  })

  test('a refresh of the change still out when an off save fails fills the change, with no read again', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    const refresh = api.hold(summaryRead)

    await press(shown)
    expect(summaryReadsOf(api)).toBe(reads + 1)
    api.failNext('PUT /api/me/preferences')
    await press(shown)
    await act(async () => refresh.release())
    await settle()

    expect(changeSwitch()?.checked).toBe(true)
    expect(summaryReadsOf(api)).toBe(reads + 1)
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
  })

  test("a refresh sent before an off that landed, landing after the next on's refresh, leaves that change on view", async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    const before = api.hold(summaryRead)

    await press(shown)
    await press(shown)
    await press(shown)
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
    await act(async () => before.release())
    await settle()

    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
    expect(summaryReadsOf(api)).toBe(reads + 2)
  })

  test('a refresh of the change that fails keeps the figures on view, with no change line', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    api.failNext(summaryRead)

    await press(shown)

    expect(summaryReadsOf(api)).toBe(reads + 1)
    expect(rendered.container.querySelector('.summary-grid [data-card-type]')).not.toBeNull()
    expect(rendered.container.querySelector('.summary-grid .placeholder-card')).toBeNull()
    expect(Object.values(linesOnView()).every((line) => line === null)).toBe(true)
  })

  test("pressed while a new window is read, the switch sends no read, and the window's read fills the cards", async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp('?window=last28')
    const reads = summaryReadsOf(api)
    const windowRead = api.hold(summaryRead)
    await chooseWindow('last7')
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')

    await press(shown)

    expect(summaryReadsOf(api)).toBe(reads + 1)

    await act(async () => windowRead.release())
    await settle()

    expect(summaryReadsOf(api)).toBe(reads + 1)
    expect(rendered.container.querySelector('.summary-grid .placeholder-card')).toBeNull()
  })

  test("back to a window before the other window's read lands, the summary fills, with the flags off as with them on", async () => {
    for (const flags of [{}, cardFlag]) {
      const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) }, flags)
      rendered = await renderApp('?window=last28')
      const reads = summaryReadsOf(api)
      const otherRead = api.hold(summaryRead)

      await chooseWindow('last7')
      await chooseWindow('last28')
      await act(async () => otherRead.release())
      await settle()

      expect(summaryReadsOf(api)).toBe(reads + 2)
      expect(rendered.container.querySelector('.summary-grid .placeholder-card')).toBeNull()
      rendered.unmount()
      rendered = null
    }
  })

  test('turned on and off again while the new window is read, the summary still fills for that window', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const windowRead = api.hold(summaryRead)
    await chooseWindow('last90')
    const shown = changeSwitch()
    const views = [...rendered.container.querySelectorAll('label.list-switch')]
      .find((label) => label.textContent === 'Views')
      ?.querySelector('input')
    if (!shown || !views) throw new Error('No change switch or Views switch')
    expect(rendered.container.querySelector('.summary-grid .placeholder-card')).not.toBeNull()
    const onSave = api.hold('PUT /api/me/preferences')
    const viewsSave = api.hold('PUT /api/me/preferences')

    await press(shown)
    await press(views)
    await act(async () => onSave.release())
    await settle()
    await press(shown)
    await act(async () => viewsSave.release())
    await settle()
    await act(async () => windowRead.release())
    await settle()

    expect(changeSwitch()?.checked).toBe(false)
    expect(rendered.container.querySelector('.summary-grid .placeholder-card')).toBeNull()
    expect(rendered.container.querySelector('.summary-grid [data-card-type]')).not.toBeNull()
  })

  test('turned off while its read waits behind another save, and that off save fails, the change fills from the read it held back', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('?window=last28')
    const shown = changeSwitch()
    const views = [...rendered.container.querySelectorAll('label.list-switch')]
      .find((label) => label.textContent === 'Views')
      ?.querySelector('input')
    if (!shown || !views) throw new Error('No change switch or Views switch')
    const onSave = api.hold('PUT /api/me/preferences')
    const viewsSave = api.hold('PUT /api/me/preferences')
    api.failNext('PUT /api/me/preferences')

    await press(shown)
    await press(views)
    await act(async () => onSave.release())
    await settle()
    await press(shown)
    await act(async () => viewsSave.release())
    await settle()

    expect(changeSwitch()?.checked).toBe(true)
    expect(document.body.textContent).toContain(failedSaveNotice)
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
  })

  test('pressed off and on again before the off save lands, the change shows nothing until the summary read again lands', async () => {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp('?window=last28')
    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    const offSave = api.hold('PUT /api/me/preferences')

    await press(shown)
    await press(shown)

    expect(changeSwitch()?.checked).toBe(true)
    expect(Object.values(linesOnView()).every((line) => line === null)).toBe(true)

    api.summaryEarlier = { ...previous28, totals: totalsOf(1100, 1200, 600, 40, 5) }
    await act(async () => offSave.release())
    await settle()

    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+100 (+9.1%)')
  })

  test('a press sends the change switch event with its new state', async () => {
    comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    rendered = await renderApp('?window=last28')
    vi.mocked(track).mockClear()

    const shown = changeSwitch()
    if (!shown) throw new Error('No switch in the controls bar')
    await press(shown)
    await press(shown)

    expect(vi.mocked(track).mock.calls).toEqual([
      [{ name: 'card_change_toggled', state: 'off' }],
      [{ name: 'card_change_toggled', state: 'on' }],
    ])
  })

  test('"Reset preferences" turns it back on, on screen and in the stored preference', async () => {
    vi.stubGlobal('confirm', () => true)
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) })
    api.preferences = { ...api.preferences, compareToEarlierRange: false }
    rendered = await renderApp('settings')
    const reset = [...rendered.container.querySelectorAll('button')].find(
      ({ textContent }) => textContent === 'Reset preferences',
    )
    if (!reset) throw new Error('No "Reset preferences" button')

    await press(reset)
    const videos = [...rendered.container.querySelectorAll<HTMLAnchorElement>('a')].find(
      ({ textContent }) => textContent === videosLinkText,
    )
    if (!videos) throw new Error('No link to the channel screen')
    await press(videos)

    // The stored half is the API's DELETE, which apps/api/src/preferences.test.ts holds; here the
    // fake answers the earlier part only once its stored switch is on again.
    expect(changeSwitch()?.checked).toBe(true)
    expect(comparingLines(linesOnView()).engagedViews?.shown).toBe('+200 (+20.0%)')
  })
})

describe('the summary read over every short run of window, switch, save and read events (stillstats#279)', () => {
  // Each run renders the summary at Last 28 days with every later summary read and preference
  // save held, plays its events in order, then lands whatever is still held, oldest first. The
  // invariants are checked after every event: the races CodeRabbit found on PR #339 were each a
  // sequence of two to four of these.
  type Step =
    | 'window'
    | 'back'
    | 'switch'
    | 'save lands'
    | 'save fails'
    | 'read lands'
    | 'read fails'
  const cycle = ['last28', 'last7', 'last90']
  const summaryRead = `GET /api/channels/${fakeChannel.id}/summary`

  /** Every run of 1 to `length` steps from `alphabet` that starts with one of `firsts`. */
  function runsOf(alphabet: Step[], firsts: Step[], length: number): Step[][] {
    let runs: Step[][] = firsts.map((first) => [first])
    const all = [...runs]
    for (let size = 2; size <= length; size += 1) {
      runs = runs.flatMap((run) => alphabet.map((step) => [...run, step]))
      all.push(...runs)
    }
    return all
  }

  async function play(
    steps: Step[],
    flags: Record<string, boolean>,
    compareSaved: boolean,
  ): Promise<void> {
    const api = comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) }, flags)
    api.preferences = { ...api.preferences, compareToEarlierRange: compareSaved }
    // With the charts' earlier line on (stillstats#281), two days, so a key step on the engaged
    // views chart reads its card again, and the earlier range's two days under them.
    const charting = flags.release_chart_grouping === true
    if (charting) {
      api.summaryDays = [
        { day: '2026-10-03', engagedViews: 600, views: 700, estimatedMinutesWatched: 300 },
        { day: '2026-10-04', engagedViews: 600, views: 800, estimatedMinutesWatched: 438 },
      ]
      if (api.summaryEarlier) {
        api.summaryEarlier = {
          ...api.summaryEarlier,
          daily: [
            { day: '2026-09-05', engagedViews: 500, views: 600, estimatedMinutesWatched: 200 },
            { day: '2026-09-06', engagedViews: 400, views: 500, estimatedMinutesWatched: 100 },
          ],
        }
      }
    }
    rendered = await renderApp('?window=last28')
    const container = rendered.container
    const isRead = ({ method, path }: { method: string; path: string }) =>
      `${method} ${path}` === summaryRead
    const isSave = ({ method, path }: { method: string; path: string }) =>
      method === 'PUT' && path === '/api/me/preferences'
    const readsBefore = api.requests.filter(isRead).length
    const savesBefore = api.requests.filter(isSave).length
    const readHolds = Array.from({ length: 24 }, () => api.hold(summaryRead))
    const saveHolds = Array.from({ length: 24 }, () => api.hold('PUT /api/me/preferences'))
    let readsSettled = 0
    let savesSettled = 0
    let windowMoves = 0
    let current = 'last28'
    let previous: string | null = null
    // Each read sent, with its query and the window moves made before it was sent.
    const sent: { query: string; moves: number; answered: boolean }[] = []
    // The reads sent before an off save last landed, whose answers cannot show a change.
    let offLandedAt: number | null = null
    let answeredSinceOff = false

    const reads = () => api.requests.filter(isRead).slice(readsBefore)
    const saves = () => api.requests.filter(isSave).slice(savesBefore)
    const placeholders = () => container.querySelector('.summary-grid .placeholder-card') !== null
    const figures = () =>
      container.querySelector('.summary-grid [data-card-type]') !== null && !placeholders()
    const where = (step: string) => `${steps.join(', ')} (at ${step})`

    function noteSent(step: string): void {
      for (const read of reads().slice(sent.length)) {
        const query = read.query.toString()
        const twin = sent.find(
          (each) => !each.answered && each.query === query && each.moves === windowMoves,
        )
        // A read for the window on screen is never sent again while one is out, unless the
        // window moved away and back in between.
        expect(twin, `${where(step)}: a second read of ${query} while one is out`).toBeUndefined()
        sent.push({ query, moves: windowMoves, answered: false })
      }
    }

    /**
     * Whether the engaged views chart draws the earlier line, read off its hover card at its first
     * point after a step from its last, or null with no chart drawn.
     */
    async function earlierLineShown(): Promise<boolean | null> {
      const plot = container.querySelector<HTMLElement>('.metric-chart .chart-plot')
      if (!plot) return null
      const key = (name: string) =>
        act(async () => {
          plot.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
        })
      await act(async () => plot.focus())
      await key('End')
      await key('Home')
      const reading = container.querySelector(
        '.metric-chart p.visually-hidden[aria-live="polite"] > span',
      )?.textContent
      await key('Escape')
      return reading?.includes('Previous 28 days') ?? false
    }

    async function checkEarlierLine(step: string): Promise<void> {
      if (!charting || !figures()) return
      // The charts' earlier line shows exactly when the cards' change does: one switch, one read.
      const changeShown = linesOnView().engagedViews != null
      expect(await earlierLineShown(), `${where(step)}: the earlier line against the change`).toBe(
        changeShown,
      )
    }

    function checkLines(step: string): void {
      if (offLandedAt === null || answeredSinceOff) return
      // After an off lands, no change shows until a read sent after it has landed.
      const shown = Object.values(linesOnView()).filter((line) => line !== null)
      expect(shown, `${where(step)}: a change line from before the off`).toEqual([])
    }

    async function chooseWindow(value: string): Promise<void> {
      const trigger = container.querySelector<HTMLButtonElement>(
        '.controls-bar button[aria-label^="Date range,"]',
      )
      if (trigger) {
        await act(async () => trigger.click())
        await settle()
        const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
        if (!dialog) throw new Error('No Date range picker dialog')
        const label = windowOptions.find((option) => option.value === value)?.label
        if (!label) throw new Error(`Unknown window ${value}`)
        const row = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
          (button) =>
            button.querySelector('[data-slot="picker-row-label"]')?.textContent?.trim() === label,
        )
        if (!row) throw new Error(`No picker row ${label}`)
        await act(async () => row.click())
        await settle()
        return
      }
      const select = [...container.querySelectorAll('label')]
        .find((label) => label.firstChild?.textContent === dateRangeLabel)
        ?.querySelector('select')
      if (!select) throw new Error(`No ${dateRangeLabel} select`)
      await act(async () => {
        select.value = value
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await settle()
    }

    async function settleRead(fails: boolean): Promise<boolean> {
      if (readsSettled >= reads().length) return false
      const index = readsSettled
      readsSettled += 1
      const hold = readHolds[index]
      if (!hold) throw new Error('Too few held reads')
      await act(async () => (fails ? hold.fail() : hold.release()))
      await settle()
      const read = sent[index]
      if (read) read.answered = true
      if (!fails && offLandedAt !== null && index >= offLandedAt) answeredSinceOff = true
      return true
    }

    async function settleSave(fails: boolean): Promise<boolean> {
      if (savesSettled >= saves().length) return false
      const index = savesSettled
      savesSettled += 1
      const hold = saveHolds[index]
      if (!hold) throw new Error('Too few held saves')
      const body = saves()[index]?.body as { compareToEarlierRange?: boolean } | undefined
      const readsOut = reads().length
      await act(async () => (fails ? hold.fail() : hold.release()))
      if (!fails && body?.compareToEarlierRange === false) {
        offLandedAt = readsOut
        answeredSinceOff = false
      }
      await settle()
      return true
    }

    for (const step of steps) {
      const before = { placeholders: placeholders(), figures: figures(), reads: reads().length }
      if (step === 'window' || step === 'back') {
        const next =
          step === 'window'
            ? (cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'last28')
            : previous
        if (next !== null) {
          previous = current
          current = next
          windowMoves += 1
          await chooseWindow(next)
        }
      } else if (step === 'switch') {
        const shown = container.querySelector<HTMLInputElement>(
          '.controls-bar input[role="switch"]',
        )
        if (shown) {
          await act(async () => shown.click())
          await settle()
        }
      } else if (step === 'save lands' || step === 'save fails') {
        await settleSave(step === 'save fails')
      } else {
        await settleRead(step === 'read fails')
      }
      noteSent(step)
      checkLines(step)
      await checkEarlierLine(step)
      if (step === 'read fails' && before.figures) {
        // Once a window's figures have landed, only a refresh of the change is read over them, and
        // its failure never takes them away, nor the charts' own line.
        expect(figures(), `${where(step)}: a failed refresh took the figures away`).toBe(true)
        if (charting) {
          expect(
            container.querySelector('.metric-chart .chart-plot'),
            `${where(step)}: a failed refresh took the chart away`,
          ).not.toBeNull()
        }
      }
      if (step === 'switch' && before.placeholders) {
        // A press while the window is read sends nothing: the read out is the one that fills it.
        expect(reads().length, `${where(step)}: a read sent for the switch alone`).toBe(
          before.reads,
        )
      }
    }

    async function landEverything(step: string): Promise<void> {
      for (let round = 0; round < 40; round += 1) {
        const landed = (await settleSave(false)) || (await settleRead(false))
        noteSent(step)
        checkLines(step)
        await checkEarlierLine(step)
        if (!landed) break
      }
    }

    await landEverything('the end')

    // A window with no view landed has a read out or an alert: once everything lands, the cards
    // hold figures, or the summary's alert stands in their place, never placeholders or nothing.
    const summaryAlert = [...container.querySelectorAll('p[role="alert"]')].some(
      (alert) => alert.textContent !== '' && alert.textContent !== failedSaveNotice,
    )
    expect(placeholders(), `${where('the end')}: the cards stay placeholders`).toBe(false)
    expect(
      figures() || summaryAlert,
      `${where('the end')}: neither figures nor the summary's alert`,
    ).toBe(true)
    if (!flags.release_card_comparison) {
      // With the flags off, the summary is read once for each window, as before stillstats#279.
      expect(reads().length, `${where('the end')}: reads with the flags off`).toBe(windowMoves)
    }
    if (charting) {
      // Every run ends with the change on and its read landed, so the earlier line's check can
      // fail on each: a window whose read failed is read again, and a switch left off goes on.
      if (!figures()) {
        await chooseWindow(cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'last28')
        noteSent('the recovery')
        await landEverything('the recovery')
      }
      const shown = container.querySelector<HTMLInputElement>('.controls-bar input[role="switch"]')
      if (shown && !shown.checked) {
        await act(async () => shown.click())
        await settle()
        noteSent('the recovery')
        await landEverything('the recovery')
      }
      expect(
        [linesOnView().engagedViews != null, await earlierLineShown()],
        `${where('the recovery')}: the change and the earlier line, on`,
      ).toEqual([true, true])
    }
  }

  const everyStep: Step[] = [
    'window',
    'back',
    'switch',
    'save lands',
    'save fails',
    'read lands',
    'read fails',
  ]

  test.for(runsOf(everyStep, ['window', 'switch'], 3).map((steps) => [steps.join(', ')] as const))(
    'with the flags on and the switch saved on: %s',
    async ([run]) => {
      await play(run.split(', ') as Step[], cardFlag, true)
    },
  )

  test.for(runsOf(everyStep, ['window', 'switch'], 3).map((steps) => [steps.join(', ')] as const))(
    'with the flags on and the switch saved off: %s',
    async ([run]) => {
      await play(run.split(', ') as Step[], cardFlag, false)
    },
  )

  // stillstats#281: the charts' earlier line rides on the same read and the same switch.
  const chartFlags = { ...cardFlag, release_chart_grouping: true, release_chart_toggles: true }

  test.for(runsOf(everyStep, ['window', 'switch'], 3).map((steps) => [steps.join(', ')] as const))(
    'with the chart flags on too and the switch saved on: %s',
    async ([run]) => {
      await play(run.split(', ') as Step[], chartFlags, true)
    },
  )

  test.for(
    runsOf(['window', 'back', 'read lands', 'read fails'], ['window'], 3).map(
      (steps) => [steps.join(', ')] as const,
    ),
  )('with the flags off: %s', async ([run]) => {
    await play(run.split(', ') as Step[], {}, true)
  })
})
