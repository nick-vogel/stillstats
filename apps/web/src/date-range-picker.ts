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
import { dayCountOf, longDateOf, longRangeOf } from './processing.ts'
import { isWindowAfterPublish, type Route } from './route.ts'
import { windowOptions } from './windows.ts'

// Approved word for word in stillstats#493 (Decisions, item 3, 2026-12-14). Change only with Nick.
export const pickerText = {
  recentHeading: 'Recent',
  afterPublish: 'After publish',
  afterPublishNote: 'Day one is the day each video was published.',
  pickEndDay: 'Pick an end day.',
  backName: 'Back to date ranges',
  closeName: 'Close date range',
  fromPrefix: 'From ',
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

const rangeSeparator = /\s*[-\u2013\u2014~\uFF5E]\s*$/u

/**
 * A range of YYYY-MM-DD days in short month form for a rolling row's preview: "6 to 12 Dec",
 * "15 Nov to 12 Dec", "14 Sept to 12 Dec" in en-GB, adding the year when the range crosses one.
 */
export function shortRangeOf({ from, to }: CustomRange, locale?: string): string {
  const options: Intl.DateTimeFormatOptions =
    from.slice(0, 4) === to.slice(0, 4)
      ? { day: 'numeric', month: 'short', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
  const format = new Intl.DateTimeFormat(locale, options)
  const parts = format.formatRangeToParts(
    new Date(`${from}T00:00:00Z`),
    new Date(`${to}T00:00:00Z`),
  )
  const separator = parts.findIndex(({ source }) => source === 'endRange') - 1
  return parts
    .map(({ value }, index) =>
      index === separator ? value.replace(rangeSeparator, ' to ') : value,
    )
    .join('')
}

function shortDateWithYearOf(day: string, locale?: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function usesFromStartPreview(window: VideoWindow): boolean {
  return isCalendarMonthWindow(window) || window === 'last365'
}

/**
 * The resolved dates beside a Recent row, or null for Lifetime, non-rolling windows, missing
 * bounds, or a channel awaiting its first processed day.
 */
export function recentDatesOf(
  window: VideoWindow,
  bounds: RangeBounds | null,
  locale?: string,
): PickerDates | null {
  if (
    !bounds ||
    window === 'lifetime' ||
    window === 'custom' ||
    isWindowAfterPublish(window) ||
    (bounds.creationDay !== null && bounds.creationDay > bounds.lastProcessedDay)
  ) {
    return null
  }
  const range = calendarWindowRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
  if (usesFromStartPreview(window)) {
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
 * The picker's rows for `route` and `metrics`: Recent (rolling ranges in ascending order, with
 * Last 365 days only when active, then Lifetime when offered) and After publish (when offered).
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
    return {
      text: compactRangeTextOf(route.range, currentYear, locale),
      name: `${dateRangeLabel}, ${longRangeOf(route.range, locale)}`,
    }
  }
  const label =
    windowOptions.find(({ value }) => value === route.window)?.label ??
    windowOptions.find(({ value }) => value === 'last28')?.label ??
    ''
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
