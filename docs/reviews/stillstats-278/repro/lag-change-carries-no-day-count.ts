// Run from the repo root:
//
//   node docs/reviews/stillstats-278/repro/lag-change-carries-no-day-count.ts
//
// A paid channel on Last 28 days whose stored history holds the range's first 25 days and no later
// day: the history's lag at the range's end. The API then counts the earlier range's first 25 days
// (`earlierHistoryDaysOf`), and the cards compare 25 days with 25 days. The decision on
// stillstats#278 of 2026-12-09 rests on "The card already carries 'N of M days'". This reads the
// impressions and CTR cards the real `summaryViewOf` builds and fails when a card shows a change
// and no "25 of 28 days". Exit 0 when both cards carry the count, 1 when one does not.
import { summaryViewOf } from '../../../../apps/web/src/channel-summary.ts'
import { addDays, type ChannelSummaryAnswer } from '../../../../packages/api-types/src/index.ts'

const first = '2026-10-01'
const held = 25
const answer: ChannelSummaryAnswer = {
  window: 'last28',
  format: 'all',
  engagedViews: 280,
  views: 336,
  estimatedMinutesWatched: 140,
  subscribersGained: 3,
  averageViewDuration: 212,
  revenue: { refusal: 'consent_missing' },
  daily: Array.from({ length: 28 }, (_, index) => ({
    day: addDays(first, index),
    engagedViews: 10,
    views: 12,
    estimatedMinutesWatched: 5,
    subscribersGained: 0,
    subscribersLost: 0,
    ...(index < held ? { impressions: 100, ctr: 0.05 } : {}),
  })),
  uploads: [],
  fetchedAt: '2026-10-30T00:00:00.000Z',
  history: {
    impressions: 100 * held,
    ctr: 0.05,
    firstDay: '2026-08-01',
    newestDay: addDays(first, held - 1),
  },
  earlier: {
    from: '2026-09-03',
    to: '2026-09-30',
    totals: {
      engagedViews: 250,
      views: 300,
      estimatedMinutesWatched: 120,
      subscribersGained: 2,
      averageViewDuration: 200,
      revenue: { refusal: 'consent_missing' },
      // The earlier range's first 25 days, as the API counts them while the history lags.
      history: { impressions: 2000, ctr: 0.04 },
    },
  },
} as ChannelSummaryAnswer

const view = summaryViewOf(answer, 'en-US', { compare: true })
if (view.kind !== 'figures') throw new Error('The summary did not land its figures')
let missing = 0
for (const type of ['impressions', 'ctr'] as const) {
  const card = view.cards.find((one) => one.type === type)
  if (!card?.change) throw new Error(`The ${type} card shows no change`)
  const counted = card.detail === `${held} of 28 days`
  if (!counted) missing += 1
  console.log(
    `${counted ? 'PASS' : 'FAIL'} ${type}: figure "${card.text}", change "${card.change.text}", read as "${card.change.spoken}", smaller line ${card.detail === undefined ? 'none' : `"${card.detail}"`}`,
  )
}
console.log(`The note on the stored history, behind the cards' info button: "${view.historyNote}"`)
process.exit(missing > 0 ? 1 : 0)
