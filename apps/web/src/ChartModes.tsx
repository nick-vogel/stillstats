import { type ChartGrouping, type ChartMode, chartModes } from '@creator-analytics/api-types'
import { track } from './analytics.ts'
import {
  chartGroupingChangedEvent,
  chartGroupingText,
  groupingInForceOf,
  groupingOptionsOf,
} from './chart-grouping.ts'
import { metricChartsText } from './metric-charts.ts'
import { chartGroupingOf, chartModeOf, usePreferences } from './preferences.ts'
import { type Navigate, type Route, routeWithChartGrouping, routeWithChartMode } from './route.ts'
import { SegmentedControl } from './SegmentedControl.tsx'
import { chartModeChangedEvent } from './views-chart.ts'

/**
 * The charts' mode, daily or running total: the address's, then the saved preference, then daily
 * (`chartModeOf`), and a change of it, which saves the preference, writes the address and sends
 * `views_chart_mode_changed`, together. Every chart that obeys "Show numbers as" shares it.
 */
export function useChartMode(route: Route, navigate: Navigate) {
  const { saved, save } = usePreferences()
  const mode = chartModeOf(route, saved)

  function changeMode(next: ChartMode) {
    if (next === mode) return
    save({ chartMode: next })
    navigate(routeWithChartMode(route, next))
    track(chartModeChangedEvent(next))
  }

  return { mode, changeMode }
}

/**
 * The "Show numbers as" toggle: one button per mode, the mode in force pressed. Named by its own
 * spoken name, or with `labelledBy` by the visible label that id names, as in the phone's Chart
 * options sheet (stillstats#572).
 */
export function ChartModes({
  mode,
  onChange,
  labelledBy,
}: {
  mode: ChartMode
  onChange: (mode: ChartMode) => void
  labelledBy?: string | undefined
}) {
  return (
    <fieldset
      className="metric-charts-modes"
      aria-label={labelledBy ? undefined : metricChartsText.modesLabel}
      aria-labelledby={labelledBy}
    >
      {chartModes.map((each) => (
        <button
          key={each}
          type="button"
          className="button button-quiet"
          aria-pressed={mode === each}
          onClick={() => onChange(each)}
        >
          {metricChartsText.modes[each]}
        </button>
      ))}
    </fieldset>
  )
}

/**
 * The charts' grouping in force over a range that offers `offered`: the address's, then the saved
 * preference, then Day (`chartGroupingOf`), or the largest offered when the range cannot hold that
 * one, which leaves the saved preference as it is. A change saves the preference, writes the
 * address and sends `chart_grouping_changed` (stillstats#336), together.
 */
export function useChartGrouping(
  route: Route,
  navigate: Navigate,
  offered: readonly ChartGrouping[],
) {
  const { saved, save } = usePreferences()
  const grouping = groupingInForceOf(chartGroupingOf(route, saved), offered)

  function changeGrouping(next: ChartGrouping) {
    if (next === grouping) return
    save({ chartGrouping: next })
    navigate(routeWithChartGrouping(route, next))
    track(chartGroupingChangedEvent(next))
  }

  return { grouping, changeGrouping }
}

/** The "Group by" control: one segment per grouping the range offers. */
export function ChartGroupings({
  grouping,
  offered,
  onChange,
}: {
  grouping: ChartGrouping
  offered: readonly ChartGrouping[]
  onChange: (grouping: ChartGrouping) => void
}) {
  return (
    <SegmentedControl
      label={chartGroupingText.label}
      value={grouping}
      options={groupingOptionsOf(offered)}
      onChange={onChange}
    />
  )
}
