import { cardTypes, type Layout, type Metric } from '@creator-analytics/api-types'

/** The metric type lives with the card catalog, which says which metrics each card puts in the set. */
export type { Metric }

/** The metrics a screen shows. A screen asks whether a metric is in it, never which view is on. */
export type MetricSet = ReadonlySet<Metric>

// Each membership's one set, under its metrics sorted and joined, so a set read twice is the same
// object and a screen's dependency list never sees a new one for the same metrics.
const internedSets = new Map<string, MetricSet>()

function internedSetOf(metrics: Iterable<Metric>): MetricSet {
  const set: MetricSet = new Set(metrics)
  const key = [...set].sort().join(',')
  const known = internedSets.get(key)
  if (known) return known
  internedSets.set(key, set)
  return set
}

/**
 * Every metric, the set Everything holds with every release flag off, as a user with no layout
 * reads it (`layoutOf`). The Average viewed card's `averageViewPercentage` joins Everything only
 * with `release_average_viewed` on (stillstats#634), and joins this set when that flag goes. One
 * object, so a set read twice is the same set.
 */
export const everyMetric: MetricSet = internedSetOf([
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
export const revenueAlone: MetricSet = internedSetOf(['revenue'])

/**
 * The metric set a layout holds: every metric its cards put in it, read from the card catalog. It
 * is never stored, so the cards and the set cannot disagree. One membership is always the same
 * object, `everyMetric` and `revenueAlone` among them.
 */
export function metricSetOfLayout(layout: Layout): MetricSet {
  return internedSetOf(layout.cards.flatMap(({ type }) => cardTypes[type].metrics))
}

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

const audienceAlone: ScreenSwitches = { audience: true, retention: false }
const retentionAlone: ScreenSwitches = { audience: false, retention: true }

/** A layout's Audience and Retention switches, as one of four shared values. */
export function screenSwitchesOfLayout({ audience, retention }: Layout): ScreenSwitches {
  if (audience) return retention ? bothScreens : audienceAlone
  return retention ? retentionAlone : noScreens
}
