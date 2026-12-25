import {
  type ChannelSummaryEarlier,
  type ComparisonBounds,
  calendarReadRangeOf,
  comparisonOf,
  daysFrom,
  type EarlierHistory,
  type EarlierRange,
  type EarlierTotals,
  gridColumns,
  isCalendarMonthWindow,
  type Preferences,
  type RevenueCurrency,
  type VideoWindow,
  videoWindowDays,
  type WindowChoice,
} from '@creator-analytics/api-types'
import type { RatioLine } from './cards.ts'
import type { ProductEvent } from './landing.ts'
import { compareToEarlierRangeOf } from './preferences.ts'
import { longRangeOf } from './processing.ts'
import { timeLabelOf } from './retention.ts'
import { wrappableMoneyTextOf } from './revenue.ts'
import { isCalendarWindow } from './route.ts'
import { watchHoursTextOf } from './watch-hours.ts'

// Every text here is approved by Nick word for word on 2026-12-07, in stillstats#248 and
// stillstats#278, and the short forms "Too new" and "Unavailable" and the whole percent from 100% up
// on 2026-12-09, in stillstats#277, "No figure for the previous 28 days" on 2026-12-09, in
// stillstats#278, the short form "No history" on 2026-12-10, in stillstats#278, and no change, a
// zero in the card's own unit, for a difference too small to show on 2026-12-10, in stillstats#336.
// The names of a matching earlier period (`earlierWordsOf`) were approved by Nick word for word on
// 2026-12-16, in stillstats#533. Change it only with Nick.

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
  lineOf(current: number, before: number, previous: string, locale?: string): ChangeLine
}

/**
 * A **Change** line: its text and the words a screen reader reads, and, when the text is a number
 * then a percent in brackets, the bracketed percent, which a card too narrow for both shows alone
 * (`changeTextAt`, stillstats#277).
 */
export interface ChangeLine extends RatioLine {
  percent?: string
}

/**
 * Whether the summary's cards hold the **Change** line's place (stillstats#277): on a window with
 * an **Earlier range**, a calendar window or a custom range, never lifetime or a window after
 * publish, and with the creator's `compareToEarlierRange` preference on, as the API reads it. Each is known before the summary lands, so the placeholder and the landed cards hold
 * the same place, and the answer's earlier part never decides it.
 */
export function changeShownOf(window: VideoWindow, saved: Preferences): boolean {
  return isCalendarWindow(window) && compareToEarlierRangeOf(saved)
}

/**
 * The **Earlier range** the switch names and dates (stillstats#533): the one rule's
 * (`comparisonOf`) over the days the window resolves to, a custom range's own or a calendar
 * window's with `bounds` (`calendarReadRangeOf`). Null where the switch does not show, on lifetime
 * or a window after publish, before bounds give a calendar window's days, and for a channel
 * awaiting its first processed day. A custom range before bounds load takes no creation day, as
 * the rule needs none for its dates. Null too for one a hand-edited address starts so early that
 * the days before it start before the year 1, which no YYYY-MM-DD day writes (stillstats#595).
 */
function switchEarlierOf(
  { window, range }: WindowChoice,
  bounds: ComparisonBounds | null,
): EarlierRange | null {
  if (!isCalendarWindow(window)) return null
  if (window === 'custom') {
    if (!range) return null
    const known = bounds ?? { lastProcessedDay: range.to, creationDay: null }
    const earlier = comparisonOf(window, range, known)?.earlier
    return earlier && earlier.from >= '0001' ? earlier : null
  }
  if (!bounds) return null
  const selected = calendarReadRangeOf(window, bounds.lastProcessedDay, bounds.creationDay)
  return comparisonOf(window, selected, bounds)?.earlier ?? null
}

/**
 * The name of the switch in the controls bar that turns the **Change** on and off (stillstats#279):
 * the **Earlier range** it compares to (`earlierWordsOf`), "Compare to the previous 28 days" or
 * the earlier period that matches the selection, "Compare to 2024" or "Compare to October 2026"
 * (stillstats#533). For calendar month windows the name waits for `bounds` (stillstats#496,
 * stillstats#522); the day-count windows take their count from the same rule once `bounds` are
 * known, so the count matches the dates under the switch (stillstats#497), and before then their
 * own count. Null where the switch does not show (`switchEarlierOf`). Approved by Nick word for
 * word on 2026-12-07, in stillstats#279, and the matching names on 2026-12-16, in stillstats#533.
 */
export function changeSwitchNameOf(
  choice: WindowChoice,
  bounds: ComparisonBounds | null = null,
  locale?: string,
): string | null {
  const { window } = choice
  if (!isCalendarWindow(window)) return null
  if (window !== 'custom' && !isCalendarMonthWindow(window) && !bounds) {
    return `Compare to ${previousOf(videoWindowDays[window], locale)}`
  }
  const earlier = switchEarlierOf(choice, bounds)
  return earlier && `Compare to ${earlierWordsOf(earlier, locale).words}`
}

/**
 * The dates under the Change switch's name, its description (stillstats#497): the **Earlier range**
 * the cards, the charts and the stored history compare with, by the rule the API's earlier read
 * takes (`comparisonOf`, stillstats#533), in the long form of the reader's locale (`longRangeOf`),
 * such as "1 to 31 October 2026" for November 2026. An earlier range that starts before the
 * channel's creation still gives its dates, where the cards say "Too new". Null where the switch
 * does not show, and on a calendar window before bounds give its days. Approved by Nick on
 * 2026-12-14 (stillstats#493, Decisions, item 3.15).
 */
export function changeSwitchDatesOf(
  choice: WindowChoice,
  bounds: ComparisonBounds | null = null,
  locale?: string,
): string | null {
  const earlier = switchEarlierOf(choice, bounds)
  return earlier && longRangeOf(earlier, locale)
}

/**
 * A day's date in the reader's language and digits, always by the Gregorian calendar, as the period
 * it names is a Gregorian one. The dates under the switch (`longRangeOf`) keep the reader's own
 * calendar.
 */
function dateTextOf(day: string, options: Intl.DateTimeFormatOptions, locale?: string): string {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    calendar: 'gregory',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`))
}

/**
 * The words that name an **Earlier range** in a sentence and as a title (stillstats#533): "the
 * previous 28 days" and "Previous 28 days" for equal days, "the previous 12 months" and "Previous
 * 12 months" for rolling months, and the period itself for one that matches by the calendar,
 * "2024", "October 2026", "2025 through 12 Dec" or "November’s first 12 days", from its actual
 * dates, so a shorter month's last day is the one named. The switch's name, the cards' spoken
 * Change and the charts' legend all take them. Approved by Nick word for word on 2026-12-16, in
 * stillstats#533.
 */
export function earlierWordsOf(
  earlier: EarlierRange,
  locale?: string,
): { words: string; title: string } {
  const { match } = earlier
  if (match === undefined) {
    const days = daysFrom(earlier.from, earlier.to) + 1
    return { words: previousOf(days, locale), title: previousTitleOf(days, locale) }
  }
  if (match.by === 'months') {
    return {
      words: `the previous ${match.months.toLocaleString(locale)} months`,
      title: `Previous ${match.months.toLocaleString(locale)} months`,
    }
  }
  const year = dateTextOf(earlier.from, { year: 'numeric' }, locale)
  const month = dateTextOf(earlier.from, { month: 'long' }, locale)
  const named =
    match.by === 'year'
      ? year
      : match.by === 'month'
        ? dateTextOf(earlier.from, { month: 'long', year: 'numeric' }, locale)
        : match.by === 'yearToDate'
          ? `${year} through ${dateTextOf(earlier.to, { day: 'numeric', month: 'short' }, locale)}`
          : `${month}’s first ${firstDaysOf(daysFrom(earlier.from, earlier.to) + 1, locale)}`
  return { words: named, title: named }
}

/** "12 days", or "day" for one. */
function firstDaysOf(days: number, locale?: string): string {
  return days === 1 ? 'day' : `${days.toLocaleString(locale)} days`
}

/** The event a press of the change switch sends: its new state, and nothing else. */
export function changeToggledEvent(on: boolean): ProductEvent {
  return { name: 'card_change_toggled', state: on ? 'on' : 'off' }
}

/**
 * The most characters of the change line one line holds on a card `columns` wide, at the card's
 * narrowest. Measured in headless Chrome on 2026-12-07 (stillstats#277): the line's JetBrains Mono
 * at 0.9375rem advances 9px a character, digits, signs and dashes alike; from the signed-in
 * screen's 40rem the grid has 12 columns with 1rem gaps, so a card is narrowest at a 640px grid,
 * less its 1.25rem padding and 1px border each side; below 40rem every card is the grid's whole
 * width, 257px inside at the narrowest window, 320px. So 11 characters at 3 columns, 17 at 4, 23 at
 * 5, and 28 from 6 on, as a phone's card is narrower than those.
 */
function changeCharactersAt(columns: number): number {
  const advance = 9
  const grid = 640
  const gap = 16
  const edges = 2 * 20 + 2
  const phoneInside = 257
  const column = (grid - (gridColumns - 1) * gap) / gridColumns
  const inside = columns * column + (columns - 1) * gap - edges
  return Math.floor(Math.min(inside, phoneInside) / advance)
}

/**
 * The change line's text on a card `columns` wide: the whole text where it fits on one line at the
 * card's narrowest, else the bracketed percent alone, such as "(+10.8%)" (stillstats#277). A line
 * with no percent keeps its text: "Too new", "Unavailable", "No history", the CTR and average view
 * duration changes and the lone en dash, which fit the narrowest card. The stylesheet cuts short on
 * one line a percent too long even alone, from 1,000,000% up on a card 3 columns wide. Without
 * `columns`, outside the summary's grid, the whole text. Each change is set against its width, not
 * the sample channel's widest change: that one, Last 365 days' "+16,173.4 (+129.1%)", 19
 * characters, fits no card under 5 columns, so a rule fixed by it would drop the number from every
 * card of the Everything layout, 4 columns wide, on every window. Nick accepted this on 2026-12-09
 * (stillstats#277), with a phone's 4-column card showing the percent alone where the whole change
 * would fit, as its room is its narrowest, 40rem's.
 */
export function changeTextAt({ text, percent }: ChangeLine, columns?: number): string {
  if (columns === undefined || percent === undefined) return text
  return text.length <= changeCharactersAt(columns) ? text : percent
}

/** "the previous 28 days", or "the previous day" for a one-day range. */
function previousOf(days: number, locale?: string): string {
  return days === 1 ? 'the previous day' : `the previous ${days.toLocaleString(locale)} days`
}

/** "Previous 28 days", or "Previous day" for a one-day range. */
function previousTitleOf(days: number, locale?: string): string {
  return days === 1 ? 'Previous day' : `Previous ${days.toLocaleString(locale)} days`
}

/**
 * The name of the charts' earlier line (stillstats#281), the earlier range's title
 * (`earlierWordsOf`): "Previous 28 days", or "Previous day" for a one-day range, approved as the
 * line's label in stillstats#281, or the matching period's own name, "July 2026" (stillstats#533).
 */
export function earlierLineNameOf(earlier: ChannelSummaryEarlier, locale?: string): string {
  return earlierWordsOf(earlier, locale).title
}

/** The sign a change is written with: "+" for a rise, a true minus for a fall, none for none. */
function signOf(difference: number): string {
  if (difference > 0) return '+'
  return difference < 0 ? minus : ''
}

/**
 * The **Change** line of a card that compares its figure with the earlier range's (stillstats#248,
 * stillstats#278), which the card's `lineOf` writes. When the channel is newer than the earlier
 * range, or the earlier read was refused, or the earlier totals hold no figure for the card, a short
 * form saying so in its place, "Too new" or "Unavailable", which fits the narrowest card
 * (stillstats#277), and the whole sentence to a screen reader. When the stored history does not
 * hold the earlier range, likewise "No history", read as "No stored history for the previous 28
 * days" (stillstats#278). With no earlier figure to set against, an en dash alone, which a screen reader reads
 * as "No figure for the previous 28 days". No colour, arrow or emphasis (ADR 0011): the line is
 * plain text.
 */
export function changeLineOf(
  earlier: ChannelSummaryEarlier,
  { current, earlierOf, lineOf }: ChangeFigure,
  locale?: string,
): ChangeLine {
  const { words: previous, title } = earlierWordsOf(earlier, locale)
  if (earlier.refusal === 'too_new') {
    return { text: 'Too new', spoken: `Channel is newer than ${previous}` }
  }
  const before = earlier.totals && earlierOf(earlier.totals)
  if (before === undefined) {
    return { text: 'Unavailable', spoken: `${title} unavailable` }
  }
  if (before === 'history_not_held') {
    return { text: 'No history', spoken: `No stored history for ${previous}` }
  }
  if (before === null) return { text: enDash, spoken: `No figure for ${previous}` }
  return lineOf(current, before, previous, locale)
}

/**
 * A sum card's change (stillstats#248): the signed difference in the card's own unit, written by
 * `textOf`, then the percent change of the earlier figure in brackets (`percentOf`), such as
 * "+1,204 (+10.8%)"; with an en dash in the percent's place when the earlier figure is zero. A
 * difference the card's unit writes as zero, as a revenue change under a cent, is no change, a zero
 * in that unit, "0 (0.0%)", "0.0 (0.0%)" or "$0.00 (0.0%)", never a signed zero (stillstats#336). A
 * screen reader reads it in words, with the earlier range: "Up 10.8%, 1,204 more than the previous
 * 28 days", a count by "fewer" and an amount by "less". The percent is of the earlier figure's
 * size, so a rise from a negative revenue, which an adjustment can leave, still reads as up.
 */
function sumLineOf(textOf: (value: number, locale?: string) => string, measure: Measure) {
  return (current: number, before: number, previous: string, locale?: string): ChangeLine => {
    const difference = current - before
    const size = textOf(Math.abs(difference), locale)
    const sign = signOf(difference)
    if (size === textOf(0, locale)) {
      const percent = `(${before === 0 ? enDash : percentOf(0, locale)})`
      return { text: `${size} ${percent}`, percent, spoken: `No change from ${previous}` }
    }
    const more = difference > 0 ? 'more' : measure === 'count' ? 'fewer' : 'less'
    if (before === 0) {
      return {
        text: `${sign}${size} (${enDash})`,
        percent: `(${enDash})`,
        spoken: `${size} ${more} than ${previous}, which had none`,
      }
    }
    const percent = percentOf(Math.abs(difference) / Math.abs(before), locale)
    return {
      text: `${sign}${size} (${sign}${percent})`,
      percent: `(${sign}${percent})`,
      spoken: `${difference > 0 ? 'Up' : 'Down'} ${percent}, ${size} ${more} than ${previous}`,
    }
  }
}

/**
 * A share as a percent, as the locale writes it, never signed: with one decimal place below 100%,
 * and whole from 100% up, such as "12,346%", so a large rise fits the narrowest card (stillstats#277).
 */
function percentOf(share: number, locale?: string): string {
  // Rounded as one decimal place writes it, so 99.96% is a whole "100%", never "100.0%".
  const decimals = Math.round(share * 1000) >= 1000 ? 0 : 1
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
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
 * earlier range, or none on a channel with no stored history or when its read failed, so the card
 * says the earlier figure is unavailable.
 */
function fromHistory(pick: (history: EarlierHistory) => number | null) {
  return ({ history }: EarlierTotals): EarlierFigure => {
    if (history?.refusal === 'history_failed') return undefined
    return history?.refusal ?? (history && pick(history))
  }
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
 * A difference in percentage points with one decimal place and no percent, "+1.0 pt", since a
 * percent of a rate reads as points. A difference that rounds to 0.0 is no change. A screen reader
 * reads "Up 1.0 point on the previous 28 days".
 */
function pointsLineOf(difference: number, previous: string, locale?: string): ChangeLine {
  const points = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const size = points.format(Math.abs(difference))
  if (size === points.format(0)) {
    return { text: `${size} pt`, spoken: `No change from ${previous}` }
  }
  const unit = size === points.format(1) ? 'point' : 'points'
  return {
    text: `${signOf(difference)}${size} pt`,
    spoken: `${difference > 0 ? 'Up' : 'Down'} ${size} ${unit} on ${previous}`,
  }
}

/**
 * The CTR card's figure for its change (stillstats#278): the difference in percentage points
 * (`pointsLineOf`), its rates shares from 0 to 1, so times 100. With no earlier impressions there
 * is no earlier CTR.
 */
export function ctrChangeOf(ctr: number): ChangeFigure {
  return {
    current: ctr,
    earlierOf: fromHistory(({ ctr }) => ctr),
    lineOf: (current, before, previous, locale) =>
      pointsLineOf((current - before) * 100, previous, locale),
  }
}

/**
 * The Average viewed card's figure for its change (stillstats#634): the earlier range's average
 * view percentage subtracted from the range's in percentage points, written as the CTR card's
 * (`pointsLineOf`). YouTube gives each as a percent already, 22.5 for 22.5%, so the difference is
 * taken as it is, never times 100, and never divided by the earlier figure, since a percent of a
 * percent is a number YouTube never reported (ADR 0013). With no earlier views there is no earlier
 * figure, as for average view duration; earlier totals without one, as from an API image before
 * it, leave it unavailable. The difference is cut to nine decimals before its one rounding to a
 * tenth, as a subtraction in floating point can leave a half tenth a hair under it (41.25 less 41.2).
 */
export function averageViewedChangeOf(percent: number): ChangeFigure {
  return {
    current: percent,
    earlierOf: ({ views, averageViewPercentage }) => (views === 0 ? null : averageViewPercentage),
    lineOf: (current, before, previous, locale) =>
      pointsLineOf(Number((current - before).toFixed(9)), previous, locale),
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
