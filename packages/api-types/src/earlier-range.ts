import { addDays, daysFrom } from './days.ts'
import {
  type CalendarWindow,
  type CustomRange,
  calendarWindowMonths,
  isCalendarMonthWindow,
} from './videos.ts'

/**
 * How the days of an **Earlier range** match the selected days, when they match by the calendar
 * and not by the equal-days rule (stillstats#533, `docs/research/filters-and-controls.md`, "Which
 * days count"): `months`, the rolling months before Last 12 or Last 24 months; `year`, all of the
 * year before a whole year; `month`, all of the month before a whole month; `yearToDate`, the same
 * days of the year before a part of a year from 1 January; `monthStart`, the same part of the month
 * before a part of a month from its first day. Its absence is the equal-days rule: the same number
 * of days just before.
 */
export type EarlierMatch = { by: 'months'; months: number } | { by: DatesShape }

/** The shapes of fixed dates that match by the calendar. */
type DatesShape = 'year' | 'month' | 'yearToDate' | 'monthStart'

/** An **Earlier range** and how its days match the selected ones, none for equal days. */
export type EarlierRange = CustomRange & { match?: EarlierMatch }

/** A day's year, month (1 to 12) and day of the month. */
function partsOf(day: string): [number, number, number] {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return [year, month, date]
}

/** How many days a month of a year has, the month 1 to 12. */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** A YYYY-MM-DD day from its parts. */
function dayOf(year: number, month: number, date: number): string {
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
function monthsBefore(day: string, months: number): string {
  const [year, month, date] = partsOf(day)
  const total = year * 12 + (month - 1) - months
  const targetYear = Math.floor(total / 12)
  const targetMonth = (((total % 12) + 12) % 12) + 1
  return dayOf(targetYear, targetMonth, Math.min(date, daysInMonth(targetYear, targetMonth)))
}

/** The same number of days just before the selected days (stillstats#248). */
function equalDaysBefore({ from, to }: CustomRange): EarlierRange {
  const days = daysFrom(from, to) + 1
  return { from: addDays(from, -days), to: addDays(from, -1) }
}

/** The shape of fixed dates (the doc's "What a link means", item 2), or none. */
function shapeOf({ from, to }: CustomRange): DatesShape | null {
  const [fromYear, fromMonth, fromDate] = partsOf(from)
  const [toYear, toMonth, toDate] = partsOf(to)
  if (fromDate !== 1 || fromYear !== toYear) return null
  const monthEnd = toDate === daysInMonth(toYear, toMonth)
  if (fromMonth === 1 && toMonth === 12 && monthEnd) return 'year'
  if (fromMonth === toMonth) return monthEnd ? 'month' : 'monthStart'
  if (fromMonth === 1) return 'yearToDate'
  return null
}

/**
 * The **Earlier range** of the selected days, the one rule for the API's earlier read, the dates
 * under the Change switch, its name and the cards' spoken Change (stillstats#533). With
 * `release_date_range_picker` off (`matching`), the same number of days just before, as before.
 * With it on, the earlier period that matches the selection (the research doc's "Which days
 * count" table):
 *
 * - Last 12 and 24 months go back that many months from the day before the selected start, by
 *   #493 Decision 2: a missing 29 February is the 28th, and the span starts the day after.
 * - Fixed dates, however they were picked, match by their shape: a whole year all of the year
 *   before, a whole month all of the month before, a part of a month from its first day the same
 *   part of the month before, and a part of a year from 1 January the same days a year earlier.
 *   A part ends on the earlier month's last day when that month is shorter.
 * - Every other window or span, Last 7, 28 and 90 days and an old Last 365 days among them, keeps
 *   the same number of days just before.
 *
 * `selected` is the days the window resolves to, cut at the channel's creation, so a cut rolling
 * span applies its rule at its actual start, and a cut calendar shortcut is fixed dates.
 */
export function earlierRangeOf(
  window: CalendarWindow | 'custom',
  selected: CustomRange,
  matching: boolean,
): EarlierRange {
  if (!matching) return equalDaysBefore(selected)
  if (isCalendarMonthWindow(window)) {
    const months = calendarWindowMonths[window]
    const to = addDays(selected.from, -1)
    return { from: addDays(monthsBefore(to, months), 1), to, match: { by: 'months', months } }
  }
  const shape = window === 'custom' ? shapeOf(selected) : null
  if (shape === null) return equalDaysBefore(selected)
  const back = shape === 'year' || shape === 'yearToDate' ? 12 : 1
  const from = monthsBefore(selected.from, back)
  const [fromYear, fromMonth] = partsOf(from)
  const to =
    shape === 'year'
      ? dayOf(fromYear, 12, 31)
      : shape === 'month'
        ? dayOf(fromYear, fromMonth, daysInMonth(fromYear, fromMonth))
        : monthsBefore(selected.to, back)
  return { from, to, match: { by: shape } }
}

/** The bounds a comparison is checked against: the last processed day and the creation day. */
export interface ComparisonBounds {
  lastProcessedDay: string
  creationDay: string | null
}

/**
 * Whether the channel awaits its first processed day: it was created after the last day Google has
 * processed, so it has no day of numbers yet.
 */
export function awaitsFirstDay({ lastProcessedDay, creationDay }: ComparisonBounds): boolean {
  return creationDay !== null && creationDay > lastProcessedDay
}

/**
 * The comparison of the selected days (`earlierRangeOf`) for a channel with `bounds`, and whether
 * it is too new for it: an earlier range with even one day before the channel's creation day is no
 * comparison, and the cards say "Too new" over its intended dates. With `matching` on
 * (`release_date_range_picker`), a channel awaiting its first processed day has none at all: no
 * switch and no earlier read. With it off, as before, the day before its creation day, too new.
 */
export function comparisonOf(
  window: CalendarWindow | 'custom',
  selected: CustomRange,
  bounds: ComparisonBounds,
  matching: boolean,
): { earlier: EarlierRange; tooNew: boolean } | null {
  if (matching && awaitsFirstDay(bounds)) return null
  const earlier = earlierRangeOf(window, selected, matching)
  const { creationDay } = bounds
  return { earlier, tooNew: creationDay !== null && earlier.from < creationDay }
}

/**
 * The earlier day that matches a selected day, by the earlier range's `match`: the same day of the
 * month a month back for a month, the same month and day a year back for a year, the same day the
 * rolling months back for Last 12 or 24 months, each on a shorter month's last day, and day k on
 * day k for equal days. Never outside the earlier range.
 */
export function earlierDayMatching(
  day: string,
  selected: CustomRange,
  earlier: EarlierRange,
): string {
  const { match } = earlier
  const matching =
    match === undefined
      ? addDays(earlier.from, daysFrom(selected.from, day))
      : monthsBefore(
          day,
          match.by === 'months'
            ? match.months
            : match.by === 'year' || match.by === 'yearToDate'
              ? 12
              : 1,
        )
  if (matching < earlier.from) return earlier.from
  if (matching > earlier.to) return earlier.to
  return matching
}

/** How many calendar months before the selected days an earlier range that matches by the calendar lies. */
export function matchMonthsOf(match: EarlierMatch): number {
  if (match.by === 'months') return match.months
  return match.by === 'year' || match.by === 'yearToDate' ? 12 : 1
}

/**
 * The same day of the month `months` calendar months after `day`, or before it for a negative
 * count, or null when that month has no such day: 29 February a year on, 31 October a month on. The
 * charts pair a selected day with an earlier day by it (stillstats#534), so a day with no partner
 * keeps a place of its own, never a shorter month's last day.
 */
export function sameDayMonthsAfter(day: string, months: number): string | null {
  const [year, month, date] = partsOf(day)
  const total = year * 12 + (month - 1) + months
  const targetYear = Math.floor(total / 12)
  const targetMonth = (((total % 12) + 12) % 12) + 1
  return date > daysInMonth(targetYear, targetMonth) ? null : dayOf(targetYear, targetMonth, date)
}
