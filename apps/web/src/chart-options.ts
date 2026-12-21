import type { ChartGrouping, ChartMode } from '@creator-analytics/api-types'
import { metricChartsText } from './metric-charts.ts'

// Drafts for Nick's word-for-word approval on stillstats#572's pull request (#568, decision 5).
// "Group by", "Show numbers as", "Daily" and "Running total" are approved already and come from
// their own modules. Change these only with Nick.
export const chartOptionsText = {
  title: 'Chart options',
  showCharts: 'Show charts',
  done: 'Done',
  closeName: 'Close chart options',
  /** The button's grouping word for each grouping other than Day, which the mode names instead. */
  periods: { week: 'Weekly', month: 'Monthly', quarter: 'Quarterly' } satisfies Record<
    Exclude<ChartGrouping, 'day'>,
    string
  >,
  /** Between the grouping and "Running total" when both apply. */
  separator: ' · ',
  /** The button's spoken name: the sheet's title, then what the button shows. */
  buttonName: (shown: string) => `Chart options, ${shown}`,
} as const

/**
 * The text and spoken name of the button on the chart heading that opens Chart options on a phone
 * (stillstats#572): the grouping in force while "Group by" shows and it is not Day, such as
 * "Monthly", with " · Running total" after it while the charts draw a running total, as
 * "Quarterly · Running total". With Day in force, or no "Group by" at all as on one video, it names
 * the mode alone, "Daily" or "Running total", so it never says "Daily · Running total". A saved
 * running total that the charts do not draw (`modesShown` false, as over the rates alone, where they
 * draw daily) is not named. The spoken name puts the sheet's title first: "Chart options, Monthly".
 */
export function chartOptionsButtonOf({
  grouping,
  groupingShown,
  mode,
  modesShown,
}: {
  grouping: ChartGrouping
  groupingShown: boolean
  mode: ChartMode
  modesShown: boolean
}): { text: string; name: string } {
  const running = modesShown && mode === 'aggregate'
  const period = groupingShown && grouping !== 'day' ? chartOptionsText.periods[grouping] : null
  const text =
    period === null
      ? metricChartsText.modes[running ? 'aggregate' : 'daily']
      : running
        ? `${period}${chartOptionsText.separator}${metricChartsText.modes.aggregate}`
        : period
  return { text, name: chartOptionsText.buttonName(text) }
}
