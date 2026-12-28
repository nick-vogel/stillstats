// The words that name an earlier range (stillstats#533): the Change switch's name, the dates under
// it, the cards' spoken Change and the charts' legend, from the one table the API's earlier read is
// held to (`matchingEarlierExamples`). Pure functions, in the reader's locale passed as en-GB.

import type { ChannelSummaryEarlier, WindowChoice } from '@creator-analytics/api-types'
import { matchingEarlierExamples } from '@creator-analytics/api-types/testing'
import { describe, expect, test } from 'vitest'
import {
  changeLineOf,
  changeSwitchDatesOf,
  changeSwitchNameOf,
  countChangeOf,
  earlierWordsOf,
  impressionsChangeOf,
} from './card-change.ts'

const channelBounds = (lastProcessedDay: string) => ({
  lastProcessedDay,
  creationDay: '2019-02-28',
})

function choiceOf(query: { window: string; from?: string; to?: string }): WindowChoice {
  const { window, from, to } = query
  if (window === 'custom' && from && to) return { window, range: { from, to } }
  return { window } as WindowChoice
}

describe('the switch names the earlier period that matches the selection (stillstats#533)', () => {
  test.for(matchingEarlierExamples)(
    '$name: "$enGBName" over "$enGB"',
    ({ query, lastProcessedDay, enGBName, enGB }) => {
      const choice = choiceOf(query)
      const bounds = channelBounds(lastProcessedDay)
      expect([
        changeSwitchNameOf(choice, bounds, 'en-GB'),
        changeSwitchDatesOf(choice, bounds, 'en-GB'),
      ]).toEqual([enGBName, enGB])
    },
  )

  test('a channel awaiting its first processed day has no switch', () => {
    const awaiting = { lastProcessedDay: '2026-12-12', creationDay: '2026-12-15' }
    expect([
      changeSwitchNameOf({ window: 'last28' }, awaiting, 'en-GB'),
      changeSwitchDatesOf({ window: 'last28' }, awaiting, 'en-GB'),
      changeSwitchNameOf({ window: 'last12months' }, awaiting, 'en-GB'),
    ]).toEqual([null, null, null])
  })

  test('a channel on its first processed day has its switch', () => {
    const firstDay = { lastProcessedDay: '2026-12-12', creationDay: '2026-12-12' }
    expect(changeSwitchNameOf({ window: 'last12months' }, firstDay, 'en-GB')).toBe(
      'Compare to the previous 12 months',
    )
  })

  test('a young channel’s Last 12 months gives the months before its actual start', () => {
    const young = { lastProcessedDay: '2026-12-12', creationDay: '2026-05-03' }
    expect([
      changeSwitchNameOf({ window: 'last12months' }, young, 'en-GB'),
      changeSwitchDatesOf({ window: 'last12months' }, young, 'en-GB'),
    ]).toEqual(['Compare to the previous 12 months', '3 May 2025 to 2 May 2026'])
  })

  // stillstats#595: a hand-edited address takes any four-digit year. An earlier range that starts
  // before the year 1 gave dates with no era, or threw as the switch's name was written.
  test.each([
    { from: '0000-01-01', to: '0000-12-31' },
    { from: '0001-01-01', to: '2026-12-12' },
    { from: '0001-01-03', to: '0001-01-05' },
    { from: '1013-01-01', to: '2026-12-12' },
  ])(
    'a custom range from $from to $to, whose earlier range starts before the year 1, has no switch',
    (range) => {
      const choice: WindowChoice = { window: 'custom', range }
      const bounds = channelBounds('2026-12-12')
      expect(changeSwitchNameOf(choice, bounds, 'en-GB')).toBeNull()
      expect(changeSwitchDatesOf(choice, bounds, 'en-GB')).toBeNull()
    },
  )

  test('an earlier range from the first day of the year 1 keeps its switch', () => {
    const choice: WindowChoice = {
      window: 'custom',
      range: { from: '0001-01-04', to: '0001-01-06' },
    }
    expect(changeSwitchDatesOf(choice, channelBounds('2026-12-12'), 'en-GB')).toBe(
      '1 to 3 January 1',
    )
  })
})

/** An earlier answer with views of 1,000 and the impressions history the case gives. */
function earlierOf(
  from: string,
  to: string,
  match: ChannelSummaryEarlier['match'],
): ChannelSummaryEarlier {
  return {
    from,
    to,
    ...(match ? { match } : {}),
    totals: {
      engagedViews: 1000,
      views: 1000,
      estimatedMinutesWatched: 600,
      subscribersGained: 40,
      averageViewDuration: 200,
      revenue: { refusal: 'consent_missing' },
      history: { refusal: 'history_not_held' },
    },
  }
}

/** A card whose earlier range has no figure to set against, as average view duration with no views. */
const noEarlierFigure = { ...countChangeOf('views', 1200), earlierOf: () => null }

describe('the cards and the legend name the earlier period the same way (stillstats#533)', () => {
  test.for([
    ['a year', earlierOf('2024-01-01', '2024-12-31', { by: 'year' }), '2024', '2024'],
    [
      'a month',
      earlierOf('2026-10-01', '2026-10-31', { by: 'month' }),
      'October 2026',
      'October 2026',
    ],
    [
      'a year to date',
      earlierOf('2025-01-01', '2025-12-12', { by: 'yearToDate' }),
      '2025 through 12 Dec',
      '2025 through 12 Dec',
    ],
    [
      'a part of a month',
      earlierOf('2026-11-01', '2026-11-12', { by: 'monthStart' }),
      'November’s first 12 days',
      'November’s first 12 days',
    ],
    [
      'rolling months',
      earlierOf('2024-12-13', '2025-12-12', { by: 'months', months: 12 }),
      'the previous 12 months',
      'Previous 12 months',
    ],
    [
      'equal days',
      earlierOf('2026-10-18', '2026-11-14', undefined),
      'the previous 28 days',
      'Previous 28 days',
    ],
  ] as const)('%s: "%s"', ([_case, earlier, words, legend]) => {
    expect([
      changeLineOf(earlier, countChangeOf('views', 1200), 'en-GB').spoken,
      changeLineOf(earlier, impressionsChangeOf(10), 'en-GB').spoken,
      changeLineOf(
        {
          from: earlier.from,
          to: earlier.to,
          ...(earlier.match ? { match: earlier.match } : {}),
          refusal: 'too_new',
        },
        countChangeOf('views', 1200),
        'en-GB',
      ).spoken,
      changeLineOf(
        {
          from: earlier.from,
          to: earlier.to,
          ...(earlier.match ? { match: earlier.match } : {}),
          refusal: 'google_failed',
        },
        countChangeOf('views', 1200),
        'en-GB',
      ).spoken,
      changeLineOf(earlier, noEarlierFigure, 'en-GB').spoken,
      earlierWordsOf(earlier, 'en-GB').title,
    ]).toEqual([
      `Up 20.0%, 200 more than ${words}`,
      `No stored history for ${words}`,
      `Channel is newer than ${words}`,
      `${legend} unavailable`,
      `No figure for ${words}`,
      legend,
    ])
  })

  test.for([
    ['th-TH', '2024', 'ตุลาคม 2026', '2025 through 12 ธ.ค.', 'พฤศจิกายน’s first 12 days'],
    ['fa-IR', '۲۰۲۴', 'اکتبر ۲۰۲۶', '۲۰۲۵ through ۱۲ دسامبر', 'نوامبر’s first ۱۲ days'],
  ] as const)(
    'in %s, whose own calendar has other years or months, the name keeps the Gregorian period',
    ([locale, ...names]) => {
      expect([
        earlierWordsOf(earlierOf('2024-01-01', '2024-12-31', { by: 'year' }), locale).title,
        earlierWordsOf(earlierOf('2026-10-01', '2026-10-31', { by: 'month' }), locale).title,
        earlierWordsOf(earlierOf('2025-01-01', '2025-12-12', { by: 'yearToDate' }), locale).title,
        earlierWordsOf(earlierOf('2026-11-01', '2026-11-12', { by: 'monthStart' }), locale).title,
      ]).toEqual(names)
    },
  )
})
