// @vitest-environment happy-dom
// Limits: a fake summary exercises the app's hover text and table cells. This checks neither
// layout nor the drawn line's pixels. Check those in Chrome on a grouped summary.
import { expect, test } from 'vitest'
import { periodsOf } from '../../../../apps/web/src/chart-grouping.ts'
import { installFakeApi, renderApp } from '../../../../apps/web/src/fake-api.ts'
import { stackedSeries } from '../../../../apps/web/src/metric-plot.ts'
import { daysOf, readingAt } from '../../../../apps/web/src/summary-charts-fixture.ts'

test.each([
  ['week', 1740, '29:00'],
  ['month', 900, '15:00'],
  ['quarter', (1396 * 60) / 90, '15:31'],
] as const)(
  'the newest %s row carries the duration shown on the chart',
  async (group, seconds, text) => {
    const api = installFakeApi({ chartChoice: ['averageViewDuration'] })
    const days = daysOf('2026-01-01', 180).map((day) => ({
      ...day,
      views: 4,
      engagedViews: 1,
      estimatedMinutesWatched: Number(day.day.slice(8)),
      averageViewDuration: 999,
    }))
    api.summaryDays = days
    const app = await renderApp(`?window=lifetime&group=${group}`)
    try {
      const last = periodsOf(days, group).at(-1)
      const series = stackedSeries.averageViewDuration[0]
      if (!last || !series) throw new Error('Missing duration point or series')
      expect(series.numberOf(last.point)).toBe(seconds)
      expect(await readingAt(app.container, 'Average view duration', -1)).toContain(text)
      const table = app.container.querySelector('.numbers-table table')
      const row = table?.querySelector('tbody tr')
      if (!table || !row) throw new Error('Missing numbers table or row')
      const headings = [...table.querySelectorAll('thead th')].map((th) => th.textContent?.trim())
      const cells = [...row.querySelectorAll('th, td')].map((cell) => cell.textContent)
      expect(cells.slice(1), JSON.stringify({ headings, cells })).toContain(text)
    } finally {
      app.unmount()
      localStorage.clear()
    }
  },
)
