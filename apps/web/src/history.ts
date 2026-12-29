import type { ChannelHistory, VideoListHistory } from '@creator-analytics/api-types'
import { numberFormatOf } from './number-format.ts'
import { heldDaysLabelOf, longDateOf } from './processing.ts'
import type { ChartDay } from './views-chart.ts'

// Drafted for creator-analytics#783. Every string here was approved by Nick word for word on 2026-11-19.
export const historyText = {
  impressions: 'Impressions',
  ctr: 'Impressions click-through rate',
  ctrColumn: 'CTR',
  noImpressions: 'No impressions in this range',
  noStoredHistory: 'No stored history in this range',
  startMarker: 'History starts',
}

// Drafted for creator-analytics#785. Every string here was approved by Nick word for word on 2026-11-19.
export const videoHistoryText = {
  /** The heading of the video screen's table of impressions and CTR by traffic source. */
  sourcesHeading: 'Impressions and click-through rate',
  /** Its headings for the newest uploads' average of each source, in a window after publish. */
  averageImpressions: 'Newest uploads, impressions',
  averageCtr: 'Newest uploads, CTR',
}

// Drafted for creator-analytics#787, and worded again in stillstats#54, for a channel its owner took
// out of a block and one whose granted block ended: neither had a subscription end. Every string
// here was approved by Nick word for word in stillstats#54.
export const endedText = {
  /** The note under an ended channel's history, with the day it is deleted on. */
  purgeNote: (date: string) =>
    `This channel is no longer on Pro. This history is deleted on ${date}.`,
  /** The link after it. */
  openSettings: 'Open Settings',
}

// Approved by Nick word for word on 2026-12-28 (stillstats#835).
/** The note on a Pro channel whose history holds no day yet. */
export const historyPendingText =
  'Your impressions and click-through rate history is on its way. YouTube can take up to 48 hours to prepare the first report.'

/**
 * The note on an ended channel's history: that the channel is no longer on Pro, and the day the
 * history is deleted on. Null for a history with no purge date, a paid channel's.
 */
export function purgeNoteOf(history: ChannelHistory, locale?: string): string | null {
  return history.purgeDate === undefined
    ? null
    : endedText.purgeNote(longDateOf(history.purgeDate, locale))
}

/** A day's impressions from the stored history, or null on a day the history does not hold. */
export function impressionsOf(day: ChartDay): number | null {
  return 'impressions' in day && day.impressions !== undefined ? day.impressions : null
}

/**
 * A day's click-through rate from the stored history, from 0 to 1, or null on a day the history
 * does not hold or a day with no impressions.
 */
export function dayCtrOf(day: ChartDay): number | null {
  return 'ctr' in day && day.ctr !== undefined ? day.ctr : null
}

/** Whether the days carry the stored history: the API puts it on each day the history holds. */
export function daysCarryHistory(days: ChartDay[]): boolean {
  return days.some((day) => impressionsOf(day) !== null)
}

/** A click-through rate as a percentage with one decimal place, "4.2%", or "" for none. */
export function ctrTextOf(ctr: number | null, locale?: string): string {
  if (ctr === null) return ''
  return numberFormatOf(
    { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 },
    locale,
  ).format(ctr)
}

/** Whether the range starts before the history start, the first day the history holds. */
function startsBeforeHistory(daily: ChartDay[], history: ChannelHistory): boolean {
  const first = daily[0]
  return first !== undefined && history.firstDay > first.day
}

/**
 * Whether the history lacks a day of the range between the history start and the newest day it
 * holds in the range: a day a return to Pro never stored, since the channel was Free on it
 * (stillstats#17), or a day whose report Google never delivered. Days after the newest held one
 * are the days not delivered yet, which the note names instead.
 */
function gapInside(daily: ChartDay[], history: ChannelHistory): boolean {
  const from = daily.findIndex((day) => day.day >= history.firstDay)
  const to = daily.findLastIndex((day) => impressionsOf(day) !== null)
  return from !== -1 && daily.slice(from, to + 1).some((day) => impressionsOf(day) === null)
}

/**
 * The history's partial label, "12 of 28 days": the days of `daily` the history holds of all of
 * them, when the range starts before the history start or holds a gap after it. Null when the
 * history covers the range up to the newest day it holds.
 */
export function historyPartialOf(daily: ChartDay[], history: ChannelHistory): string | null {
  if (!startsBeforeHistory(daily, history) && !gapInside(daily, history)) return null
  const held = daily.filter((day) => impressionsOf(day) !== null).length
  return heldDaysLabelOf(held, daily.length)
}

/**
 * The note under the cards on the history: the newest day it holds among the range's days, said of
 * the range, since the cards' totals stop there (ADR 0017), or its newest day, said of the store,
 * when it holds none of them; and, when the range starts before the history start, that day too.
 */
export function historyNoteOf(daily: ChartDay[], history: ChannelHistory, locale?: string): string {
  const rangeNewest = daily.findLast((day) => impressionsOf(day) !== null)?.day
  const newest =
    rangeNewest === undefined
      ? `Impressions and click-through rate are stored up to ${longDateOf(history.newestDay, locale)}.`
      : `In this range, impressions and click-through rate run to ${longDateOf(rangeNewest, locale)}.`
  if (!startsBeforeHistory(daily, history)) return newest
  return `${newest} The history starts on ${longDateOf(history.firstDay, locale)}.`
}

/**
 * The note on the history in a history heading's toggletip of the video list (`storedHistoryNoteOf`,
 * stillstats#386), and in the video screen's traffic sources: the newest day it holds (ADR 0017), and the history start when some numbers
 * shown start before it (`startsBefore`), as their "N of M days" labels say.
 */
export function historyNewestNoteOf(
  { firstDay, newestDay }: VideoListHistory,
  startsBefore: boolean,
  locale?: string,
): string {
  const newest = `Impressions and click-through rate are stored up to ${longDateOf(newestDay, locale)}.`
  return startsBefore ? `${newest} The history starts on ${longDateOf(firstDay, locale)}.` : newest
}
