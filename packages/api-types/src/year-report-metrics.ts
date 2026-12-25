/**
 * The metrics the Year report can show, in the order it shows them. Each is named as Google's
 * Analytics API names it, but two that Google does not report as one metric: `rpm`, the revenue per
 * 1,000 engaged views (stillstats#698), and `netSubscribers`, the subscribers gained less those lost.
 */
export const yearReportMetrics = [
  'estimatedRevenue',
  'engagedViews',
  'estimatedMinutesWatched',
  'rpm',
  'views',
  'netSubscribers',
  'averageViewDuration',
  'averageViewPercentage',
  'likes',
  'comments',
  'shares',
  'subscribersGained',
] as const

export type YearReportMetric = (typeof yearReportMetrics)[number]

const isYearReportMetric = (item: unknown): item is YearReportMetric =>
  (yearReportMetrics as readonly unknown[]).includes(item)

/**
 * The choice in the body of PUT /api/channels/:channelId/year-report-metrics, `{ metrics: [...] }`
 * and no other key: at least one metric, answered in the fixed order, each once. Undefined for an
 * empty list, an unknown name or any other shape.
 */
export const yearReportChoiceOf = (body: unknown): YearReportMetric[] | undefined => {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  const { metrics, ...others } = body as { metrics?: unknown }
  if (Object.keys(others).length > 0) return undefined
  if (!Array.isArray(metrics) || metrics.length === 0) return undefined
  if (!metrics.every(isYearReportMetric)) return undefined
  return yearReportMetrics.filter((metric) => metrics.includes(metric))
}

/** GET /api/channels/:channelId/year-report-metrics: the channel's stored choice. */
export interface YearReportMetricsAnswer {
  /**
   * In the fixed order, at least one. Null when the channel has stored no choice: the web app then
   * picks the defaults, which depend on whether the channel has revenue to show. A stored choice
   * equal to those defaults is a list like any other.
   */
  metrics: YearReportMetric[] | null
}

/** PUT /api/channels/:channelId/year-report-metrics: the choice as stored, in the fixed order. */
export interface YearReportMetricsSavedAnswer {
  metrics: YearReportMetric[]
}
