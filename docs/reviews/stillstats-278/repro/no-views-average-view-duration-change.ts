// Run from the repo root:
//
//   node docs/reviews/stillstats-278/repro/no-views-average-view-duration-change.ts
//
// stillstats#278: "no views, so no average view duration", and with no earlier figure the change
// line is a single en dash. This reads the average view duration card the real `summaryViewOf`
// builds for a range with no views against an earlier range with views, and for the mirror, which
// the ticket names. It fails when the range with no views shows a difference in time. Exit 0 when
// that card shows no difference, 1 when it does.
import { summaryViewOf } from '../../../../apps/web/src/channel-summary.ts'
import type { ChannelSummaryAnswer } from '../../../../packages/api-types/src/index.ts'

const answerOf = (
  own: { views: number; averageViewDuration: number },
  before: { views: number; averageViewDuration: number },
): ChannelSummaryAnswer =>
  ({
    window: 'custom',
    format: 'all',
    engagedViews: own.views,
    estimatedMinutesWatched: 0,
    subscribersGained: 0,
    ...own,
    revenue: { refusal: 'consent_missing' },
    daily: [
      {
        day: '2026-10-02',
        engagedViews: own.views,
        views: own.views,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        subscribersLost: 0,
      },
    ],
    uploads: [],
    fetchedAt: '2026-10-05T00:00:00.000Z',
    earlier: {
      from: '2026-10-01',
      to: '2026-10-01',
      totals: {
        engagedViews: before.views,
        estimatedMinutesWatched: 0,
        subscribersGained: 0,
        ...before,
        revenue: { refusal: 'consent_missing' },
      },
    },
  }) as ChannelSummaryAnswer

const cardOf = (answer: ChannelSummaryAnswer) => {
  const view = summaryViewOf(answer, 'en-US', { compare: true })
  if (view.kind !== 'figures') throw new Error('The summary did not land its figures')
  const card = view.cards.find((one) => one.type === 'averageViewDuration')
  if (!card) throw new Error('The summary shows no average view duration card')
  return card
}

// Google omits the rows of a range with no data, which the API reads as a zero of each metric
// (packages/youtube-gateway/src/reads/channel-metrics.ts).
const none = { views: 0, averageViewDuration: 0 }
const some = { views: 40, averageViewDuration: 200 }
const mirror = cardOf(answerOf(some, none))
console.log(
  `mirror, views in the range and none in the earlier one: figure "${mirror.text}", change "${mirror.change?.text}", read as "${mirror.change?.spoken}"`,
)
const card = cardOf(answerOf(none, some))
const difference = card.change !== null && card.change !== undefined && card.change.text !== '–'
console.log(
  `${difference ? 'FAIL' : 'PASS'} no views in the range, views in the earlier one: figure "${card.text}", change ${card.change ? `"${card.change.text}", read as "${card.change.spoken}"` : 'none'}`,
)
process.exit(difference ? 1 : 0)
