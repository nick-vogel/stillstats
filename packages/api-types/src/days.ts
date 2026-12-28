import type { WindowAfterPublish } from './channel-summary.ts'
import {
  type CalendarWindow,
  type CustomRange,
  calendarWindowMonths,
  isCalendarMonthWindow,
  videoWindowDays,
} from './videos.ts'

/**
 * Days as the API and the web app write them, YYYY-MM-DD, counted in whole days. Both apps read a
 * custom range's `from` and `to` with `customRangeOfDays`, so the web app takes a range the API
 * takes.
 */

const dayMs = 24 * 60 * 60 * 1000

/** Whether the text is a YYYY-MM-DD day that exists, `2026-02-30` not among them. */
export function isDayText(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const time = Date.parse(text)
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text
}

/**
 * A custom range from its two days as text, or why it is none, before its bounds are known: a day
 * missing or one that is not a day (`isDayText`), then an end before the start.
 */
export function customRangeOfDays(
  from: string | undefined,
  to: string | undefined,
): { ok: true; range: CustomRange } | { ok: false; fault: 'not_a_day' | 'end_before_start' } {
  if (from === undefined || to === undefined || !isDayText(from) || !isDayText(to)) {
    return { ok: false, fault: 'not_a_day' }
  }
  if (to < from) return { ok: false, fault: 'end_before_start' }
  return { ok: true, range: { from, to } }
}

/** The YYYY-MM-DD day `days` days after `day`, or before it when `days` is negative. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10)
}

/** How many days `day` falls after `from`: 0 on the same day, negative before it. */
export function daysFrom(from: string, day: string): number {
  return Math.round((Date.parse(day) - Date.parse(from)) / dayMs)
}

/** A day's year, month (1 to 12) and day of the month. */
export function partsOf(day: string): [number, number, number] {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return [year, month, date]
}

/** How many days a month of a year has, the month 1 to 12. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** A YYYY-MM-DD day from its parts. */
export function dayOf(year: number, month: number, date: number): string {
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(date).padStart(2, '0'),
  ].join('-')
}

/**
 * The day `months` calendar months before `day`, on the same day of the month, or the month's last
 * day when it has fewer days: 28 February for 29 February a year back, 30 November for 31 December
 * a month back.
 */
export function monthsBefore(day: string, months: number): string {
  const [year, month, date] = partsOf(day)
  const total = year * 12 + (month - 1) - months
  const targetYear = Math.floor(total / 12)
  const targetMonth = (((total % 12) + 12) % 12) + 1
  return dayOf(targetYear, targetMonth, Math.min(date, daysInMonth(targetYear, targetMonth)))
}

/**
 * The days a calendar window of `days` days covers, as the API resolves them and the web app fills
 * a custom range's fields with: `lastDay` and the `days - 1` days before it, starting no earlier
 * than the channel's creation day when Google gives one.
 */
export function lastDaysOf(days: number, lastDay: string, creationDay: string | null): CustomRange {
  const start = addDays(lastDay, -(days - 1))
  return { from: creationDay && creationDay > start ? creationDay : start, to: lastDay }
}

/**
 * The days a calendar window of `months` calendar months covers (stillstats#493, Decisions, item 2):
 * end on `lastDay`, move back `months` calendar months, use 28 February when that year has no 29
 * February, and start on the following day, starting no earlier than the channel's creation day
 * when Google gives one.
 */
function lastMonthsOf(months: number, lastDay: string, creationDay: string | null): CustomRange {
  const start = addDays(monthsBefore(lastDay, months), 1)
  return { from: creationDay && creationDay > start ? creationDay : start, to: lastDay }
}

/**
 * The days a calendar window covers, ending on `lastDay` and starting no earlier than the
 * channel's creation day when Google gives one. One shared rule for the API's reads and the web
 * app (the Change switch, the Calendar's prefill and the picker's previews, stillstats#496).
 */
export function calendarWindowRangeOf(
  window: CalendarWindow,
  lastDay: string,
  creationDay: string | null,
): CustomRange {
  if (isCalendarMonthWindow(window)) {
    return lastMonthsOf(calendarWindowMonths[window], lastDay, creationDay)
  }
  return lastDaysOf(videoWindowDays[window], lastDay, creationDay)
}

/**
 * The days the API reads for a calendar window: those `calendarWindowRangeOf` gives, or the
 * creation day alone when the channel was created after `lastDay`, which Google has no numbers for
 * yet. A custom range is read over its own days, once the API's `customRangeOf` checks its bounds.
 */
export function calendarReadRangeOf(
  window: CalendarWindow,
  lastDay: string,
  creationDay: string | null,
): CustomRange {
  if (creationDay && creationDay > lastDay) return { from: creationDay, to: creationDay }
  return calendarWindowRangeOf(window, lastDay, creationDay)
}

/**
 * The UTC day of a time, as YYYY-MM-DD, as a date column takes it. It is the day of an activity day
 * and of the active user count, not Google's reporting day (`pacificDayOf`).
 */
export function utcDayOf(time: Date): string {
  return time.toISOString().slice(0, 10)
}

/**
 * The reporting day a time falls in, as YYYY-MM-DD: its calendar day in Pacific Time. Google defines
 * a day as midnight to midnight Pacific Time, from the Reporting API's dimensions page, checked
 * 2026-10-07, and its quota day turns at the same midnight. A channel has no time zone of its own.
 */
export function pacificDayOf(time: Date | string): string {
  return pacificDayFormat.format(typeof time === 'string' ? new Date(time) : time)
}

// Built once: building a formatter costs far more than formatting with one, and a request can ask
// for a day per upload (stillstats#218).
// en-CA formats a date as YYYY-MM-DD.
const pacificDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * The days Google has processed for a video: from its publish day, as day 1, through
 * `lastProcessedDay`, as a window after publish counts them. 0 before the publish day, and for a
 * video with no publish day.
 */
export function daysProcessedSince(publishDay: string | null, lastProcessedDay: string): number {
  if (publishDay === null) return 0
  return Math.max(0, daysFrom(publishDay, lastProcessedDay) + 1)
}

/**
 * Whether a video has finished a window after publish: its days processed (`daysProcessedSince`)
 * reach the window's. A video with no publish day has finished none.
 */
export function isWindowFinished(
  window: WindowAfterPublish,
  publishDay: string | null,
  lastProcessedDay: string,
): boolean {
  return daysProcessedSince(publishDay, lastProcessedDay) >= videoWindowDays[window]
}
