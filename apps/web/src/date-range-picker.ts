import {
  type CustomRange,
  calendarWindowRangeOf,
  isCalendarMonthWindow,
  type RangeBounds,
  type VideoWindow,
} from '@creator-analytics/api-types'
import { barWindowOptionsOf, dateRangeLabel } from './controls-bar.ts'
import { compactRangeTextOf, rangeDaysOf } from './custom-range.ts'
import { everyMetric, type MetricSet } from './metric-set.ts'
import { dayCountOf, formattedRangeOf, longDateOf, longRangeOf } from './processing.ts'
import { isWindowAfterPublish, type Route } from './route.ts'
import { windowLabels } from './windows.ts'

// Approved word for word in stillstats#493 (Decisions, item 3, 2026-12-14). Change only with Nick.
export const pickerText = {
  recentHeading: 'Recent',
  afterPublish: 'After publish',
  afterPublishNote: 'Day one is the day each video was published.',
  pickEndDay: 'Pick an end day.',
  backName: 'Back to date ranges',
  closeName: 'Close date range',
  fromPrefix: 'From ',
  previousYear: 'Previous year',
  nextYear: 'Next year',
  yearToDate: (year: number) => `${year} to date`,
  allOf: (year: number) => `All of ${year}`,
  partOf: (year: number) => `Part of ${year}`,
} as const

export type PickerView = 'main' | 'custom' | 'after-publish'

export interface PickerDates {
  /** Compact date preview beside a rolling row, e.g. "6 to 12 Dec" or "From 13 Dec 2025". */
  visible: string
  /** Full spoken dates with month name and year, e.g. "6 to 12 December 2026". */
  spoken: string
}

export interface PickerRow {
  value: VideoWindow
  label: string
  dates: PickerDates | null
}

export interface PickerModel {
  recent: PickerRow[]
  afterPublish: PickerRow[]
  showAfterPublish: boolean
}

/**
 * A range of YYYY-MM-DD days in short month form for a rolling row's preview: "6 to 12 Dec",
 * "15 Nov to 12 Dec", "14 Sept to 12 Dec" in en-GB, adding the year when the range crosses one.
 */
export function shortRangeOf(range: CustomRange, locale?: string): string {
  const options: Intl.DateTimeFormatOptions =
    range.from.slice(0, 4) === range.to.slice(0, 4)
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' }
  return formattedRangeOf(range, options, locale)
}

function shortDateWithYearOf(day: string, locale?: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * The resolved dates beside a Recent row, or null for Lifetime, Last 365 days, non-rolling
 * windows, missing bounds, or a channel awaiting its first processed day.
 */
export function recentDatesOf(
  window: VideoWindow,
  bounds: RangeBounds | null,
  locale?: string,
): PickerDates | null {
  if (
    !bounds ||
    window === 'lifetime' ||
    window === 'last365' ||
    window === 'custom' ||
    isWindowAfterPublish(window) ||
    (bounds.creationDay !== null && bounds.creationDay > bounds.lastProcessedDay)
  ) {
    return null
  }
  const range = calendarWindowRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
  if (isCalendarMonthWindow(window)) {
    return {
      visible: `${pickerText.fromPrefix}${shortDateWithYearOf(range.from, locale)}`,
      spoken: `${pickerText.fromPrefix}${longDateOf(range.from, locale)}`,
    }
  }
  return {
    visible: shortRangeOf(range, locale),
    spoken: longRangeOf(range, locale),
  }
}

/**
 * The picker's rows for `route` and `metrics`: Recent (Last 7 days through Last 24 months,
 * followed by Last 365 days only when active, then Lifetime when offered) and After publish (when
 * offered).
 */
export function pickerModelOf(
  route: Route,
  bounds: RangeBounds | null,
  metrics: MetricSet = everyMetric,
  locale?: string,
): PickerModel {
  const offered = barWindowOptionsOf(route, metrics, true)
  const rolling = offered.filter(
    ({ value }) => value !== 'lifetime' && value !== 'custom' && !isWindowAfterPublish(value),
  )
  const lifetime = offered.filter(({ value }) => value === 'lifetime')
  const recent: PickerRow[] = [...rolling, ...lifetime].map(({ value, label }) => ({
    value,
    label,
    dates: recentDatesOf(value, bounds, locale),
  }))
  const afterPublish: PickerRow[] = offered
    .filter(({ value }) => isWindowAfterPublish(value))
    .map(({ value, label }) => ({ value, label, dates: null }))
  return {
    recent,
    afterPublish,
    showAfterPublish: afterPublish.length > 0,
  }
}

/**
 * The picker trigger's visible text and full spoken accessible name: "Date range, <selection>".
 * Custom ranges show the compact dates visually and the full dates with year in the spoken name.
 */
export function pickerFieldOf(
  route: Route,
  currentYear: number,
  locale?: string,
): { text: string; name: string } {
  if (route.window === 'custom' && route.range) {
    const whole = wholePeriodNameOf(route.range, locale)
    if (whole) return { text: whole, name: `${dateRangeLabel}, ${whole}` }
    return {
      text: compactRangeTextOf(route.range, currentYear, locale),
      name: `${dateRangeLabel}, ${longRangeOf(route.range, locale)}`,
    }
  }
  const label = windowLabels[route.window]
  return {
    text: label,
    name: `${dateRangeLabel}, ${label}`,
  }
}

/** Reopening while a window after publish is active opens After publish; every other opens main. */
export function initialPickerViewOf(route: Route): PickerView {
  return isWindowAfterPublish(route.window) ? 'after-publish' : 'main'
}

/**
 * The count or hint in the Custom range view: "30 days" or "1 day" when both ends are picked,
 * "Pick an end day." when only the start day is picked, and null when empty.
 */
export function customRangeStatusOf({ from, to }: CustomRange): string | null {
  if (from && to && to >= from) return dayCountOf(rangeDaysOf({ from, to }))
  if (from && !to) return pickerText.pickEndDay
  return null
}

/** The full spoken name of a Recent row when it carries abbreviated dates, else undefined. */
export function rowAccessibleNameOf(row: PickerRow): string | undefined {
  return row.dates ? `${row.label}, ${row.dates.spoken}` : undefined
}

const lastDays = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

function dayOf(year: number, month: number, date: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`
}

function monthRangeOf(year: number, month: number): CustomRange {
  return { from: dayOf(year, month, 1), to: dayOf(year, month, lastDays(year, month)) }
}

function yearRangeOf(year: number): CustomRange {
  return { from: dayOf(year, 1, 1), to: dayOf(year, 12, 31) }
}

function sameRange(a: CustomRange | null, b: CustomRange | null): boolean {
  return a !== null && b !== null && a.from === b.from && a.to === b.to
}

/** `range` cut to the channel's bounds, or null when none of it is inside them. */
function clippedOf(range: CustomRange, { creationDay, lastProcessedDay }: RangeBounds) {
  const from = creationDay && creationDay > range.from ? creationDay : range.from
  const to = lastProcessedDay < range.to ? lastProcessedDay : range.to
  return from <= to ? { from, to } : null
}

function monthNameOf(year: number, month: number, locale?: string): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * The name the closed field gives a custom range that is one whole calendar month, "November
 * 2026", or one whole calendar year, "2025" (stillstats#493, Decisions, item 3.14); null for any
 * other range, which keeps the compact dates.
 */
function wholePeriodNameOf(range: CustomRange, locale?: string): string | null {
  const year = Number(range.from.slice(0, 4))
  if (sameRange(range, yearRangeOf(year))) return String(year)
  const month = Number(range.from.slice(5, 7))
  if (sameRange(range, monthRangeOf(year, month))) return monthNameOf(year, month, locale)
  return null
}

/** A dated choice of the year of months: a month cell or a year button. */
export interface PickerPeriod {
  /** The visible name: "Nov", "2026 to date", "All of 2025", "Part of 2022" or "2024". */
  label: string
  /** The dates under the name: "1 to 12" on a partial month, "1 Jan to 12 Dec" on a year. */
  dates: string | null
  /**
   * The full spoken name: "November 2026", "1 to 12 December 2026", "All of 2025", "2026 to date,
   * 1 January to 12 December 2026".
   */
  name: string
  /** The days it applies, cut to the channel's bounds; null on a month wholly outside them. */
  range: CustomRange | null
}

/**
 * One year of months: its twelve cells and the year buttons below them, which always offer the
 * channel's three latest years whatever year is on view (stillstats#529).
 */
export interface YearOfMonths {
  year: number
  months: PickerPeriod[]
  /**
   * The full-width button for the year on view, above the latest three, only when it is older
   * than them; null otherwise, or when a month on view covers the same days.
   */
  shownYear: PickerPeriod | null
  /**
   * The full-width button for the year of the last processed day, null when a month on view
   * covers the same days.
   */
  latestYear: PickerPeriod | null
  /**
   * The pair: the buttons for the two years before the latest, each omitted when wholly before
   * the creation day or when a month on view covers the same days.
   */
  earlierYears: PickerPeriod[]
  /** Whether the arrows can browse to the year before and the year after. */
  previous: boolean
  next: boolean
}

function hasDatedChoices(bounds: RangeBounds | null): bounds is RangeBounds {
  return (
    bounds !== null &&
    (bounds.creationDay === null || bounds.creationDay <= bounds.lastProcessedDay)
  )
}

function monthCellOf(
  year: number,
  month: number,
  bounds: RangeBounds,
  locale?: string,
): PickerPeriod {
  const whole = monthRangeOf(year, month)
  const range = clippedOf(whole, bounds)
  const label = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(locale, {
    month: 'short',
    timeZone: 'UTC',
  })
  const partial = range !== null && !sameRange(range, whole)
  return {
    label,
    dates: partial ? formattedRangeOf(range, { day: 'numeric' }, locale) : null,
    name: partial ? longRangeOf(range, locale) : monthNameOf(year, month, locale),
    range,
  }
}

/**
 * A full-width year button, for the latest year or an older year on view: "2026 to date", "All of
 * 2025" or "Part of 2022". A part of a year is spoken by its name, then its dates in full, "2026
 * to date, 1 January to 12 December 2026" (stillstats#493, Decisions, item 3.17).
 */
function wideYearButtonOf(year: number, bounds: RangeBounds, locale?: string): PickerPeriod | null {
  const whole = yearRangeOf(year)
  const range = clippedOf(whole, bounds)
  if (!range) return null
  const isWhole = sameRange(range, whole)
  const label = isWhole
    ? pickerText.allOf(year)
    : range.from > whole.from
      ? pickerText.partOf(year)
      : pickerText.yearToDate(year)
  return {
    label,
    dates: shortRangeOf(range, locale),
    name: isWhole ? label : `${label}, ${longRangeOf(range, locale)}`,
    range,
  }
}

/** A button of the pair, one of the two years before the latest: "2025", or with its dates if cut. */
function earlierYearButtonOf(
  year: number,
  bounds: RangeBounds,
  locale?: string,
): PickerPeriod | null {
  const whole = yearRangeOf(year)
  const range = clippedOf(whole, bounds)
  if (!range) return null
  const isWhole = sameRange(range, whole)
  return {
    label: String(year),
    dates: isWhole ? null : shortRangeOf(range, locale),
    name: isWhole ? pickerText.allOf(year) : longRangeOf(range, locale),
    range,
  }
}

function firstYearOf({ creationDay }: RangeBounds): number | null {
  return creationDay ? Number(creationDay.slice(0, 4)) : null
}

function lastYearOf({ lastProcessedDay }: RangeBounds): number {
  return Number(lastProcessedDay.slice(0, 4))
}

/**
 * The year of months for `year` (stillstats#499), kept between the channel's creation year and the
 * year of its last processed day, or null until the bounds give a processed day on or after the
 * creation day, since every choice in it is dated. Each month and year is cut to the bounds: a
 * month wholly outside them has no range, a partial month gives its days, and a year wholly before
 * the creation day has no button. The year buttons always offer the latest year and the two before
 * it, with a button for the year on view above them only when it is older than those three
 * (stillstats#529). A year button goes when a month on view covers the same days, so January stays
 * and the year to date goes.
 */
export function yearOfMonthsOf(
  year: number,
  bounds: RangeBounds | null,
  locale?: string,
): YearOfMonths | null {
  if (!hasDatedChoices(bounds)) return null
  const first = firstYearOf(bounds)
  const last = lastYearOf(bounds)
  const shown = Math.min(Math.max(year, first ?? year), last)
  const months = Array.from({ length: 12 }, (_, index) =>
    monthCellOf(shown, index + 1, bounds, locale),
  )
  const uncovered = (button: PickerPeriod | null) =>
    button && !months.some(({ range }) => sameRange(range, button.range)) ? button : null
  return {
    year: shown,
    months,
    shownYear: shown < last - 2 ? uncovered(wideYearButtonOf(shown, bounds, locale)) : null,
    latestYear: uncovered(wideYearButtonOf(last, bounds, locale)),
    earlierYears: [last - 1, last - 2]
      .map((each) => uncovered(earlierYearButtonOf(each, bounds, locale)))
      .filter((each): each is PickerPeriod => each !== null),
    previous: first === null || shown > first,
    next: shown < last,
  }
}

/**
 * The year whose year of months has a month or a year button that applies exactly the custom range
 * on view, or null when none does or the bounds give no dated choices.
 */
function pinnedYearOf(route: Route, bounds: RangeBounds | null): number | null {
  const range = route.window === 'custom' ? route.range : undefined
  if (!range || !hasDatedChoices(bounds)) return null
  const year = Number(range.from.slice(0, 4))
  const shown = yearOfMonthsOf(year, bounds)
  return shown?.year === year && isPinnedIn(shown, range) ? year : null
}

/**
 * The year the year of months opens on: the year of the month or year the custom range on view
 * pins, otherwise the year of the last processed day. Null until the bounds give dated choices.
 */
export function pickerYearOf(route: Route, bounds: RangeBounds | null): number | null {
  if (!hasDatedChoices(bounds)) return null
  return pinnedYearOf(route, bounds) ?? lastYearOf(bounds)
}

/**
 * Whether Custom range carries the check: a custom range on view that no month or year button
 * pins. A pinned range has its month or year carry the one check instead (stillstats#493, "Mark
 * the selection with a check"), so browsing to another year shows no check at all.
 */
export function isCustomRangeSelected(route: Route, bounds: RangeBounds | null): boolean {
  return route.window === 'custom' && pinnedYearOf(route, bounds) === null
}

/** Whether a month or a year button of `shown` applies exactly `range`. */
function isPinnedIn(shown: YearOfMonths, range: CustomRange): boolean {
  const periods = [...shown.months, shown.shownYear, shown.latestYear, ...shown.earlierYears]
  return periods.some((period) => sameRange(period?.range ?? null, range))
}

/** Whether `period` applies the custom range on view, so it carries the check. */
export function isPeriodSelected(period: PickerPeriod, route: Route): boolean {
  return route.window === 'custom' && sameRange(period.range, route.range ?? null)
}
