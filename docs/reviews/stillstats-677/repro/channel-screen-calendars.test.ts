import { expect, test } from 'vitest'
import {
  changeSwitchDatesOf,
  changeSwitchNameOf,
  earlierLineNameOf,
} from '../../../../apps/web/src/card-change.ts'
import { periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import {
  earlierPeriodsOf,
  pairedHoverOf,
  pairedPointsOf,
  pairedSlotsOf,
} from '../../../../apps/web/src/chart-pairing.ts'
import { metricChartsOf } from '../../../../apps/web/src/metric-charts.ts'
import { daysOf } from '../../../../apps/web/src/summary-charts-fixture.ts'
import { viewsCardOf } from '../../../../apps/web/src/views-chart.ts'

const bounds = { lastProcessedDay: '2026-10-13', creationDay: '2019-03-01' }

/** The year a text ends its month with, "2569" or "2026". */
const yearIn = (text: string | null | undefined) => /\d{4}/.exec(text ?? '')?.[0]

test.for(['en-US', 'th-TH'])(
  'the Change switch and the dates under it name the same year in %s',
  (locale) => {
    const choice = { window: 'custom', range: { from: '2026-09-01', to: '2026-09-30' } } as const
    const name = changeSwitchNameOf(choice, bounds, locale)
    expect(yearIn(name)).toBeDefined()
    expect(yearIn(name)).toBe(yearIn(changeSwitchDatesOf(choice, bounds, locale)))
  },
)

test.for(['en-US', 'th-TH'])(
  "a chart's legend and its hover card name the earlier year the same way in %s",
  (locale) => {
    const match = { by: 'year' } as const
    const days = daysOf('2025-01-01', 365, () => ({ engagedViews: 1 }))
    const before = daysOf('2024-01-01', 366, () => ({ engagedViews: 1 }))
    const periods = periodsOf(days, 'month')
    const earlier = earlierPeriodsOf(before, days, 'month', match)
    const drawn = (of: typeof periods) => {
      const chart = metricChartsOf(
        of.map(({ point }) => point),
        'daily',
      )
      if (!chart) throw new Error('No chart')
      return chart.points
    }
    const [first] = pairedPointsOf(
      pairedSlotsOf(periods, earlier, match),
      periods,
      drawn(periods),
      earlier,
      drawn(earlier),
    )
    if (!first) throw new Error('No point')
    const legend = earlierLineNameOf(
      { from: '2024-01-01', to: '2024-12-31', match } as Parameters<typeof earlierLineNameOf>[0],
      locale,
    )
    const labels = pairedHoverOf(first, viewsCardOf, legend, match, false, locale).values.map(
      ({ label }) => label,
    )
    expect(yearIn(legend)).toBeDefined()
    expect(labels.map(yearIn)).toContain(yearIn(legend))
  },
)
