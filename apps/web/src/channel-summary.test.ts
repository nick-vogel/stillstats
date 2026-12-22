import {
  appliedCopyOf,
  type ChannelSummaryAnswer,
  type VideoWindow,
  videoWindows,
  windowsAfterPublish,
} from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import {
  summaryPlaceOf,
  summaryQueryOf,
  summaryRequestOf,
  summaryShownFor,
  summaryViewOf,
} from './channel-summary.ts'
import { everythingSaved, layoutSavedOf, revenueOnlySaved } from './layout-seeds.ts'
import { type MetricSet, metricSetOfLayout } from './metric-set.ts'
import { metricSetOf } from './preferences.ts'
import { listRouteOf } from './route.ts'

const answer: ChannelSummaryAnswer = {
  window: 'lifetime',
  format: 'all',
  engagedViews: 1200,
  views: 34000,
  estimatedMinutesWatched: 74_070,
  subscribersGained: 3150,
  averageViewDuration: 131,
  revenue: { refusal: 'consent_missing' },
  daily: [],
  uploads: [],
  lastProcessedDay: '2026-10-04',
  creationDay: '2019-02-28',
  fetchedAt: '2026-10-07T19:00:00.000Z',
  fromCache: false,
}

describe('when the channel summary shows', () => {
  test.each(['lifetime', 'last7', 'last28', 'last90', 'last365'] as const)(
    'the %s window shows the summary',
    (window) => {
      expect(summaryShownFor(window)).toBe(true)
    },
  )

  test.each(['first1', 'first7', 'first28', 'first90', 'first365'] as const)(
    'the %s window hides the summary, since a channel has no publish day',
    (window) => {
      expect(summaryShownFor(window)).toBe(false)
    },
  )
})

describe("the summary's place in each view (stillstats#102)", () => {
  const afterPublish: readonly VideoWindow[] = windowsAfterPublish
  const summaryWindows = videoWindows.filter((window) => !afterPublish.includes(window))

  test.for(
    summaryWindows.flatMap((window) => [
      [window, 'everything'],
      [window, 'revenue'],
    ]) as [VideoWindow, 'everything' | 'revenue'][],
  )('the %s window in the view %s holds the summary', ([window, viewPreference]) => {
    expect(summaryPlaceOf(window, metricSetOf(layoutSavedOf(viewPreference)))).toBe('summary')
  })

  test.for(afterPublish)(
    'the %s window in Everything holds the launch chart or "Publish day"',
    (window) => {
      expect(summaryPlaceOf(window, metricSetOf(everythingSaved))).toBe('after-publish')
    },
  )

  test.for(afterPublish)('the %s window in Revenue only leaves the place empty', (window) => {
    expect(summaryPlaceOf(window, metricSetOf(revenueOnlySaved))).toBe('empty')
  })
})

const revenue = {
  estimatedRevenue: 1234.5,
  estimatedAdRevenue: 1000,
  estimatedRedPartnerRevenue: 100,
  noFormatRevenue: 5.4,
  everyFormatRevenue: 1234.5,
  currency: 'USD',
} as const

// A day that carries revenue, as every day of an answer whose revenue answered does.
const earningDay = {
  day: '2026-10-04',
  engagedViews: 3,
  views: 5,
  estimatedMinutesWatched: 9,
  estimatedRevenue: 1.5,
  estimatedAdRevenue: 1,
  estimatedRedPartnerRevenue: 0.25,
}
const earningDaily = [earningDay]

/** The summary's "Get more views" link, as stillstats#100 approves it, from its short card. */
const getMoreViews = {
  text: 'Get more views',
  href: 'https://www.youtube.com/upload',
  label: 'Get more views. Upload a video in YouTube Studio. Opens in a new tab.',
  event: {
    name: 'studio_link_opened',
    target: 'upload',
    place: 'summary_card',
    view: 'everything',
  },
}

/** Every metric card's label after revenue, in Everything's order (stillstats#133). */
const labelsAfterRevenue = [
  'Views',
  'Subscribers gained',
  'Average view duration',
  'Impressions',
  'Impressions click-through rate',
]

/**
 * The cards after revenue for `answer` with every metric in the set: its views, subscribers gained
 * and average view duration, and, as it carries no stored history, the impressions and CTR cards
 * saying none is stored (stillstats#133). The views card toggles the views chart (stillstats#293),
 * the subscribers gained card its own (stillstats#294), and the average view duration card its own
 * (stillstats#295).
 */
const cardsAfterRevenue = [
  { type: 'views', label: 'Views', text: '34,000', chart: 'views' },
  {
    type: 'subscribersGained',
    label: 'Subscribers gained',
    text: '3,150',
    chart: 'subscribersGained',
  },
  {
    type: 'averageViewDuration',
    label: 'Average view duration',
    text: '2:11',
    chart: 'averageViewDuration',
  },
  {
    type: 'impressions',
    label: 'Impressions',
    text: 'No stored history in this range',
    message: true,
  },
  {
    type: 'ctr',
    label: 'Impressions click-through rate',
    text: 'No stored history in this range',
    message: true,
  },
]

/** As many cards as follow revenue in Everything, each matching any card. */
const anyCardsAfterRevenue = labelsAfterRevenue.map(() => ({}))

describe("what the channel summary shows for the API's answer", () => {
  test.each([
    ['a number', { revenue, daily: earningDaily }, '$1,234.50'],
    [
      'the consent message',
      { revenue: { refusal: 'consent_missing' } },
      'Revenue needs your consent.',
    ],
    [
      'the Partner Program message',
      { revenue: { refusal: 'not_monetized' } },
      'This channel is not in the YouTube Partner Program, so YouTube reports no revenue for it.',
    ],
    [
      'the no-revenue message',
      {
        revenue: { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0 },
        daily: [{ ...earningDay, estimatedRevenue: 0 }],
      },
      'YouTube reports no revenue for this date range. That can happen when no revenue was earned during the date range, or when the channel is not in the YouTube Partner Program.',
    ],
  ] as const)(
    'with the revenue card showing %s, the summary carries "Get more views" from its short card (stillstats#100, stillstats#123)',
    (_state, change, text) => {
      const view = summaryViewOf({ ...answer, ...change } as ChannelSummaryAnswer, 'en-US')
      if (view.kind !== 'figures') throw new Error(view.kind)

      expect(view.cards.map(({ label }) => label)).toEqual([
        'Engaged views',
        'Watch hours',
        'Estimated revenue',
        ...labelsAfterRevenue,
      ])
      expect(view.cards[2]?.text).toBe(text)
      expect(view.uploadLink).toEqual(getMoreViews)
    },
  )

  test('in Revenue only, the summary\'s "Get more views" sends the view Revenue only (stillstats#101)', () => {
    const view = summaryViewOf({ ...answer, revenue, daily: earningDaily }, 'en-US', {
      metrics: metricSetOf(revenueOnlySaved),
      view: 'revenue',
    })
    if (view.kind !== 'figures') throw new Error(view.kind)

    expect(view.uploadLink.event).toEqual({
      name: 'studio_link_opened',
      target: 'upload',
      place: 'summary_card',
      view: 'revenue',
    })
  })

  test('a channel without revenue consent shows the engaged views card with its views, the watch hours card, and the revenue card asking for consent', () => {
    expect(summaryViewOf(answer, 'en-US')).toEqual({
      kind: 'figures',
      cards: [
        {
          type: 'engagedViews',
          label: 'Engaged views',
          text: '1,200',
          detail: '34,000 views',
          ratio: {
            text: 'Views are 28.3× engaged views',
            spoken: 'Views are 28.3 times engaged views',
          },
          chart: 'engagedViews',
        },
        { type: 'watchTime', label: 'Watch hours', text: '1,234.5', chart: 'watchTime' },
        {
          type: 'revenue',
          label: 'Estimated revenue',
          text: 'Revenue needs your consent.',
          message: true,
          consentButton: 'Give revenue consent',
        },
        ...cardsAfterRevenue,
      ],
      // The answer carries no subscriber total, so the Subscribers card says so (stillstats#152).
      subscribersCard: { label: 'Subscribers', text: 'No data', message: true },
      uploadLink: getMoreViews,
      noFormatNote: null,
      currencyNote: null,
      historyNote: null,
      purgeNote: null,
      daily: [],
      netSubscribersEveryFormat: false,
      earlier: null,
      total: {
        engagedViews: 1200,
        views: 34000,
        estimatedMinutesWatched: 74_070,
        averageViewDuration: 131,
      },
      bounds: { creationDay: '2019-02-28', lastProcessedDay: '2026-10-04' },
      uploads: [],
    })
  })

  // creator-analytics#357: $1,000 from ads and $100 from YouTube Premium over 1,200 engaged views.
  test("with the RPM switch on, the revenue card's RPM counts only ads and YouTube Premium", () => {
    const body = { ...answer, revenue, daily: earningDaily }
    const revenueCardIn = (view: ReturnType<typeof summaryViewOf>) =>
      view.kind === 'figures' ? view.cards[2] : undefined

    expect(revenueCardIn(summaryViewOf(body, 'en-US', { adsAndPremiumOnly: true }))).toEqual({
      type: 'revenue',
      label: 'Estimated revenue',
      text: '$1,234.50',
      detail: 'RPM: $916.67',
      chart: 'revenue',
      detailChart: 'rpm',
    })
    expect(revenueCardIn(summaryViewOf(body, 'en-US', { adsAndPremiumOnly: false }))?.detail).toBe(
      'RPM: $1,028.75',
    )
  })

  test('a channel with revenue shows the estimated revenue card in USD with its RPM, the note on the revenue tied to no format, and the revenue totals for the numbers table', () => {
    expect(summaryViewOf({ ...answer, revenue, daily: earningDaily }, 'en-US')).toEqual({
      kind: 'figures',
      cards: [
        {
          type: 'engagedViews',
          label: 'Engaged views',
          text: '1,200',
          detail: '34,000 views',
          ratio: {
            text: 'Views are 28.3× engaged views',
            spoken: 'Views are 28.3 times engaged views',
          },
          chart: 'engagedViews',
        },
        { type: 'watchTime', label: 'Watch hours', text: '1,234.5', chart: 'watchTime' },
        {
          type: 'revenue',
          label: 'Estimated revenue',
          text: '$1,234.50',
          detail: 'RPM: $1,028.75',
          chart: 'revenue',
          detailChart: 'rpm',
        },
        ...cardsAfterRevenue,
      ],
      // The answer carries no subscriber total, so the Subscribers card says so (stillstats#152).
      subscribersCard: { label: 'Subscribers', text: 'No data', message: true },
      uploadLink: getMoreViews,
      noFormatNote: "YouTube ties $5.40 of this channel's revenue to no video or format.",
      currencyNote:
        'YouTube converts revenue at its daily exchange rate. Your final amount is in AdSense.',
      historyNote: null,
      purgeNote: null,
      daily: earningDaily,
      netSubscribersEveryFormat: false,
      earlier: null,
      total: {
        engagedViews: 1200,
        views: 34000,
        estimatedMinutesWatched: 74_070,
        averageViewDuration: 131,
        estimatedRevenue: 1234.5,
        estimatedAdRevenue: 1000,
        estimatedRedPartnerRevenue: 100,
        currency: 'USD',
      },
      bounds: { creationDay: '2019-02-28', lastProcessedDay: '2026-10-04' },
      uploads: [],
    })
  })

  test("a channel with revenue in another currency shows the card, the note on the revenue tied to no format and the numbers table's total in the answer's currency", () => {
    const view = summaryViewOf(
      { ...answer, revenue: { ...revenue, currency: 'EUR' }, daily: earningDaily },
      'de-DE',
    )

    expect(view).toMatchObject({
      cards: [{}, {}, { text: '1.234,50 €' }, ...anyCardsAfterRevenue],
      noFormatNote: "YouTube ties 5,40\u00a0€ of this channel's revenue to no video or format.",
      total: { estimatedRevenue: 1234.5, currency: 'EUR' },
    })
  })

  test('a channel whose days carry no revenue shows that YouTube reports none in place of $0.00', () => {
    const view = summaryViewOf(
      {
        ...answer,
        revenue: { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0 },
        daily: [{ ...earningDay, estimatedRevenue: 0 }],
      },
      'en-US',
    )

    expect(view).toMatchObject({
      cards: [
        {},
        {},
        {
          text: 'YouTube reports no revenue for this date range. That can happen when no revenue was earned during the date range, or when the channel is not in the YouTube Partner Program.',
          message: true,
        },
        ...anyCardsAfterRevenue,
      ],
    })
  })

  test('a channel whose days carry no revenue draws no revenue chart and shows no revenue in the numbers table or the notes', () => {
    const zeroDay = {
      ...earningDay,
      estimatedRevenue: 0,
      estimatedAdRevenue: 0,
      estimatedRedPartnerRevenue: 0,
    }
    const view = summaryViewOf(
      {
        ...answer,
        revenue: {
          ...revenue,
          estimatedRevenue: 0,
          estimatedAdRevenue: 0,
          estimatedRedPartnerRevenue: 0,
          noFormatRevenue: 0,
          everyFormatRevenue: 0,
        },
        daily: [zeroDay],
      },
      'en-US',
    )

    if (view.kind !== 'figures') throw new Error(view.kind)
    expect(view.noFormatNote).toBeNull()
    expect(view.currencyNote).toBeNull()
    expect(view.daily).toEqual([
      { day: '2026-10-04', engagedViews: 3, views: 5, estimatedMinutesWatched: 9 },
    ])
    expect(view.total).toEqual({
      engagedViews: 1200,
      views: 34000,
      estimatedMinutesWatched: 74_070,
      averageViewDuration: 131,
    })
  })

  test("one format of a channel YouTube reports no revenue for in any format shows that YouTube reports none in place of $0.00, as the format's days cannot say so", () => {
    const view = summaryViewOf(
      {
        ...answer,
        format: 'live',
        revenue: { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0, everyFormatRevenue: 0 },
        daily: [{ ...earningDay, estimatedRevenue: 0 }],
      },
      'en-US',
    )

    expect(view).toMatchObject({
      cards: [
        {},
        {},
        {
          text: 'YouTube reports no revenue for this date range. That can happen when no revenue was earned during the date range, or when the channel is not in the YouTube Partner Program.',
          message: true,
        },
        ...anyCardsAfterRevenue,
      ],
    })
  })

  test('one format of a channel YouTube reports no revenue for in any format draws no revenue chart and shows no revenue in the numbers table or the notes', () => {
    const view = summaryViewOf(
      {
        ...answer,
        format: 'short',
        revenue: {
          ...revenue,
          estimatedRevenue: 0,
          estimatedAdRevenue: 0,
          estimatedRedPartnerRevenue: 0,
          noFormatRevenue: 0,
          everyFormatRevenue: 0,
        },
        daily: [
          {
            ...earningDay,
            estimatedRevenue: 0,
            estimatedAdRevenue: 0,
            estimatedRedPartnerRevenue: 0,
          },
        ],
      },
      'en-US',
    )

    if (view.kind !== 'figures') throw new Error(view.kind)
    expect(view.noFormatNote).toBeNull()
    expect(view.currencyNote).toBeNull()
    expect(view.daily).toEqual([
      { day: '2026-10-04', engagedViews: 3, views: 5, estimatedMinutesWatched: 9 },
    ])
    expect(view.total).toEqual({
      engagedViews: 1200,
      views: 34000,
      estimatedMinutesWatched: 74_070,
      averageViewDuration: 131,
    })
  })

  test('one format whose days carry no revenue shows its amount when the channel has revenue in another format, since it can be in the YouTube Partner Program', () => {
    const view = summaryViewOf(
      {
        ...answer,
        format: 'live',
        revenue: { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0 },
        daily: [{ ...earningDay, estimatedRevenue: 0 }],
      },
      'en-US',
    )

    expect(view).toMatchObject({
      cards: [{}, {}, { text: '$0.00', chart: 'revenue' }, ...anyCardsAfterRevenue],
    })
  })

  test('one format whose days carry no revenue draws its zeros when the channel has revenue in another format', () => {
    const daily = [{ ...earningDay, estimatedRevenue: 0 }]
    const view = summaryViewOf(
      {
        ...answer,
        format: 'live',
        revenue: { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0 },
        daily,
      },
      'en-US',
    )

    expect(view).toMatchObject({ daily, total: { estimatedRevenue: 0, currency: 'USD' } })
  })

  test('a channel outside the YouTube Partner Program shows no note on the currency', () => {
    expect(
      summaryViewOf({ ...answer, revenue: { refusal: 'not_monetized' } }, 'en-US'),
    ).toMatchObject({ kind: 'figures', currencyNote: null })
  })

  test("carries the channel's days for the charts", () => {
    const daily = [{ day: '2026-10-04', engagedViews: 3, views: 5, estimatedMinutesWatched: 9 }]

    expect(summaryViewOf({ ...answer, daily })).toMatchObject({ kind: 'figures', daily })
  })

  // stillstats#294: the net subscribers chart's days.
  test("lays each day's net subscribers on the days, its own gained less lost with every format", () => {
    const day = { day: '2026-10-04', engagedViews: 3, views: 5, estimatedMinutesWatched: 9 }
    const daily = [{ ...day, subscribersGained: 3, subscribersLost: 8 }]

    expect(summaryViewOf({ ...answer, daily })).toMatchObject({
      kind: 'figures',
      daily: [{ ...daily[0], netSubscribers: -5 }],
      netSubscribersEveryFormat: false,
    })
  })

  test("with a format chosen, lays the whole channel's net subscribers on the days and says they count every format", () => {
    const day = { day: '2026-10-04', engagedViews: 3, views: 5, estimatedMinutesWatched: 9 }
    const daily = [{ ...day, subscribersGained: 3, subscribersLost: 0 }]
    const everyFormatSubscribers = [{ day: '2026-10-04', subscribersGained: 5, subscribersLost: 9 }]

    expect(
      summaryViewOf({ ...answer, format: 'short', daily, everyFormatSubscribers }),
    ).toMatchObject({
      kind: 'figures',
      daily: [{ ...daily[0], netSubscribers: -4 }],
      netSubscribersEveryFormat: true,
    })
    // Refused, the whole channel's days are absent, and the days carry no net.
    const refused = summaryViewOf({ ...answer, format: 'short', daily })
    if (refused.kind !== 'figures') throw new Error(refused.kind)
    expect(refused.daily).toEqual(daily)
    expect(refused.netSubscribersEveryFormat).toBe(false)
  })

  test("carries the answer's own totals for the numbers table, not a sum of its days", () => {
    // The days add up to 3 engaged views, 5 views and 9 minutes; the answer's totals are YouTube's
    // own.
    const daily = [{ day: '2026-10-04', engagedViews: 3, views: 5, estimatedMinutesWatched: 9 }]

    expect(summaryViewOf({ ...answer, daily })).toMatchObject({
      kind: 'figures',
      total: { engagedViews: 1200, views: 34000, estimatedMinutesWatched: 74_070 },
    })
  })

  test("carries the answer's creation day and last processed day, for the note under the chart and the numbers table's place while the charts load", () => {
    expect(
      summaryViewOf({ ...answer, creationDay: '2026-05-10', lastProcessedDay: '2026-10-02' }),
    ).toMatchObject({
      kind: 'figures',
      bounds: { creationDay: '2026-05-10', lastProcessedDay: '2026-10-02' },
    })
  })

  test('a refusal shows its text and no figure', () => {
    expect(summaryViewOf({ refusal: 'quota_reserved' })).toEqual({
      kind: 'refused',
      message: 'Stillstats has used its YouTube quota for today. Try again tomorrow.',
    })
  })

  test('a custom range the API refuses for its bounds is a view of its own, so the screen falls back', () => {
    expect(summaryViewOf({ error: 'invalid_range' })).toEqual({ kind: 'invalid-range' })
  })

  test('an error with no text of its own names the summary and the code', () => {
    expect(summaryViewOf({ error: 'internal' })).toEqual({
      kind: 'refused',
      message: 'Reading the channel summary failed: internal',
    })
  })
})

describe('the channel summary in Revenue only (stillstats#102)', () => {
  const getMoreViewsInRevenueOnly = {
    ...getMoreViews,
    event: { ...getMoreViews.event, view: 'revenue' },
  }

  test.each([
    [
      'a number',
      { revenue, daily: earningDaily },
      { type: 'revenue', label: 'Estimated revenue', text: '$1,234.50', chart: 'revenue' },
    ],
    [
      'the consent message',
      { revenue: { refusal: 'consent_missing' } },
      {
        type: 'revenue',
        label: 'Estimated revenue',
        text: 'Revenue needs your consent.',
        message: true,
        consentButton: 'Give revenue consent',
      },
    ],
    [
      'the Partner Program message',
      { revenue: { refusal: 'not_monetized' } },
      {
        type: 'revenue',
        label: 'Estimated revenue',
        text: 'This channel is not in the YouTube Partner Program, so YouTube reports no revenue for it.',
        message: true,
      },
    ],
    [
      'the no-revenue message',
      {
        revenue: { ...revenue, estimatedRevenue: 0, estimatedAdRevenue: 0 },
        daily: [{ ...earningDay, estimatedRevenue: 0 }],
      },
      {
        type: 'revenue',
        label: 'Estimated revenue',
        text: 'YouTube reports no revenue for this date range. That can happen when no revenue was earned during the date range, or when the channel is not in the YouTube Partner Program.',
        message: true,
      },
    ],
  ] as const)(
    'the revenue card showing %s is the only card, with no RPM line, and "Get more views" sends the view Revenue only',
    (_state, change, card) => {
      const view = summaryViewOf({ ...answer, ...change } as ChannelSummaryAnswer, 'en-US', {
        metrics: metricSetOf(revenueOnlySaved),
        view: 'revenue',
      })
      if (view.kind !== 'figures') throw new Error(view.kind)

      expect(view.cards).toEqual([card])
      expect(view.uploadLink).toEqual(getMoreViewsInRevenueOnly)
    },
  )

  test('a channel with revenue shows the revenue card alone and keeps the note on the currency and the note on the revenue tied to no format, where Everything shows every metric card and the same notes', () => {
    const body = { ...answer, revenue, daily: earningDaily }
    const revenueOnly = summaryViewOf(body, 'en-US', {
      metrics: metricSetOf(revenueOnlySaved),
      view: 'revenue',
    })
    const everything = summaryViewOf(body, 'en-US', { view: 'everything' })
    if (revenueOnly.kind !== 'figures' || everything.kind !== 'figures') throw new Error()

    expect(revenueOnly.cards.map(({ label, detail }) => ({ label, detail }))).toEqual([
      { label: 'Estimated revenue', detail: undefined },
    ])
    expect(everything.cards.map(({ label, detail }) => ({ label, detail }))).toEqual([
      { label: 'Engaged views', detail: '34,000 views' },
      { label: 'Watch hours', detail: undefined },
      { label: 'Estimated revenue', detail: 'RPM: $1,028.75' },
      ...labelsAfterRevenue.map((label) => ({ label, detail: undefined })),
    ])
    expect(revenueOnly.currencyNote).toBe(
      'YouTube converts revenue at its daily exchange rate. Your final amount is in AdSense.',
    )
    expect(revenueOnly.noFormatNote).toBe(
      "YouTube ties $5.40 of this channel's revenue to no video or format.",
    )
    expect(revenueOnly.currencyNote).toBe(everything.currencyNote)
    expect(revenueOnly.noFormatNote).toBe(everything.noFormatNote)
  })

  test('a metric set of engaged views and revenue shows those two cards, the revenue card keeping its RPM line (stillstats#124)', () => {
    const view = summaryViewOf({ ...answer, revenue, daily: earningDaily }, 'en-US', {
      metrics: new Set(['engagedViews', 'revenue'] as const),
    })
    if (view.kind !== 'figures') throw new Error(view.kind)

    expect(view.cards.map(({ label, detail }) => ({ label, detail }))).toEqual([
      { label: 'Engaged views', detail: '34,000 views' },
      { label: 'Estimated revenue', detail: 'RPM: $1,028.75' },
    ])
  })

  // The views card toggles the views chart (stillstats#293).
  test("a metric set of views alone shows the views card alone, YouTube's own number for the channel, its chart the views chart (stillstats#133, stillstats#293)", () => {
    const view = summaryViewOf({ ...answer, revenue, daily: earningDaily }, 'en-US', {
      metrics: new Set(['views'] as const),
    })
    if (view.kind !== 'figures') throw new Error(view.kind)

    expect(view.cards).toEqual([{ type: 'views', label: 'Views', text: '34,000', chart: 'views' }])
  })

  // The subscribers gained card toggles its chart (stillstats#294).
  test("a metric set of subscribersGained alone shows that metric's card alone, YouTube's own number for the channel, its chart the subscribers gained chart (stillstats#133, stillstats#294)", () => {
    const view = summaryViewOf({ ...answer, revenue, daily: earningDaily }, 'en-US', {
      metrics: new Set(['subscribersGained'] as const),
    })
    if (view.kind !== 'figures') throw new Error(view.kind)

    expect(view.cards).toEqual([
      {
        type: 'subscribersGained',
        label: 'Subscribers gained',
        text: '3,150',
        chart: 'subscribersGained',
      },
    ])
  })

  test.each([
    [
      'averageViewDuration',
      {
        type: 'averageViewDuration',
        label: 'Average view duration',
        text: '2:11',
        chart: 'averageViewDuration',
      },
    ],
  ] as const)(
    "a metric set of %s alone shows that metric's card alone, YouTube's own number for the channel, with its own chart (stillstats#133, stillstats#295)",
    (metric, card) => {
      const view = summaryViewOf({ ...answer, revenue, daily: earningDaily }, 'en-US', {
        metrics: new Set([metric]),
      })
      if (view.kind !== 'figures') throw new Error(view.kind)

      expect(view.cards).toEqual([card])
    },
  )

  // The previous API image answers neither total, as after a rollback or during a deploy.
  test.each([
    ['subscribersGained', ['views', 'averageViewDuration']],
    ['averageViewDuration', ['views', 'subscribersGained']],
  ] as const)('an answer with no %s leaves its card out and shows the others', (field, shown) => {
    const { [field]: _, ...older } = { ...answer, revenue, daily: earningDaily }
    const view = summaryViewOf(older as ChannelSummaryAnswer, 'en-US', {
      metrics: new Set(['views', 'subscribersGained', 'averageViewDuration'] as const),
    })
    if (view.kind !== 'figures') throw new Error(view.kind)

    expect(view.cards.map(({ type }) => type)).toEqual(shown)
  })

  test('an average view duration of an hour or more shows its hours (stillstats#133)', () => {
    const view = summaryViewOf({ ...answer, averageViewDuration: 3725 }, 'en-US', {
      metrics: new Set(['averageViewDuration'] as const),
    })

    expect(view.kind === 'figures' && view.cards[0]?.text).toBe('1:02:05')
  })

  const historyDaily = ['2026-10-03', '2026-10-04'].map((day) => ({
    ...earningDay,
    day,
    impressions: 250,
    ctr: 0.042,
  }))
  const history = { impressions: 500, ctr: 0.042, firstDay: '2026-10-01', newestDay: '2026-10-04' }

  test.each([
    ['the history holds days of the range', historyDaily, history],
    [
      'the history holds no day of the range',
      [earningDay],
      { impressions: 0, ctr: null, firstDay: '2026-10-05', newestDay: '2026-10-06' },
    ],
  ] as const)(
    'a paid channel shows no impressions or CTR card and no note on the history when %s',
    (_, daily, channelHistory) => {
      const body = { ...answer, revenue, daily: [...daily], history: channelHistory }
      const revenueOnly = summaryViewOf(body, 'en-US', {
        metrics: metricSetOf(revenueOnlySaved),
        view: 'revenue',
      })
      const everything = summaryViewOf(body, 'en-US', { view: 'everything' })
      if (revenueOnly.kind !== 'figures' || everything.kind !== 'figures') throw new Error()

      expect(revenueOnly.cards.map(({ label }) => label)).toEqual(['Estimated revenue'])
      expect(revenueOnly.historyNote).toBeNull()
      expect(everything.cards.map(({ label }) => label)).toEqual([
        'Engaged views',
        'Watch hours',
        'Estimated revenue',
        ...labelsAfterRevenue,
      ])
      expect(everything.historyNote).not.toBeNull()
    },
  )

  test('an ended channel keeps the note on its purge date (creator-analytics#787)', () => {
    const view = summaryViewOf(
      { ...answer, revenue, daily: historyDaily, history: { ...history, purgeDate: '2026-12-17' } },
      'en-US',
      { metrics: metricSetOf(revenueOnlySaved), view: 'revenue' },
    )

    expect(view).toMatchObject({
      kind: 'figures',
      historyNote: null,
      purgeNote: 'Your subscription has ended. This history is deleted on December 17, 2026.',
    })
  })
})

describe("a paid channel's stored history in the summary view", () => {
  const daily = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'].map((day, i) => ({
    day,
    engagedViews: 0,
    views: 0,
    estimatedMinutesWatched: 0,
    ...(i < 2 ? {} : { impressions: 250, ctr: 0.042 }),
  }))
  const history = { impressions: 500, ctr: 0.042, firstDay: '2026-10-03', newestDay: '2026-10-04' }

  test('a paid channel shows the impressions and CTR cards after the others, each labelled with the days the history holds when the range starts before it, and the history totals for the numbers table', () => {
    const view = summaryViewOf({ ...answer, daily, history }, 'en-US')

    expect(view).toMatchObject({
      kind: 'figures',
      historyNote: expect.stringContaining('October 3, 2026'),
      total: { impressions: 500, ctr: 0.042 },
    })
    expect(view.kind === 'figures' && view.cards.slice(6)).toEqual([
      {
        type: 'impressions',
        label: 'Impressions',
        text: '500',
        detail: '2 of 4 days',
        chart: 'impressions',
      },
      {
        type: 'ctr',
        label: 'Impressions click-through rate',
        text: '4.2%',
        detail: '2 of 4 days',
        chart: 'ctr',
      },
    ])
  })

  test('a range the history holds no day of, before its start or after its newest day, shows a sentence saying so on the impressions and CTR cards in place of a number', () => {
    const unheld = daily.slice(0, 2)
    const noneHeld = { impressions: 0, ctr: null }
    const cardsOf = (firstDay: string, newestDay: string) => {
      const view = summaryViewOf(
        { ...answer, daily: unheld, history: { ...noneHeld, firstDay, newestDay } },
        'en-US',
      )
      return view.kind === 'figures' && view.cards.slice(6)
    }
    const sentences = [
      {
        type: 'impressions',
        label: 'Impressions',
        text: 'No stored history in this range',
        message: true,
      },
      {
        type: 'ctr',
        label: 'Impressions click-through rate',
        text: 'No stored history in this range',
        message: true,
      },
    ]

    expect([cardsOf('2026-10-03', '2026-10-04'), cardsOf('2026-09-01', '2026-09-30')]).toEqual([
      sentences,
      sentences,
    ])
  })

  test("an ended channel shows its history's cards and its note, and the note on its purge date (creator-analytics#787)", () => {
    const view = summaryViewOf(
      { ...answer, daily, history: { ...history, purgeDate: '2026-12-17' } },
      'en-US',
    )

    expect(view).toMatchObject({
      kind: 'figures',
      historyNote: expect.stringContaining('October 3, 2026'),
      purgeNote: 'Your subscription has ended. This history is deleted on December 17, 2026.',
    })
    expect(view.kind === 'figures' && view.cards.slice(6).map(({ label }) => label)).toEqual([
      'Impressions',
      'Impressions click-through rate',
    ])
  })

  test("a paid channel's history, which carries no purge date, has no note on one", () => {
    expect(summaryViewOf({ ...answer, daily, history }, 'en-US')).toMatchObject({
      purgeNote: null,
    })
  })

  test('a free channel, whose answer carries no history, shows the impressions and CTR cards saying no history is stored, and no note on the history (stillstats#133)', () => {
    const view = summaryViewOf({ ...answer, daily }, 'en-US')

    expect(view).toMatchObject({ kind: 'figures', historyNote: null })
    expect(view.kind === 'figures' && view.cards.slice(6)).toEqual(cardsAfterRevenue.slice(3))
  })

  test('a free channel shows only the history cards whose metric is in the set, and none with neither (stillstats#133)', () => {
    const cardTypesOf = (metrics: MetricSet) => {
      const view = summaryViewOf({ ...answer, daily }, 'en-US', { metrics })
      return view.kind === 'figures' && view.cards.map(({ type }) => type)
    }

    expect([
      cardTypesOf(new Set(['ctr'] as const)),
      cardTypesOf(new Set(['impressions'] as const)),
      cardTypesOf(new Set(['engagedViews'] as const)),
    ]).toEqual([['ctr'], ['impressions'], ['engagedViews']])
  })
})

describe('the query the channel summary is read with', () => {
  test('every format and public uploads leave the format and the visibility out, as the API reads them by default', () => {
    expect(
      summaryQueryOf({ window: 'last28', format: 'all', visibility: 'public' }).toString(),
    ).toBe('window=last28')
  })

  test('a custom range names its start and end after the window', () => {
    const range = { from: '2026-09-01', to: '2026-09-30' }
    expect(
      summaryQueryOf({ window: 'custom', range, format: 'short', visibility: 'public' }).toString(),
    ).toBe('window=custom&from=2026-09-01&to=2026-09-30&format=short')
  })

  test.each(['video', 'short', 'live'] as const)('the %s format names the format', (format) => {
    expect(
      Object.fromEntries(summaryQueryOf({ window: 'lifetime', format, visibility: 'public' })),
    ).toEqual({ window: 'lifetime', format })
  })

  test('every visibility names the visibility, so the uploads take unlisted and private ones too', () => {
    expect(
      Object.fromEntries(summaryQueryOf({ window: 'last7', format: 'short', visibility: 'all' })),
    ).toEqual({ window: 'last7', format: 'short', visibility: 'all' })
  })
})

describe('the summary a route reads', () => {
  test.each(['public', 'all'] as const)(
    'it carries the visibility in force, %s, beside the window and the format',
    (visibility) => {
      expect(summaryRequestOf(listRouteOf('?window=last7&format=short'), visibility)).toEqual({
        window: 'last7',
        format: 'short',
        visibility,
      })
    },
  )

  test('a custom range carries its range and the visibility', () => {
    expect(
      summaryRequestOf(listRouteOf('?window=custom&from=2026-09-01&to=2026-09-30'), 'all'),
    ).toEqual({
      window: 'custom',
      range: { from: '2026-09-01', to: '2026-09-30' },
      format: 'all',
      visibility: 'all',
    })
  })

  test('a window after publish reads no summary', () => {
    expect(summaryRequestOf(listRouteOf('?window=first7'), 'all')).toBeNull()
  })
})

describe("the summary view's uploads", () => {
  test("the view carries the answer's uploads, in the answer's order", () => {
    const uploads = [
      { id: 'vid-2', title: 'A Short', publishDay: '2026-10-03', format: 'short' },
      { id: 'vid-1', title: 'A video', publishDay: '2026-10-01', format: null },
    ] as const satisfies ChannelSummaryAnswer['uploads']

    const view = summaryViewOf({ ...answer, uploads: [...uploads] }, 'en-US')

    expect(view).toMatchObject({ kind: 'figures', uploads })
  })
})

describe("the average view duration card's change (stillstats#278)", () => {
  test('a range with no views, which has no average view duration, keeps its change line empty against an earlier range with views', () => {
    // Google omits the rows of a range with no data, which the API reads as a zero of each metric.
    const noViews: ChannelSummaryAnswer = {
      ...answer,
      window: 'custom',
      engagedViews: 0,
      views: 0,
      estimatedMinutesWatched: 0,
      subscribersGained: 0,
      averageViewDuration: 0,
      earlier: {
        from: '2026-10-01',
        to: '2026-10-01',
        totals: {
          engagedViews: 30,
          views: 40,
          estimatedMinutesWatched: 133,
          subscribersGained: 0,
          averageViewDuration: 200,
          revenue: { refusal: 'consent_missing' },
        },
      },
    }

    const view = summaryViewOf(noViews, 'en-US', { compare: true })
    const card =
      view.kind === 'figures'
        ? view.cards.find((each) => each.type === 'averageViewDuration')
        : undefined

    expect(card?.change).toBeNull()
  })
})

describe("the Average viewed card's change (stillstats#634)", () => {
  test('a range with no views keeps its change line empty against an earlier range with views, as the average view duration card does', () => {
    // Google omits the rows of a range with no data, which the API reads as a zero of each metric.
    const noViews: ChannelSummaryAnswer = {
      ...answer,
      window: 'custom',
      engagedViews: 0,
      views: 0,
      estimatedMinutesWatched: 0,
      subscribersGained: 0,
      averageViewDuration: 0,
      averageViewPercentage: 0,
      earlier: {
        from: '2026-10-01',
        to: '2026-10-01',
        totals: {
          engagedViews: 30,
          views: 40,
          estimatedMinutesWatched: 133,
          subscribersGained: 0,
          averageViewDuration: 200,
          averageViewPercentage: 38.6,
          revenue: { refusal: 'consent_missing' },
        },
      },
    }

    // Everything's metric set with the flag on, the card in it.
    const metrics = metricSetOfLayout(appliedCopyOf('everything', new Set()))
    const view = summaryViewOf(noViews, 'en-US', { compare: true, metrics })
    const cards = view.kind === 'figures' ? view.cards : []
    const card = cards.find((each) => each.type === 'averageViewPercentage')

    expect(card).toMatchObject({ label: 'Average viewed', text: '0%' })
    expect(card?.change).toBeNull()
  })

  // A figure half a tenth past a tenth rounds up, as 41.25 does in the video list, whatever the
  // floating point of 40.05 divided by 100.
  test.for([
    [40.05, '40.1%'],
    [40.15, '40.2%'],
    [40.04, '40%'],
    [41.25, '41.3%'],
    [134.2, '134.2%'],
  ] as const)("the range's %s shows as %s", ([percent, shown]) => {
    const metrics = metricSetOfLayout(appliedCopyOf('everything', new Set()))
    const view = summaryViewOf({ ...answer, averageViewPercentage: percent }, 'en-US', { metrics })
    const cards = view.kind === 'figures' ? view.cards : []

    expect(cards.find((each) => each.type === 'averageViewPercentage')?.text).toBe(shown)
  })
})

describe("the charts' earlier line in the summary view (stillstats#281)", () => {
  const earlierDay = {
    day: '2026-09-06',
    engagedViews: 4,
    views: 6,
    estimatedMinutesWatched: 8,
    subscribersGained: 5,
    subscribersLost: 2,
    estimatedRevenue: 1.5,
    estimatedAdRevenue: 1,
    estimatedRedPartnerRevenue: 0,
  }
  const comparing: ChannelSummaryAnswer = {
    ...answer,
    window: 'last28',
    earlier: {
      from: '2026-08-10',
      to: '2026-09-06',
      refusal: 'google_failed',
      daily: [earlierDay],
    },
  }
  const earlierOf = (body: ChannelSummaryAnswer) => {
    const view = summaryViewOf(body, 'en-US', { compare: true })
    return view.kind === 'figures' ? view.earlier : undefined
  }

  test("is named for the earlier range's own day count, and its days carry their own net subscribers with every format", () => {
    expect(earlierOf(comparing)).toMatchObject({
      name: 'Previous 28 days',
      days: [{ day: '2026-09-06', netSubscribers: 3 }],
    })
  })

  test('its days carry no net subscribers with a format chosen, as no read gives their whole channel’s', () => {
    const days = earlierOf({ ...comparing, format: 'short', everyFormatSubscribers: [] })?.days

    expect(days?.map((day) => 'netSubscribers' in day)).toEqual([false])
  })

  test('its days carry no revenue where the revenue card shows none, as the range’s own carry none', () => {
    const days = earlierOf(comparing)?.days

    expect(days?.map((day) => 'estimatedRevenue' in day)).toEqual([false])
  })

  test('its days carry their revenue where the revenue card shows it', () => {
    const days = earlierOf({
      ...comparing,
      revenue: {
        estimatedRevenue: 9,
        estimatedAdRevenue: 7,
        estimatedRedPartnerRevenue: 1,
        currency: 'USD',
        noFormatRevenue: 0,
        everyFormatRevenue: 9,
      },
      daily: [{ ...earlierDay, day: '2026-10-04', estimatedRevenue: 9 }],
    })?.days

    expect(days?.map((day) => day.estimatedRevenue)).toEqual([1.5])
  })
})
