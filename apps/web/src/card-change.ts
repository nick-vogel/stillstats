import {
  type ChannelSummaryEarlier,
  daysFrom,
  type EarlierTotals,
  type RevenueCurrency,
} from '@creator-analytics/api-types'
import type { RatioLine } from './cards.ts'
import { wrappableMoneyTextOf } from './revenue.ts'
import { watchHoursTextOf } from './watch-hours.ts'

// Every text here is approved by Nick word for word on 2026-12-07, in stillstats#248. Change it only
// with Nick.

/** A true minus sign, never the hyphen-minus. */
const minus = '−'
/** The en dash that holds the percent's place when the earlier figure is zero. */
const enDash = '–'

/**
 * How a card's figure is counted: a count, which falls by "fewer", or an amount of money or time,
 * which falls by "less".
 */
type Measure = 'count' | 'amount'

/**
 * One card's figure for the change: the range's own, the earlier range's, or undefined when the
 * earlier totals have none, how it is written as the card writes it, and how it is counted.
 */
export interface ChangeFigure {
  current: number
  earlierOf(totals: EarlierTotals): number | undefined
  /** The figure as the card writes it, never signed. */
  textOf(value: number, locale?: string): string
  measure: Measure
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
 * The **Change** line of a card that compares its figure with the earlier range's (stillstats#248):
 * the signed difference in the card's own unit, then the percent change of the earlier figure in
 * brackets with one decimal place, such as "+1,204 (+10.8%)"; with an en dash in the percent's place
 * when the earlier figure is zero. A screen reader reads it in words, with the earlier range: "Up
 * 10.8%, 1,204 more than the previous 28 days". When the channel is newer than the earlier range,
 * or the earlier read was refused, or the earlier totals hold no figure for the card, a sentence
 * saying so in its place. The percent is of the earlier figure's size, so a rise from a negative
 * revenue, which an adjustment can leave, still reads as up. No colour, arrow or emphasis (ADR
 * 0011): the line is plain text.
 */
export function changeLineOf(
  earlier: ChannelSummaryEarlier,
  { current, earlierOf, textOf, measure }: ChangeFigure,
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

/** The engaged views card's figure for its change: its engaged views alone. */
export function engagedViewsChangeOf(current: number): ChangeFigure {
  return {
    current,
    earlierOf: (totals) => totals.engagedViews,
    textOf: countTextOf,
    measure: 'count',
  }
}

/** The views card's figure for its change. */
export function viewsChangeOf(current: number): ChangeFigure {
  return { current, earlierOf: (totals) => totals.views, textOf: countTextOf, measure: 'count' }
}

/** The subscribers gained card's figure for its change. */
export function subscribersGainedChangeOf(current: number): ChangeFigure {
  return {
    current,
    earlierOf: (totals) => totals.subscribersGained,
    textOf: countTextOf,
    measure: 'count',
  }
}

/** The watch hours card's figure for its change: the minutes, written as the card's hours. */
export function watchHoursChangeOf(minutes: number): ChangeFigure {
  return {
    current: minutes,
    earlierOf: (totals) => totals.estimatedMinutesWatched,
    textOf: watchHoursTextOf,
    measure: 'amount',
  }
}

/**
 * The revenue card's figure for its change: its estimated revenue alone, in its currency. The
 * earlier totals hold none when the earlier revenue was refused, or is in another currency.
 */
export function revenueChangeOf(estimatedRevenue: number, currency: RevenueCurrency): ChangeFigure {
  return {
    current: estimatedRevenue,
    earlierOf: ({ revenue }) =>
      revenue.refusal || revenue.currency !== currency ? undefined : revenue.estimatedRevenue,
    textOf: (value, locale) => wrappableMoneyTextOf(value, currency, locale),
    measure: 'amount',
  }
}
