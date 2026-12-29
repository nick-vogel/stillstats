import {
  type ChannelDay,
  type ChannelHistory,
  type CustomRange,
  daysFrom,
  type EarlierHistory,
  type EarlierHistoryRefusal,
  type EarlierRange,
  earlierDayMatching,
} from '@creator-analytics/api-types'
import { reachHistory, reachHistoryDays, type Scoped } from '@creator-analytics/database'
import { type Entitlement, entitlementOf, historyReadable } from '@creator-analytics/entitlements'
import { and, between, eq, max, min, sql } from 'drizzle-orm'
import { timedHistoryRead } from './request-timing.ts'
import { ctrOf, type SourceReach } from './video-history.ts'

type Reach = Omit<SourceReach, 'type'>

/** The videos a format's history counts, by ID, or every video of the channel for all formats. */
export type CountedVideos = string[] | 'all'

/**
 * The days the channel's history holds from `firstDay` to `lastDay`, each with the reach of the
 * `counted` videos, summed by day in SQL, zero on a held day with none, and their total.
 */
async function reachOver(
  tx: Scoped<'user'>,
  channelId: string,
  firstDay: string,
  lastDay: string,
  counted: CountedVideos,
): Promise<{ byDay: Map<string, Reach>; total: Reach }> {
  const heldDays = await tx.sql
    .select({ day: reachHistoryDays.day })
    .from(reachHistoryDays)
    .where(
      and(
        eq(reachHistoryDays.channelId, channelId),
        between(reachHistoryDays.day, firstDay, lastDay),
      ),
    )
  // `float8` for both sums: a whole channel's impressions on a day can pass a 32-bit integer, and
  // the driver reads a bigint as text.
  const rows = await tx.sql
    .select({
      day: reachHistory.day,
      impressions: sql<number>`sum(${reachHistory.impressions})::float8`,
      clicks: sql<number>`sum(${reachHistory.impressions} * ${reachHistory.ctr})::float8`,
    })
    .from(reachHistory)
    .where(
      and(
        eq(reachHistory.channelId, channelId),
        between(reachHistory.day, firstDay, lastDay),
        counted === 'all'
          ? undefined
          : sql`${reachHistory.videoId} = any(${sql.param(counted)}::text[])`,
      ),
    )
    .groupBy(reachHistory.day)

  const byDay = new Map<string, Reach>(
    heldDays.map(({ day }) => [day, { impressions: 0, clicks: 0 }]),
  )
  const total: Reach = { impressions: 0, clicks: 0 }
  for (const row of rows) {
    if (!byDay.has(row.day)) continue
    byDay.set(row.day, { impressions: row.impressions, clicks: row.clicks })
    total.impressions += row.impressions
    total.clicks += row.clicks
  }
  return { byDay, total }
}

/**
 * A paid or an ended channel's history over the summary's days (`daily`, oldest first): the range's
 * totals and channel CTR, its first and newest day, an ended channel's purge date, and the days
 * with their numbers laid on each day it holds. `counted` is the videos the summary's format
 * counts. Undefined, with the days as given, for a free channel, an ended one past its purge date,
 * or one whose history holds no day yet, which is `pending` on a paid channel alone: an ended one
 * gets no more reports. Its time goes to the request's timing.
 */
export async function withHistoryOf<Day extends ChannelDay>(
  tx: Scoped<'user'>,
  channelId: string,
  daily: Day[],
  counted: CountedVideos,
): Promise<{ history: ChannelHistory | undefined; pending: boolean; daily: Day[] }> {
  const entitlement = await entitlementOf(tx, channelId)
  if (!historyReadable(entitlement)) return { history: undefined, pending: false, daily }
  return timedHistoryRead(() => withReadableHistoryOf(tx, channelId, entitlement, daily, counted))
}

/** `withHistoryOf`, once the channel's history is known to be readable. */
async function withReadableHistoryOf<Day extends ChannelDay>(
  tx: Scoped<'user'>,
  channelId: string,
  entitlement: Entitlement,
  daily: Day[],
  counted: CountedVideos,
): Promise<{ history: ChannelHistory | undefined; pending: boolean; daily: Day[] }> {
  const [held] = await tx.sql
    .select({ firstDay: min(reachHistoryDays.day), newestDay: max(reachHistoryDays.day) })
    .from(reachHistoryDays)
    .where(eq(reachHistoryDays.channelId, channelId))
  const heldFirstDay = held?.firstDay
  const newestDay = held?.newestDay
  if (!heldFirstDay || !newestDay) {
    return { history: undefined, pending: entitlement.tier === 'paid', daily }
  }
  const { purgeDate } = entitlement
  const ends = {
    firstDay: heldFirstDay,
    newestDay,
    ...(purgeDate && { purgeDate: purgeDate.toISOString().slice(0, 10) }),
  }
  const firstDay = daily[0]?.day
  const lastDay = daily.at(-1)?.day
  if (firstDay === undefined || lastDay === undefined) {
    return { history: { impressions: 0, ctr: null, ...ends }, pending: false, daily }
  }

  const { byDay, total } = await reachOver(tx, channelId, firstDay, lastDay, counted)
  return {
    history: { impressions: total.impressions, ctr: ctrOf(total), ...ends },
    pending: false,
    daily: daily.map((day) => {
      const reach = byDay.get(day.day)
      return reach ? { ...day, impressions: reach.impressions, ctr: ctrOf(reach) } : day
    }),
  }
}

/**
 * The days of the earlier range its impressions and CTR count: all of them, or, while the history
 * has not yet delivered the range's last days, the earlier range up to the day that matches the
 * newest day the history holds in the range (`earlierDayMatching`, `daily`, with the history laid
 * on, oldest first): day 1 to day 1 for equal days, the same date a year back for a year
 * (stillstats#533). So both figures count the same days (Nick, 2026-12-09, stillstats#278).
 * Once the history holds the selection's last day the earlier range counts whole, so a complete
 * November counts all 31 days of October, not the 30 its matching dates reach.
 * Days at the range's end the history lacks are no lag after a day of the range it lacks, a gap,
 * while it holds a later day (`newestDay`), a gap as of a Free period, or for an ended channel
 * (`purgeDate`), whose history delivers no more days: then the earlier range counts whole.
 */
export function earlierHistoryDaysOf(
  earlier: EarlierRange,
  daily: ChannelDay[],
  { newestDay, purgeDate }: Pick<ChannelHistory, 'newestDay' | 'purgeDate'>,
): CustomRange {
  const whole = { from: earlier.from, to: earlier.to }
  const first = daily[0]?.day
  const last = daily.at(-1)?.day
  const newestIndex = daily.findLastIndex(({ impressions }) => impressions !== undefined)
  const newestHeld = daily[newestIndex]?.day
  if (first === undefined || last === undefined || newestHeld === undefined) return whole
  if (daily.slice(0, newestIndex).some(({ impressions }) => impressions === undefined)) {
    return whole
  }
  if (newestHeld === last || newestDay > newestHeld || purgeDate !== undefined) return whole
  return {
    from: earlier.from,
    to: earlierDayMatching(newestHeld, { from: first, to: last }, earlier),
  }
}

/**
 * The impressions and channel CTR of the earlier range's days given (`earlierHistoryDaysOf`), of
 * the `counted` videos (stillstats#278), or `history_not_held` when the history lacks any of them,
 * as a range is whole or nothing, or is no longer readable. Read only for a summary that carries its
 * own history (`withHistoryOf`), but in a scope of its own after that read, so it checks again that
 * the history is readable: an ended channel's purge date can pass between them.
 */
export async function earlierHistoryOf(
  tx: Scoped<'user'>,
  channelId: string,
  { from, to }: CustomRange,
  counted: CountedVideos,
): Promise<EarlierHistory | EarlierHistoryRefusal> {
  if (!historyReadable(await entitlementOf(tx, channelId))) return { refusal: 'history_not_held' }
  const { byDay, total } = await timedHistoryRead(() => reachOver(tx, channelId, from, to, counted))
  if (byDay.size < daysFrom(from, to) + 1) return { refusal: 'history_not_held' }
  return { impressions: total.impressions, ctr: ctrOf(total) }
}
