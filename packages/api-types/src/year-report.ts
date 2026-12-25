import type { EarlierRefusal, EarlierRevenue, RevenueAmounts } from './channel-summary.ts'
import { daysFrom } from './days.ts'
import { awaitsFirstDay, type EarlierRange } from './earlier-range.ts'
import type { Freshness } from './freshness.ts'
import type { CustomRange, RangeBounds } from './videos.ts'

/** The most years a **Year report** shows at once: the selected year and four before it. */
export const maxYearsOnView = 5

/** The query of GET /api/channels/:channelId/year-report, as text, the way a URL carries it. */
export interface YearReportQuery {
  /**
   * The year to report, four digits. Absent, or a year the channel does not have (`yearsOf`): the
   * year the report opens on (`openingYearOf`).
   */
  year?: string
}

/** One year of a report: its days, and how many of them the channel had started by. */
export interface YearDays extends CustomRange {
  year: number
  /** How many days `from` to `to` counts. */
  span: number
  /** How many of them fall on or after the channel's creation day, all of them without one. */
  held: number
}

/** The year of a YYYY-MM-DD day. */
function yearOf(day: string): number {
  return Number(day.slice(0, 4))
}

/**
 * The last day a report counts: the last processed day, or the creation day of a channel started
 * after it, which Google has no numbers for yet, as the channel summary's calendar windows take it
 * (`calendarReadRangeOf`).
 */
function lastDayOf(bounds: RangeBounds): string {
  const { creationDay, lastProcessedDay } = bounds
  return creationDay !== null && awaitsFirstDay(bounds) ? creationDay : lastProcessedDay
}

/** The selected year and the years before it that a report shows, newest first. */
export function yearsOnViewOf(selected: number, { creationDay }: RangeBounds): number[] {
  const years = Array.from({ length: maxYearsOnView }, (_, back) => selected - back)
  return creationDay === null ? years : years.filter((year) => year >= yearOf(creationDay))
}

/**
 * The years a channel can pick, newest first: the last processed day's year, then every year back
 * to the one the channel started in. A channel with no creation day has no first year, so it can
 * pick the years one report shows.
 */
export function yearsOf(bounds: RangeBounds): number[] {
  const latest = yearOf(lastDayOf(bounds))
  if (bounds.creationDay === null) return yearsOnViewOf(latest, bounds)
  const count = latest - yearOf(bounds.creationDay) + 1
  return Array.from({ length: count }, (_, back) => latest - back)
}

/**
 * The year a report opens on: the last processed day's, or, while that day is in January, the year
 * that just ended, unless the channel has only the new one.
 */
export function openingYearOf(bounds: RangeBounds): number {
  const [latest = yearOf(bounds.lastProcessedDay), ended] = yearsOf(bounds)
  return lastDayOf(bounds).slice(5, 7) === '01' && ended !== undefined ? ended : latest
}

/**
 * The days a report counts of `year`, one of the years beside `selected` or `selected` itself. They
 * are Pacific reporting days, as `bounds` are. While the selected year runs, every year stops on
 * the last processed day's month and day, and from 29 February a year with no such day stops on the
 * 28th. Otherwise each year is whole, the one that runs too once its 31 December is processed.
 */
export function yearDaysOf(year: number, selected: number, bounds: RangeBounds): YearDays {
  const lastDay = lastDayOf(bounds)
  const monthAndDay = selected === yearOf(lastDay) ? lastDay.slice(5) : '12-31'
  const isLeapYear = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1
  const from = `${year}-01-01`
  const to = `${year}-${monthAndDay === '02-29' && !isLeapYear ? '02-28' : monthAndDay}`
  const { creationDay } = bounds
  const span = daysFrom(from, to) + 1
  const heldFrom = creationDay !== null && creationDay > from ? creationDay : from
  return { year, from, to, span, held: Math.max(0, daysFrom(heldFrom, to) + 1) }
}

/**
 * The year before the selected one as the **Change** names it (`earlierWordsOf`): "2025" for a
 * whole year, "2025 through 28 Dec" for one that stops with a year still running. `tooNew` when the
 * channel started after its first day, so there is no full year to compare to.
 */
export function yearBeforeOf(
  selected: number,
  bounds: RangeBounds,
): { earlier: EarlierRange; tooNew: boolean } {
  const { from, to } = yearDaysOf(selected - 1, selected, bounds)
  const by = to.endsWith('-12-31') ? 'year' : 'yearToDate'
  return {
    earlier: { from, to, match: { by } },
    tooNew: bounds.creationDay !== null && bounds.creationDay > from,
  }
}

/** Why a year carries no numbers: the refusal of its read alone. */
export type YearReadRefusal = Exclude<EarlierRefusal, 'too_new'>

/**
 * A year's revenue in the creator's saved currency, YouTube's own total with its ad and YouTube
 * Premium parts, or why it has none, the summary's `RevenueRefusal` among the reasons. The parts are
 * what an RPM counts with the RPM switch on (`rpmRevenueOf`), and optional so an answer from before
 * them, as from the previous API image during a deploy, still reads (stillstats#698). A read that
 * failed on Stillstats' own side refuses its whole year (`YearReadRefusal`), never the revenue alone.
 */
export type YearRevenue =
  | (EarlierRevenue & Partial<RevenueAmounts>)
  | { refusal: Exclude<YearReadRefusal, 'read_failed'> }

/**
 * A year's totals over its days, each YouTube's own for the whole channel, never a sum of days and
 * never worked out from another (ADR 0013).
 */
export interface YearTotals {
  views: number
  engagedViews: number
  estimatedMinutesWatched: number
  /** In seconds. */
  averageViewDuration: number
  /** A percent: 22.5 is 22.5%, and it can pass 100, as on a Short that loops. */
  averageViewPercentage: number
  likes: number
  comments: number
  shares: number
  subscribersGained: number
  subscribersLost: number
  revenue: YearRevenue
}

/** An earlier year of a report: its days, and its totals or the refusal of its read alone. */
export type EarlierYear = YearDays &
  ({ totals: YearTotals; refusal?: never } | { refusal: YearReadRefusal; totals?: never })

/**
 * GET /api/channels/:channelId/year-report: a channel's **Year report**, one year's totals beside
 * those of up to four earlier years. Freshness is that of the oldest read.
 */
export interface YearReportAnswer extends Freshness, RangeBounds {
  /** The years the channel can pick, newest first (`yearsOf`). */
  years: number[]
  selected: YearDays & { totals: YearTotals }
  /** The years before the selected one, newest first, up to four and none before the channel's. */
  earlier: EarlierYear[]
}
