// stillstats#336 adversarial pass — Finding 3 repro (pre-existing, untouched: signed zero percent).
// Run from the repo root:
//   pnpm exec vitest run --config docs/reviews/stillstats-336/repro/vitest.config.ts --root . signed-zero-percent
import type { ChannelSummaryEarlier } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import {
  changeLineOf,
  changeTextAt,
  countChangeOf,
  revenueChangeOf,
} from '../../../../apps/web/src/card-change.ts'

const earlier: ChannelSummaryEarlier = {
  from: '2026-08-10',
  to: '2026-09-06',
  totals: {
    engagedViews: 10_000,
    views: 10_000,
    estimatedMinutesWatched: 600,
    subscribersGained: 100,
    averageViewDuration: 60,
    revenue: { estimatedRevenue: 25, currency: 'USD' },
  },
}

describe('Finding 3 (pre-existing, untouched): non-zero diff whose percent rounds to 0.0% shows signed zero percent', () => {
  test('revenue ±$0.01 on $25.00 and views ±1 on 10,000 do not show (+0.0%) or (−0.0%)', () => {
    const revUp = changeLineOf(earlier, revenueChangeOf(25.01, 'USD'), 'en-US')
    const revDown = changeLineOf(earlier, revenueChangeOf(24.99, 'USD'), 'en-US')
    const viewsDown = changeLineOf(earlier, countChangeOf('engagedViews', 9_999), 'en-US')

    expect({
      revUp: revUp.text,
      revUpNarrow3: changeTextAt(revUp, 3),
      revDown: revDown.text,
      revDownNarrow3: changeTextAt(revDown, 3),
      viewsDown: viewsDown.text,
    }).toEqual({
      revUp: '+$0.01 (0.0%)',
      revUpNarrow3: '(0.0%)',
      revDown: '−$0.01 (0.0%)',
      revDownNarrow3: '(0.0%)',
      viewsDown: '−1 (0.0%)',
    })
  })
})
