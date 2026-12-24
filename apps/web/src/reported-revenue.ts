import type { ChannelDay, ListedChannel } from '@creator-analytics/api-types'
import { revenueReportedIn } from './cards.ts'
import { revenueConsentExpectedOf } from './revenue.ts'

type RevenueDays = Pick<ChannelDay, 'estimatedRevenue'>[]

// Whether an answer on this page load reported revenue for each channel, by the channel's id. A
// channel that reported some keeps it, as a window or a format with none does not say the next has
// none.
const reportedRevenue = new Map<string, boolean>()

/** Remembers whether the days of a channel summary of `channelId` report revenue. */
export function rememberRevenueOf(channelId: string, days: RevenueDays): void {
  reportedRevenue.set(channelId, reportedRevenue.get(channelId) === true || revenueReportedIn(days))
}

/**
 * Whether the page expects what shows only over reported revenue, before the answer lands: with
 * the channel's revenue consent (`revenueConsentExpectedOf`), unless its summaries on this page load
 * reported none, as for a channel outside the YouTube Partner Program.
 */
export function revenueExpectedFor(channel: ListedChannel | null): boolean {
  if (!revenueConsentExpectedOf(channel)) return false
  return channel === null || reportedRevenue.get(channel.id) !== false
}
