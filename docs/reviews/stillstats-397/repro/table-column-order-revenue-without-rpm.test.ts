import type { ChannelDay } from '@creator-analytics/api-types'
import { describe, expect, test } from 'vitest'
import { periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import {
  defaultViewsSort,
  tableColumnOrderOf,
  viewsTableOf,
} from '../../../../apps/web/src/numbers-table.ts'

describe('tableColumnOrderOf keeps RPM and revenue sources right after revenue when rpm is omitted from a partial chart list', () => {
  test('tableColumnOrderOf keeps rpm and revenue sources right after estimatedRevenue when charts omits rpm', () => {
    expect(tableColumnOrderOf(['revenue', 'engagedViews', 'watchTime'])).toEqual([
      'estimatedRevenue',
      'rpm',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
      'engagedViews',
      'views',
      'estimatedMinutesWatched',
      'impressions',
      'ctr',
    ])
  })

  test('viewsTableOf with sources shown keeps revenue sources right after estimatedRevenue for a partial order without rpm', () => {
    const days: ChannelDay[] = [
      {
        day: '2026-09-01',
        engagedViews: 1000,
        views: 1200,
        estimatedMinutesWatched: 300,
        estimatedRevenue: 10,
        estimatedAdRevenue: 6,
        estimatedRedPartnerRevenue: 3,
      },
    ]
    const total = {
      engagedViews: 1000,
      views: 1200,
      estimatedMinutesWatched: 300,
      estimatedRevenue: 10,
      estimatedAdRevenue: 6,
      estimatedRedPartnerRevenue: 3,
      currency: 'USD' as const,
    }

    const table = viewsTableOf(periodsOf(days, 'day'), total, defaultViewsSort, 'en-US', {
      sources: true,
      metrics: new Set(['revenue', 'watchTime'] as const),
      order: ['revenue', 'watchTime'],
    })

    expect(table.columns).toEqual([
      'day',
      'estimatedRevenue',
      'estimatedAdRevenue',
      'estimatedRedPartnerRevenue',
      'otherSources',
      'estimatedMinutesWatched',
    ])
  })
})
