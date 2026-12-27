import { type DateRange, hourMs, type ReadDefinition } from '../read-definition.ts'
import { channelRangeKeyOf } from './channel-metrics.ts'
import type { EngagedViewsAndViews } from './one-video.ts'
import { recordsOf } from './result-table.ts'

/**
 * By Google's `province`, ISO 3166-2 such as `US-CA`; `US-ZZ` for a state it could not identify.
 */
export type UsStateNumbers = Record<string, EngagedViewsAndViews>

/**
 * The whole channel's engaged views and views by US state over the range, in one query, filtered
 * to `country==US` as Google requires of a province query. Every format, never one: the request is
 * a bare range, because a live check on 2026-10-19 found Google answering wrong numbers under a
 * format filter, a state's engaged views far below what it answers with no filter. Google leaves
 * out states with few views, at limits it does not publish. A row of 0 engaged views and 0 views is
 * dropped: it is a state nobody watched from.
 */
export const channelUsStates: ReadDefinition<DateRange, UsStateNumbers> = {
  needs: ['yt-analytics.readonly'],
  cacheKey: (request) => channelRangeKeyOf('channelUsStates', request),
  cacheWindowMs: 6 * hourMs,
  async fetch(google, { startDate, endDate }) {
    const response = await google.analytics((api) =>
      api.reports.query({
        ids: 'channel==MINE',
        startDate,
        endDate,
        dimensions: 'province',
        filters: 'country==US',
        metrics: 'engagedViews,views',
      }),
    )
    return Object.fromEntries(
      recordsOf(response.data).flatMap((record) => {
        const engagedViews = Number(record.engagedViews ?? 0)
        const views = Number(record.views ?? 0)
        return engagedViews || views ? [[String(record.province), { engagedViews, views }]] : []
      }),
    )
  },
}
