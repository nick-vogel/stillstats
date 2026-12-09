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
import { afterEach, describe, expect, test, vi } from 'vitest'
import { type FakeApi, installFakeApi, type RenderedApp, renderApp } from './fake-api.ts'
import { everythingSaved } from './layout-seeds.ts'

vi.mock('./analytics.ts', () => ({ track: vi.fn() }))

let rendered: RenderedApp | null = null

afterEach(() => {
  rendered?.unmount()
  rendered = null
  localStorage.clear()
})

const bothFlags = { release_card_comparison: true, release_summary_rhythm: true }

/** The Last 28 days' earlier range. */
const previous28 = { from: '2026-08-10', to: '2026-09-06' }

/**
 * A creator with revenue consent whose channel earned $5.48 over the range, with these flags in the
 * client settings and this earlier range in the summary's answer.
 */
function comparingApi(
  earlier: ChannelSummaryEarlier | undefined,
  flags: Record<string, boolean> = bothFlags,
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
      case: 'no change',
      totals: totalsOf(1200, 1500, 738, 46, 5.48),
      lines: {
        engagedViews: { shown: '0 (0.0%)', spoken: 'No change from the previous 28 days' },
        watchTime: { shown: '0.0 (0.0%)', spoken: 'No change from the previous 28 days' },
        revenue: { shown: '$0.00 (0.0%)', spoken: 'No change from the previous 28 days' },
        views: { shown: '0 (0.0%)', spoken: 'No change from the previous 28 days' },
        subscribersGained: { shown: '0 (0.0%)', spoken: 'No change from the previous 28 days' },
      },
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

  test.for([
    ['release_card_comparison off', { ...bothFlags, release_card_comparison: false }],
    ['release_summary_rhythm off', { ...bothFlags, release_summary_rhythm: false }],
  ] as const)(
    'with %s, no card shows a change, whatever the answer holds',
    async ([_case, flags]) => {
      comparingApi({ ...previous28, totals: totalsOf(1000, 1200, 600, 40, 5) }, flags)

      const lines = await changeLinesIn()

      expect(Object.keys(lines).length).toBeGreaterThan(0)
      expect(Object.values(lines).every((line) => line === null)).toBe(true)
    },
  )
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

  test('with a history that does not hold the earlier range, impressions and CTR say so, and average view duration compares', async () => {
    paidComparingApi({
      ...previous28,
      totals: ratioTotalsOf({ refusal: 'history_not_held' }, 200),
    })

    expect(ratioLines(await changeLinesIn())).toEqual({
      impressions: same('No stored history for the previous 28 days'),
      ctr: same('No stored history for the previous 28 days'),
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
