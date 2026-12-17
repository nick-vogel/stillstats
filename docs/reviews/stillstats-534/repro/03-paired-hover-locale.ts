// Proof for Finding 3: pairedHoverOf accepts `locale?: string` and passes it to `spanOf`,
// `earlierLabelOf`, and `noMatchingOf`, but drops it on both `periodNameOf` calls (lines 261 and
// 291) and on `periodHoverOf` (line 275), producing mixed-locale hover cards.
//
// Run from repo root:
//   node --experimental-strip-types docs/reviews/stillstats-534/repro/03-paired-hover-locale.ts
import assert from 'node:assert/strict'
import { periodNameOf, periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import {
  earlierPeriodsOf,
  pairedHoverOf,
  pairedPointsOf,
  pairedSlotsOf,
} from '../../../../apps/web/src/chart-pairing.ts'
import { metricChartsOf } from '../../../../apps/web/src/metric-charts.ts'
import { viewsCardOf } from '../../../../apps/web/src/views-chart.ts'
import {
  addDays,
  type ChannelDay,
  daysFrom,
  type EarlierMatch,
} from '../../../../packages/api-types/src/index.ts'

function makeDays(from: string, to: string): ChannelDay[] {
  const count = daysFrom(from, to) + 1
  return Array.from({ length: count }, (_, i) => ({
    day: addDays(from, i),
    engagedViews: 10 + i,
    views: 20 + i,
    estimatedMinutesWatched: 30,
  }))
}

const locale = 'de-DE'
const selected = makeDays('2025-10-14', '2026-10-13')
const earlier = makeDays('2024-10-14', '2025-10-13')
const match: EarlierMatch = { by: 'months', months: 12 }
const periods = periodsOf(selected, 'month')
const earlierPeriods = earlierPeriodsOf(earlier, selected, 'month', match)
const slots = pairedSlotsOf(periods, earlierPeriods, match)
const own = metricChartsOf(
  periods.map(({ point }) => point),
  'daily',
)
const before = metricChartsOf(
  earlierPeriods.map(({ point }) => point),
  'daily',
)
if (!own || !before) throw new Error('Expected charts')

const points = pairedPointsOf(slots, periods, own.points, earlierPeriods, before.points)
const firstPoint = points[0]
const firstPeriod = periods[0]
if (!firstPoint || !firstPeriod) throw new Error('Expected first point')

const card = pairedHoverOf(
  firstPoint,
  (day) => viewsCardOf(day, locale),
  'Previous 12 months',
  match,
  false,
  locale,
)

const expectedTitle = periodNameOf(firstPeriod, locale)
assert.equal(
  card.title,
  expectedTitle,
  `Expected de-DE title "${expectedTitle}", got "${card.title}" beside earlier label "${card.values[3]?.label}"`,
)
