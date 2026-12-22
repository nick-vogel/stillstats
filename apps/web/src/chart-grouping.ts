import {
  addDays,
  type ChannelDay,
  type ChartGrouping,
  chartGroupings,
  daysFrom,
} from '@creator-analytics/api-types'
import type { HoverCard } from './chart-slider.ts'
import { rangeDaysOf } from './custom-range.ts'
import { dayCtrOf, daysCarryHistory, impressionsOf } from './history.ts'
import type { Option } from './ListSelect.tsx'
import type { ProductEvent } from './landing.ts'
import { heldDaysLabelOf } from './processing.ts'
import {
  averageViewPercentageOf,
  axisLabelOf,
  type ChartDay,
  dayAfterPublishOf,
  daysCarryAverageViewDuration,
  summedColumnsOf,
} from './views-chart.ts'

// Approved by Nick word for word on 2026-12-07, in stillstats#249, and a week's name with its year,
// "Week of 30 Nov 2025", on 2026-12-09, in stillstats#336. Change them only with Nick.
export const chartGroupingText = {
  label: 'Group by',
  groupings: { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter' } satisfies Record<
    ChartGrouping,
    string
  >,
  tableCaptions: {
    day: 'Numbers by day',
    week: 'Numbers by week',
    month: 'Numbers by month',
    quarter: 'Numbers by quarter',
  } satisfies Record<ChartGrouping, string>,
  weekOf: (day: string) => `Week of ${day}`,
  quarterOf: (quarter: number, year: string) => `Q${quarter} ${year}`,
}

/**
 * The fewest days a range holds for a grouping to be offered: enough for at least two of its
 * periods (stillstats#245's thresholds).
 */
const fewestDays: Record<ChartGrouping, number> = { day: 1, week: 14, month: 60, quarter: 180 }

/**
 * The groupings a range of `dayCount` days offers, in order: Day always, Week from 14 days, Month
 * from 60 and Quarter from 180. A calendar window, Lifetime and a custom range alike follow their
 * own length.
 */
export function groupingsOfferedOf(dayCount: number): ChartGrouping[] {
  return chartGroupings.filter((grouping) => dayCount >= fewestDays[grouping])
}

/**
 * The groupings the page expects the charts to offer before the answer lands, so the placeholder
 * holds the grouping in force and the "Group by" control's place (stillstats#357): those a range of
 * `dayCount` days offers, or every grouping for Lifetime (`null`), whose days come with the answer.
 */
export function groupingsExpectedOf(dayCount: number | null): ChartGrouping[] {
  return dayCount === null ? [...chartGroupings] : groupingsOfferedOf(dayCount)
}

/**
 * The grouping the charts and the numbers table use: the one chosen, or, when the range cannot hold
 * it, the largest the range offers. The chosen one stays saved for a range that can.
 */
export function groupingInForceOf(
  chosen: ChartGrouping,
  offered: readonly ChartGrouping[],
): ChartGrouping {
  return offered.includes(chosen) ? chosen : (offered.at(-1) ?? 'day')
}

/** The event a choice of grouping sends: the grouping chosen, and nothing else. */
export function chartGroupingChangedEvent(grouping: ChartGrouping): ProductEvent {
  return { name: 'chart_grouping_changed', grouping }
}

/** The "Group by" control's options: the groupings the range offers. */
export function groupingOptionsOf(offered: readonly ChartGrouping[]): Option<ChartGrouping>[] {
  return offered.map((value) => ({ value, label: chartGroupingText.groupings[value] }))
}

/** A Pacific reporting day as a date at midnight UTC, so its calendar fields are the day's own. */
function dateOf(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

/** A Pacific reporting day's calendar year, from its YYYY-MM-DD. */
function yearOf(day: string | undefined): string | undefined {
  return day?.slice(0, 4)
}

function yearNumberOf(day: string): number {
  return Number(day.slice(0, 4))
}

/** A day's month, 0 for January. */
function monthNumberOf(day: string): number {
  return Number(day.slice(5, 7)) - 1
}

/** The first day of the month `months` months after the month of `day`. */
function monthStartOf(day: string, months = 0): string {
  const date = dateOf(day)
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1))
  return start.toISOString().slice(0, 10)
}

/** A date in the reader's locale, its calendar fields the Pacific reporting day's own. */
function dateTextOf(day: string, options: Intl.DateTimeFormatOptions, locale?: string): string {
  return dateOf(day).toLocaleDateString(locale, { ...options, timeZone: 'UTC' })
}

type Grouped = Exclude<ChartGrouping, 'day'>

/**
 * Each grouping's periods: the first day of the period that holds a day, how many days a period
 * from that first day runs, and its name in the reader's locale.
 */
const periodRules: Record<
  Grouped,
  {
    startOf: (day: string) => string
    lengthOf: (start: string) => number
    /**
     * The number of a day's period in a count of every period, read from the day's text alone, so
     * the periods between two days take the same few steps for any four-digit year an address
     * holds, where stepping through them reaches a year a date's text cannot write.
     */
    numberOf: (day: string) => number
    /** Its name; `withYear` asks a name that may leave its year out to carry it. */
    nameOf: (start: string, locale: string | undefined, withYear: boolean) => string
  }
> = {
  week: {
    // getUTCDay counts from Sunday, 0; a week runs Monday to Sunday.
    startOf: (day) => addDays(day, -((dateOf(day).getUTCDay() + 6) % 7)),
    lengthOf: () => 7,
    // Monday 5 January 1970 starts week 0.
    numberOf: (day) => Math.floor(daysFrom('1970-01-05', day) / 7),
    nameOf: (start, locale, withYear) =>
      chartGroupingText.weekOf(
        dateTextOf(
          start,
          { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) },
          locale,
        ),
      ),
  },
  month: {
    startOf: (day) => monthStartOf(day),
    lengthOf: (start) => daysFrom(start, monthStartOf(start, 1)),
    numberOf: (day) => yearNumberOf(day) * 12 + monthNumberOf(day),
    nameOf: (start, locale) => dateTextOf(start, { month: 'short', year: 'numeric' }, locale),
  },
  quarter: {
    startOf: (day) => monthStartOf(day, -(dateOf(day).getUTCMonth() % 3)),
    lengthOf: (start) => daysFrom(start, monthStartOf(start, 3)),
    numberOf: (day) => yearNumberOf(day) * 4 + Math.floor(monthNumberOf(day) / 3),
    nameOf: (start, locale) =>
      chartGroupingText.quarterOf(
        Math.floor(dateOf(start).getUTCMonth() / 3) + 1,
        dateTextOf(start, { year: 'numeric' }, locale),
      ),
  },
}

/** One period of a grouped series: its figures as one point, and how much of it the range holds. */
export interface Period {
  /**
   * The period's figures as one chart point, its day the first day the range holds of it: each
   * sum the sum of its days, CTR the clicks over the impressions of the days the history holds.
   */
  point: ChartDay
  /** Its first day, before the range's first day for a partial first period; the day under Day. */
  start: string
  /** The days of the range it holds, oldest first: the upload markers sit at its point for each. */
  days: string[]
  grouping: ChartGrouping
  /**
   * Whether the range runs across more than one calendar year, so a week's name carries its year
   * and no two weeks of the range share a name (stillstats#336). A month's and a quarter's always do.
   */
  acrossYears: boolean
  /** "4 of 7 days" when the range holds only part of the period, else null. */
  partial: string | null
  /**
   * "3 of 7 days" for its impressions and CTR when the stored history holds fewer of its days than
   * the range does, as in the period the **History start** falls in; else null.
   */
  historyPartial: string | null
}

/**
 * A period's average view duration in seconds (stillstats#391, stillstats#589): its minutes watched
 * over its engaged views, 0 with no engaged views, as the API fills a day YouTube returns no row for
 * (`noChannelDay`); or none unless every day carries YouTube's own figure, so the chart draws a
 * period exactly when it draws each of its days. It is a figure Stillstats works out from the
 * period's own sums (ADR 0013), not Google's own: YouTube documents no formula for its average view
 * duration, and a live read on 2026-12-20 found its daily and whole-window figures within a few
 * seconds of watch time over engaged views, where watch time over views came to a third to a half.
 */
function averageViewDurationPartOf(
  days: ChartDay[],
  {
    estimatedMinutesWatched,
    engagedViews,
  }: Record<'estimatedMinutesWatched' | 'engagedViews', number>,
): Pick<ChannelDay, 'averageViewDuration'> {
  if (!daysCarryAverageViewDuration(days)) return {}
  return {
    averageViewDuration: engagedViews === 0 ? 0 : (estimatedMinutesWatched * 60) / engagedViews,
  }
}

/**
 * Stillstats estimates a period's Average viewed from the daily percentages, weighted by
 * engaged views (ADR 0013, stillstats#635). Older answers have no figure to combine.
 */
function averageViewedPartOf(
  days: ChartDay[],
  engagedViews: number,
): Pick<ChannelDay, 'averageViewPercentage'> {
  let weighted = 0
  for (const day of days) {
    const percentage = averageViewPercentageOf(day)
    if (percentage === null) return {}
    weighted += percentage * day.engagedViews
  }
  return { averageViewPercentage: engagedViews === 0 ? 0 : weighted / engagedViews }
}

/**
 * A period's figures as one point, by the grouping rule per metric (ADR 0013): engaged views, views,
 * watch time, each revenue amount, and subscribers gained and net subscribers (stillstats#294) the
 * sum of its days; impressions the sum of the days the
 * history holds, and CTR their clicks over their impressions, none with no impressions; average
 * view duration its minutes watched over its engaged views, a figure Stillstats works out
 * (`averageViewDurationPartOf`, stillstats#589). Average viewed uses the weights above, and
 * nothing is scaled up to a full period.
 */
function pointOf(days: ChartDay[]): ChartDay {
  const columns = summedColumnsOf(days)
  type Column = (typeof columns)[number]
  const sums = Object.fromEntries(columns.map((column) => [column, 0])) as Record<Column, number>
  for (const day of days) {
    const numbers: Partial<Record<Column, number>> = day
    for (const column of columns) sums[column] += numbers[column] ?? 0
  }
  const {
    impressions: _impressions,
    ctr: _ctr,
    averageViewDuration: _averageViewDuration,
    averageViewPercentage: _averageViewPercentage,
    ...rest
  } = days[0] as ChartDay &
    Pick<ChannelDay, 'impressions' | 'ctr' | 'averageViewDuration' | 'averageViewPercentage'>
  const first = {
    ...rest,
    ...averageViewDurationPartOf(days, sums),
    ...averageViewedPartOf(days, sums.engagedViews),
  }
  const held = days.filter((day) => impressionsOf(day) !== null)
  if (held.length === 0) return { ...first, ...sums }
  const impressions = held.reduce((sum, day) => sum + (impressionsOf(day) ?? 0), 0)
  const clicks = held.reduce(
    (sum, day) => sum + (impressionsOf(day) ?? 0) * (dayCtrOf(day) ?? 0),
    0,
  )
  return { ...first, ...sums, impressions, ctr: impressions === 0 ? null : clicks / impressions }
}

/**
 * How many periods of `grouping` the days from `from` to `to` fall in, a partial first and last one
 * included, as `periodsOf` groups them: one a day under Day.
 */
export function periodCountOf(from: string, to: string, grouping: ChartGrouping): number {
  if (from > to) return 0
  if (grouping === 'day') return rangeDaysOf({ from, to })
  const { numberOf } = periodRules[grouping]
  return numberOf(to) - numberOf(from) + 1
}

/**
 * The most periods of `grouping` a range of `dayCount` days can fall in, wherever it ends, which it
 * falls in unless it starts on a period's first day: what a calendar window, whose last day comes
 * only with the answer, is expected to hold (stillstats#336). Found over every last day of a week,
 * or for a month or a quarter of four years, a whole cycle of month lengths and leap days.
 */
export function mostPeriodsOf(dayCount: number, grouping: ChartGrouping): number {
  if (grouping === 'day') return dayCount
  let most = 0
  for (let offset = 0; offset < (grouping === 'week' ? 7 : 4 * 365 + 1); offset++) {
    const to = addDays('2024-01-01', offset)
    most = Math.max(most, periodCountOf(addDays(to, 1 - dayCount), to, grouping))
  }
  return most
}

/**
 * The grouping of a daily series into periods: each Monday-to-Sunday week, calendar month or
 * calendar quarter the days fall in, every day a Pacific reporting day, or each day on its own under
 * Day. The range is the days' own, first to last, as the API sends every day of it, so only the
 * first and the last period can be partial. The charts, the numbers table and the upload markers
 * read it.
 */
export function periodsOf(days: ChartDay[], grouping: ChartGrouping): Period[] {
  const acrossYears = yearOf(days[0]?.day) !== yearOf(days.at(-1)?.day)
  if (grouping === 'day') {
    return days.map((day) => ({
      point: day,
      start: day.day,
      days: [day.day],
      grouping,
      acrossYears,
      partial: null,
      historyPartial: null,
    }))
  }
  const rules = periodRules[grouping]
  const groups: { start: string; days: ChartDay[] }[] = []
  for (const day of days) {
    const start = rules.startOf(day.day)
    const last = groups.at(-1)
    if (last?.start === start) last.days.push(day)
    else groups.push({ start, days: [day] })
  }
  const history = daysCarryHistory(days)
  return groups.map(({ start, days: held }) => {
    const length = rules.lengthOf(start)
    const historyHeld = held.filter((day) => impressionsOf(day) !== null).length
    return {
      point: pointOf(held),
      start,
      days: held.map(({ day }) => day),
      grouping,
      acrossYears,
      partial: held.length < length ? heldDaysLabelOf(held.length, length) : null,
      historyPartial:
        history && historyHeld < held.length ? heldDaysLabelOf(historyHeld, length) : null,
    }
  })
}

/**
 * The earlier range's periods (stillstats#281), one under each of the chosen range's periods, in
 * order, for an earlier range of the same number of days just before: the earlier range's day k
 * laid on the chosen range's day k, so under a grouping its days fall in the chosen range's periods
 * shifted back by the range's length, and each earlier point sums the same days of its range as the
 * chosen point does, by the same rule per metric (`periodsOf`). An earlier day past the chosen
 * range's days has no place and is left out. A point's day is the chosen point's, so it names
 * nothing of its own. An earlier range that matches by the calendar pairs by date instead
 * (`pairedSlotsOf`, stillstats#534).
 */
export function earlierLaidPeriodsOf(
  earlier: ChartDay[],
  days: ChartDay[],
  grouping: ChartGrouping,
): Period[] {
  const first = days[0]?.day
  const earlierFirst = earlier[0]?.day
  if (first === undefined || earlierFirst === undefined) return []
  const shift = daysFrom(earlierFirst, first)
  const laid = earlier
    .slice(0, days.length)
    .map((day) => ({ ...day, day: addDays(day.day, shift) }))
  return periodsOf(laid, grouping)
}

/** The full period name for a table row or hover card, with the year on weeks
 * when the range crosses a calendar year. */
export function periodNameOf(period: Period, locale?: string): string {
  if (period.grouping === 'day') return axisLabelOf(period.point, locale)
  return periodRules[period.grouping].nameOf(period.start, locale, period.acrossYears)
}

/**
 * Compact dates on the axis. A week sits at its Monday, with the year only where it changes
 * from the previous visible label (stillstats#336). The card and table keep the full name.
 */
export function axisNameOf(period: Period, before: Period | undefined, locale?: string): string {
  if (
    period.grouping === 'month' ||
    period.grouping === 'quarter' ||
    (period.grouping === 'day' && dayAfterPublishOf(period.point) !== undefined)
  ) {
    return periodNameOf(period, locale)
  }
  const yearChanged = before !== undefined && yearOf(before.start) !== yearOf(period.start)
  return dateTextOf(
    period.start,
    {
      day: 'numeric',
      month: 'short',
      ...(period.acrossYears && yearChanged ? { year: 'numeric' } : {}),
    },
    locale,
  )
}

/**
 * A hover card at a period's point: titled with the period's name, then a line that says how much
 * of the period it holds when it holds only part of it. The impressions and CTR charts (`history`)
 * say how much the stored history holds when it holds less than the range does.
 */
export function periodHoverOf(card: HoverCard, period: Period, history = false): HoverCard {
  const held = (history && period.historyPartial) || period.partial
  return {
    title: periodNameOf(period),
    values: held ? [...card.values, { label: held, value: '' }] : card.values,
  }
}
