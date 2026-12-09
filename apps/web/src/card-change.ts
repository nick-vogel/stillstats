import {
  type ChannelSummaryEarlier,
  daysFrom,
  type EarlierHistory,
  type EarlierTotals,
  type RevenueCurrency,
} from '@creator-analytics/api-types'
import type { RatioLine } from './cards.ts'
import { timeLabelOf } from './retention.ts'
import { wrappableMoneyTextOf } from './revenue.ts'
import { watchHoursTextOf } from './watch-hours.ts'

// Every text here is approved by Nick word for word on 2026-12-07, in stillstats#248 and
// stillstats#278. Change it only with Nick.

/** A true minus sign, never the hyphen-minus. */
const minus = '−'
/**
 * The en dash that holds the percent's place when the earlier figure is zero, and the whole line
 * when there is no earlier figure to set against.
 */
const enDash = '–'

/**
 * How a card's figure is counted: a count, which falls by "fewer", or an amount of money or time,
 * which falls by "less".
 */
type Measure = 'count' | 'amount'

/**
 * The earlier figure a card sets its own against: a number; `null` when the earlier range has none
 * to set against, as CTR with no impressions or average view duration with no views;
 * `history_not_held` when the stored history does not hold every day of the earlier range; or
 * undefined when the earlier totals hold no figure for the card, as a refused earlier revenue.
 */
type EarlierFigure = number | null | 'history_not_held' | undefined

/**
 * One card's figure for the change: the range's own, the earlier range's (`EarlierFigure`), and the
 * line that writes the difference between the two, given "the previous 28 days" or the like.
 */
export interface ChangeFigure {
  current: number
  earlierOf(totals: EarlierTotals): EarlierFigure
  lineOf(current: number, before: number, previous: string, locale?: string): RatioLine
}

/** The earlier range's day count, from its first day to its last. */
function earlierDaysOf({ from, to }: ChannelSummaryEarlier): number {
  return daysFrom(from, to) + 1
}

/** "the previous 28 days", or "the previous day" for a one-day range. */
function previousOf(days: number, locale?: string): string {
  return days === 1 ? 'the previous day' : `the previous ${days.toLocaleString(locale)} days`
}

/** "Previous 28 days", or "Previous day" for a one-day range. */
function previousTitleOf(days: number, locale?: string): string {
  return days === 1 ? 'Previous day' : `Previous ${days.toLocaleString(locale)} days`
}

/** The sign a change is written with: "+" for a rise, a true minus for a fall, none for none. */
function signOf(difference: number): string {
  if (difference > 0) return '+'
  return difference < 0 ? minus : ''
}

/**
 * The **Change** line of a card that compares its figure with the earlier range's (stillstats#248,
 * stillstats#278), which the card's `lineOf` writes. When the channel is newer than the earlier
 * range, or the earlier read was refused, or the earlier totals hold no figure for the card, or the
 * stored history does not hold the earlier range, a sentence saying so in its place; with no earlier
 * figure to set against, an en dash alone, which a screen reader reads as "No figure for the
 * previous 28 days". No colour, arrow or emphasis (ADR 0011): the line is
 * plain text.
 */
export function changeLineOf(
  earlier: ChannelSummaryEarlier,
  { current, earlierOf, lineOf }: ChangeFigure,
  locale?: string,
): RatioLine {
  const days = earlierDaysOf(earlier)
  const previous = previousOf(days, locale)
  if (earlier.refusal === 'too_new') {
    const text = `Channel is newer than ${previous}`
    return { text, spoken: text }
  }
  const before = earlier.totals && earlierOf(earlier.totals)
  if (before === undefined) {
    const text = `${previousTitleOf(days, locale)} unavailable`
    return { text, spoken: text }
  }
  if (before === 'history_not_held') {
    const text = `No stored history for ${previous}`
    return { text, spoken: text }
  }
  if (before === null) return { text: enDash, spoken: `No figure for ${previous}` }
  return lineOf(current, before, previous, locale)
}

/**
 * A sum card's change (stillstats#248): the signed difference in the card's own unit, written by
 * `textOf`, then the percent change of the earlier figure in brackets with one decimal place, such
 * as "+1,204 (+10.8%)"; with an en dash in the percent's place when the earlier figure is zero. A
 * screen reader reads it in words, with the earlier range: "Up 10.8%, 1,204 more than the previous
 * 28 days", a count by "fewer" and an amount by "less". The percent is of the earlier figure's size,
 * so a rise from a negative revenue, which an adjustment can leave, still reads as up.
 */
function sumLineOf(textOf: (value: number, locale?: string) => string, measure: Measure) {
  return (current: number, before: number, previous: string, locale?: string): RatioLine => {
    const difference = current - before
    const size = textOf(Math.abs(difference), locale)
    const sign = signOf(difference)
    if (difference === 0) {
      const percent = before === 0 ? enDash : percentOf(0, locale)
      return { text: `${size} (${percent})`, spoken: `No change from ${previous}` }
    }
    const more = difference > 0 ? 'more' : measure === 'count' ? 'fewer' : 'less'
    if (before === 0) {
      return {
        text: `${sign}${size} (${enDash})`,
        spoken: `${size} ${more} than ${previous}, which had none`,
      }
    }
    const percent = percentOf(Math.abs(difference) / Math.abs(before), locale)
    return {
      text: `${sign}${size} (${sign}${percent})`,
      spoken: `${difference > 0 ? 'Up' : 'Down'} ${percent}, ${size} ${more} than ${previous}`,
    }
  }
}

/** A share as a percent with one decimal place, as the locale writes it, never signed. */
function percentOf(share: number, locale?: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(share)
}

/** A count, such as engaged views, in the locale's digits. */
function countTextOf(value: number, locale?: string): string {
  return value.toLocaleString(locale)
}

/**
 * A count card's figure for its change: engaged views (its engaged views alone), views or
 * subscribers gained.
 */
export function countChangeOf(
  total: 'engagedViews' | 'views' | 'subscribersGained',
  current: number,
): ChangeFigure {
  return {
    current,
    earlierOf: (totals) => totals[total],
    lineOf: sumLineOf(countTextOf, 'count'),
  }
}

/** The watch hours card's figure for its change: the minutes, written as the card's hours. */
export function watchHoursChangeOf(minutes: number): ChangeFigure {
  return {
    current: minutes,
    earlierOf: (totals) => totals.estimatedMinutesWatched,
    lineOf: sumLineOf(watchHoursTextOf, 'amount'),
  }
}

/**
 * The revenue card's figure for its change: its estimated revenue alone, in its currency, which the
 * API reads the earlier revenue in too. The earlier totals hold none when the earlier revenue was
 * refused.
 */
export function revenueChangeOf(estimatedRevenue: number, currency: RevenueCurrency): ChangeFigure {
  return {
    current: estimatedRevenue,
    earlierOf: ({ revenue }) => (revenue.refusal ? undefined : revenue.estimatedRevenue),
    lineOf: sumLineOf((value, locale) => wrappableMoneyTextOf(value, currency, locale), 'amount'),
  }
}

/**
 * The earlier figure the stored history gives: `pick`'s, its reason when it does not hold the
 * earlier range, or none on a channel with no stored history.
 */
function fromHistory(pick: (history: EarlierHistory) => number | null) {
  return ({ history }: EarlierTotals): EarlierFigure =>
    history?.refusal ?? (history && pick(history))
}

/**
 * The impressions card's figure for its change (stillstats#278): the stored history's impressions,
 * written as a sum card's. The earlier totals hold none on a channel with no stored history.
 */
export function impressionsChangeOf(impressions: number): ChangeFigure {
  return {
    current: impressions,
    earlierOf: fromHistory(({ impressions }) => impressions),
    lineOf: sumLineOf(countTextOf, 'count'),
  }
}

/**
 * The CTR card's figure for its change (stillstats#278): the difference in percentage points with
 * one decimal place and no percent, "+1.0 pt", since a percent of a rate reads as points. A
 * difference that rounds to 0.0 is no change. A screen reader reads "Up 1.0 point on the previous
 * 28 days". With no earlier impressions there is no earlier CTR.
 */
export function ctrChangeOf(ctr: number): ChangeFigure {
  return {
    current: ctr,
    earlierOf: fromHistory(({ ctr }) => ctr),
    lineOf: (current, before, previous, locale) => {
      const points = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
      const difference = (current - before) * 100
      const size = points.format(Math.abs(difference))
      if (size === points.format(0)) {
        return { text: `${size} pt`, spoken: `No change from ${previous}` }
      }
      const unit = size === points.format(1) ? 'point' : 'points'
      return {
        text: `${signOf(difference)}${size} pt`,
        spoken: `${difference > 0 ? 'Up' : 'Down'} ${size} ${unit} on ${previous}`,
      }
    },
  }
}

/**
 * The average view duration card's figure for its change (stillstats#278): the difference in
 * minutes and seconds, as the card writes a time, with no percent, since one of YouTube's own ratios
 * over another is a number YouTube never reported (ADR 0013). A screen reader reads it in seconds,
 * "12 seconds longer than the previous 28 days", the approved form, past a minute too. With no
 * earlier views there is no earlier average view duration.
 */
export function averageViewDurationChangeOf(seconds: number): ChangeFigure {
  return {
    current: seconds,
    earlierOf: ({ views, averageViewDuration }) => (views === 0 ? null : averageViewDuration),
    lineOf: (current, before, previous, locale) => {
      // Whole seconds, as the card writes its time (`timeLabelOf`).
      const difference = Math.round(current) - Math.round(before)
      const size = timeLabelOf(Math.abs(difference), locale)
      if (difference === 0) return { text: size, spoken: `No change from ${previous}` }
      const count = Math.abs(difference)
      const unit = count === 1 ? 'second' : 'seconds'
      return {
        text: `${signOf(difference)}${size}`,
        spoken: `${count.toLocaleString(locale)} ${unit} ${difference > 0 ? 'longer' : 'shorter'} than ${previous}`,
      }
    },
  }
}
