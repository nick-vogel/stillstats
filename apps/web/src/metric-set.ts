/**
 * A metric the screens can show, under the key the code already gives it: the chart card and the
 * video list's column name watch time `watchTime`.
 */
export type Metric =
  | 'engagedViews'
  | 'views'
  | 'watchTime'
  | 'revenue'
  | 'subscribersGained'
  | 'impressions'
  | 'ctr'
  | 'averageViewDuration'

/** The metrics a screen shows. A screen asks whether a metric is in it, never which view is on. */
export type MetricSet = ReadonlySet<Metric>

/** Every metric, the set Everything holds. One object, so a set read twice is the same set. */
export const everyMetric: MetricSet = new Set<Metric>([
  'engagedViews',
  'views',
  'watchTime',
  'revenue',
  'subscribersGained',
  'impressions',
  'ctr',
  'averageViewDuration',
])

/** Revenue alone, the set Revenue only holds. One object, so a set read twice is the same set. */
export const revenueAlone: MetricSet = new Set<Metric>(['revenue'])

/** Whether RPM shows: it is revenue per 1,000 engaged views, so it needs both in the set. */
export function rpmShownIn(metrics: MetricSet): boolean {
  return metrics.has('revenue') && metrics.has('engagedViews')
}

/** Whether the set holds the stored history's impressions or its CTR. */
export function historyShownIn(metrics: MetricSet): boolean {
  return metrics.has('impressions') || metrics.has('ctr')
}

/**
 * Whether the nav offers the Audience screen and the Retention screen, each on its own. They are
 * screens, not metrics, so they sit beside the metric set rather than in it.
 */
export interface ScreenSwitches {
  readonly audience: boolean
  readonly retention: boolean
}

/** Both screens on, as Everything has them. One object, so switches read twice are the same. */
export const bothScreens: ScreenSwitches = { audience: true, retention: true }

/** Both screens off, as Revenue only has them. One object, so switches read twice are the same. */
export const noScreens: ScreenSwitches = { audience: false, retention: false }
