// Finding 1 of pre-pr-review-1.md: under Week, a period's name carries no year, so over a range
// longer than a year the reader cannot tell which year a row is, and over five years or more
// two rows of the numbers table carry the same name.
//
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-249/repro/vitest.config.ts --root . week-names
//
// The names are read off the numbers table's rows (`viewsTableOf`) in en-GB, the locale the
// ticket's examples are written in. No DOM is needed: the row's name is the text the table shows.

import { expect, test } from 'vitest'
import { periodNameOf, periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import { viewsTableOf } from '../../../../apps/web/src/numbers-table.ts'
import { addDays, type ChannelDay } from '../../../../packages/api-types/src/index.ts'

// A lifetime range: 2019-02-28, the fake API's creation day, to 2026-12-03.
const days: ChannelDay[] = Array.from({ length: 2836 }, (_, i) => ({
  day: addDays('2019-02-28', i),
  engagedViews: i,
  views: i,
  estimatedMinutesWatched: i,
}))
const total = { engagedViews: 0, views: 0, estimatedMinutesWatched: 0 }
const periods = periodsOf(days, 'week')

test('under Week on a lifetime range, no two rows of the numbers table share a name', () => {
  const { rows } = viewsTableOf(
    periods,
    total,
    { column: 'engagedViews', direction: 'descending' },
    'en-GB',
  )
  const keysByName = new Map<string, string[]>()
  for (const { day: name, key } of rows)
    keysByName.set(name, [...(keysByName.get(name) ?? []), key])
  const shared = [...keysByName].filter(([, keys]) => keys.length > 1)

  expect(rows).toHaveLength(406)
  expect(shared).toEqual([])
})

test('under Week, the x axis names the year of its first and last period, as it does under Day', () => {
  const first = periodNameOf(periods[0] as (typeof periods)[number], 'en-GB')
  const last = periodNameOf(periods.at(-1) as (typeof periods)[number], 'en-GB')

  expect([first.includes('2019'), last.includes('2026')]).toEqual([true, true])
})
