import type { DateRange, ReadDefinition } from '../read-definition.ts'
import { channelBreakdownRead } from './channel-breakdowns.ts'
import type { EngagedViewsAndViews } from './one-video.ts'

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
export const channelUsStates: ReadDefinition<DateRange, UsStateNumbers> = channelBreakdownRead(
  'channelUsStates',
  'province',
  'country==US',
)
