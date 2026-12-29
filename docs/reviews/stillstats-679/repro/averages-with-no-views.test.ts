import { expect, test } from 'vitest'
import { yearCardsOf } from '../../../../apps/web/src/year-report.ts'
import {
  type YearReportAnswer,
  type YearTotals,
  yearDaysOf,
} from '../../../../packages/api-types/src/index.ts'

const channel = { creationDay: '2020-01-01', lastProcessedDay: '2026-12-28' }

function totals(views: number): YearTotals {
  return {
    views,
    engagedViews: views,
    estimatedMinutesWatched: views * 3,
    averageViewDuration: views === 0 ? 0 : 180,
    averageViewPercentage: views === 0 ? 0 : 42.5,
    likes: 0,
    comments: 0,
    shares: 0,
    subscribersGained: 0,
    subscribersLost: 0,
    revenue: { refusal: 'consent_missing' },
  }
}

const report: YearReportAnswer = {
  ...channel,
  selected: { ...yearDaysOf(2026, 2026, channel), totals: totals(0) },
  earlier: [{ ...yearDaysOf(2025, 2026, channel), totals: totals(900) }],
}

test.each(['averageViewDuration', 'averageViewPercentage'] as const)(
  'a year with no views has no %s, so its card shows no change from a year with views',
  (metric) => {
    const [shown] = yearCardsOf(report, [metric], 'en-US')
    expect(shown?.card.change).toBeNull()
  },
)
