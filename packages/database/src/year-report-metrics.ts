import { sql } from 'drizzle-orm'
import { check, text, timestamp } from 'drizzle-orm/pg-core'
import { channelOwned } from './channel-owned.ts'

// The set is written out here because this package does not depend on the API types. The API's
// test of a choice of all twelve metrics keeps the two in step.
const yearReportMetrics = [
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

/**
 * The metrics a channel's Year report shows, one row per channel, written by any member of the
 * channel. A missing row means the channel never chose, which is not the same as a choice of the
 * defaults: those depend on whether the channel has revenue to show. It holds metric names only,
 * never a number, and it cascades from its channel.
 */
export const yearReportMetricChoices = channelOwned(
  'year_report_metrics',
  {
    metrics: text('metrics').array().notNull().$type<(typeof yearReportMetrics)[number][]>(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  {
    onePerChannel: true,
    extraConfig: (t) => [
      check(
        'year_report_metrics_metrics',
        sql`cardinality(${t.metrics}) > 0 and ${t.metrics} <@ array[${sql.raw(
          yearReportMetrics.map((metric) => `'${metric}'`).join(', '),
        )}]::text[]`,
      ),
    ],
  },
)
