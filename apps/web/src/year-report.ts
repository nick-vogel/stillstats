import {
  type ChannelSummaryEarlier,
  openingYearOf,
  type RangeBounds,
  type YearReportAnswer,
  type YearTotals,
  yearBeforeOf,
  yearDaysOf,
  yearsOf,
} from '@creator-analytics/api-types'
import {
  type ChangeFigure,
  changeLineOf,
  countChangeOf,
  earlierWordsOf,
  revenueChangeOf,
  watchHoursChangeOf,
} from './card-change.ts'
import { type Card, cardLabels, noRevenueCardOf } from './cards.ts'
import type { ProductEvent } from './landing.ts'
import { heldDaysLabelOf, longDateOf } from './processing.ts'
import { refusalMessageOf } from './refusals.ts'
import { revenueText, wrappableMoneyTextOf } from './revenue.ts'
import { watchHoursTextOf } from './watch-hours.ts'

// The page's text is approved word for word in stillstats#675 on 2026-12-24, and "Unavailable" is
// the change line's own (stillstats#277). Change it only with Nick.
export const yearReportText = {
  /** The label of the select that picks the year, and the heading of the bars' first column. */
  year: 'Year',
  /** What a screen reader hears after the selected year in a card's bars. */
  selectedYear: 'selected year',
  /** In place of a year's figure whose read was refused. */
  unavailable: 'Unavailable',
}

/** What a screen reader reads as the name of a card's bars: "Engaged views by year". */
export function barsNameOf(label: string): string {
  return `${label} by year`
}

/** The page opened: once a visit, with no channel, user or figure. */
export const yearReportOpenedEvent: ProductEvent = { name: 'year_report_opened' }

/** A pick in the Year select: how many years before the newest one it is, and no figure. */
export function yearChangedEvent(year: number, bounds: RangeBounds): ProductEvent {
  const [newest = year] = yearsOf(bounds)
  return { name: 'year_report_year_changed', yearsBack: newest - year }
}

/** The year the page shows for the one in its address, as the API answers it. */
export function yearOnViewOf(asked: number | undefined, bounds: RangeBounds): number {
  return asked !== undefined && yearsOf(bounds).includes(asked) ? asked : openingYearOf(bounds)
}

/** The page's heading, in its two sizes, and the line under it. */
export interface YearHead {
  /** The year alone, "2026". */
  year: string
  /** "through 28 Dec" when the year stops there, or null for a whole year. */
  through: string | null
  /** The two together, "2026 through 28 Dec" or "2026". */
  name: string
  /** What the year is set against, or why nothing is. */
  compared: string
}

/**
 * The heading and the compared line of a year, from the channel's bounds alone, so both change with
 * the pick and not with the answer.
 */
export function yearHeadOf(selected: number, bounds: RangeBounds, locale?: string): YearHead {
  const { from, to } = yearDaysOf(selected, selected, bounds)
  const { earlier, tooNew } = yearBeforeOf(selected, bounds)
  const { words: year } = earlierWordsOf({ from, to, match: { by: 'year' } }, locale)
  const whole = earlier.match?.by === 'year'
  const name = whole
    ? year
    : earlierWordsOf({ from, to, match: { by: 'yearToDate' } }, locale).words
  const compared = `Compared to ${earlierWordsOf(earlier, locale).words}.`
  return {
    year,
    through: whole ? null : name.slice(year.length + 1),
    name,
    compared: tooNew
      ? noComparisonOf(selected, bounds, locale)
      : whole
        ? compared
        : `${compared} Every year stops on the same date.`,
  }
}

/** Why a year the channel started in, or the one after it, has no full year to compare to. */
function noComparisonOf(selected: number, { creationDay }: RangeBounds, locale?: string): string {
  if (creationDay === null) return ''
  const startedThisYear = creationDay.startsWith(String(selected))
  const missing = startedThisYear ? 'earlier year' : `full ${selected - 1}`
  return `This channel started on ${longDateOf(creationDay, locale)}, so there is no ${missing} to compare to.`
}

/** A bar's place on its card's scale, as percents of the scale's width. */
export interface YearBar {
  start: number
  width: number
}

/** One year in a card's bars. */
export interface YearRow {
  year: number
  selected: boolean
  /** "231 of 362 days" for a year the channel started partway through, else null. */
  days: string | null
  /** The year's exact total, or "Unavailable". */
  value: string
  /** Null for a year with no figure, and for a zero, which has no length. */
  bar: YearBar | null
}

/**
 * One card: its number and its change line, as `MetricCard` shows them, then a row for each year on
 * view, newest first. A card with a sentence in place of its number has no rows.
 */
export interface YearCard {
  card: Card
  rows: YearRow[]
  /** Where zero lies on the bars' scale, as a percent, when a year fell below it, else null. */
  zero: number | null
}

/** How a card reads its figure from a year's totals: undefined when that read was refused. */
interface YearFigure {
  label: string
  figureOf(totals: YearTotals): number | undefined
  textOf(value: number): string
  changeOf(current: number): ChangeFigure
}

/**
 * The report's cards, in their order. Every figure is YouTube's own total for its year's days, and
 * the change is one of them less another (ADR 0013). A refused year reads "Unavailable" in its row,
 * and in the change line too when it is the year before; a refused revenue read costs its row, or
 * the selected year's its card alone, which then says why.
 */
export function yearCardsOf(answer: YearReportAnswer, locale?: string): YearCard[] {
  const earlier = yearBeforeTotalsOf(answer)
  const cardOf = (figure: YearFigure) => figureCardOf(figure, answer, earlier, locale)
  return [
    revenueCardOf(answer, cardOf, locale),
    cardOf({
      label: cardLabels.engagedViews,
      figureOf: ({ engagedViews }) => engagedViews,
      textOf: (value) => value.toLocaleString(locale),
      changeOf: (current) => countChangeOf('engagedViews', current),
    }),
    cardOf({
      label: cardLabels.watchHours,
      figureOf: ({ estimatedMinutesWatched }) => estimatedMinutesWatched,
      textOf: (value) => watchHoursTextOf(value, locale),
      changeOf: watchHoursChangeOf,
    }),
  ]
}

/** The year before the selected one as the change line reads an earlier range. */
function yearBeforeTotalsOf(answer: YearReportAnswer): ChannelSummaryEarlier {
  const { earlier, tooNew } = yearBeforeOf(answer.selected.year, answer)
  if (tooNew) return { ...earlier, refusal: 'too_new' }
  const before = answer.earlier.find(({ year }) => year === answer.selected.year - 1)
  if (!before?.totals) return { ...earlier, refusal: before?.refusal ?? 'read_failed' }
  const { revenue, ...totals } = before.totals
  // The totals' type holds the summary's own refusals of a revenue. The change line reads each as
  // no figure, whatever its reason.
  return {
    ...earlier,
    totals: { ...totals, revenue: revenue.refusal ? { refusal: 'consent_missing' } : revenue },
  }
}

/**
 * The revenue card: the channel screen's own message in place of the number without revenue
 * consent, outside the YouTube Partner Program and for a year YouTube reports no revenue for, or
 * why the read was refused.
 */
function revenueCardOf(
  answer: YearReportAnswer,
  cardOf: (figure: YearFigure) => YearCard,
  locale?: string,
): YearCard {
  const label = cardLabels.estimatedRevenue
  const { revenue } = answer.selected.totals
  if (revenue.refusal === 'consent_missing') {
    const { consentMissing: text, consentButton } = revenueText
    return messageCardOf({ label, text, message: true, consentButton })
  }
  if (revenue.refusal === 'not_monetized') {
    return messageCardOf({ label, text: revenueText.notMonetized, message: true })
  }
  if (revenue.refusal) {
    return messageCardOf({ label, text: refusalMessageOf(revenue, 'revenue'), message: true })
  }
  if (revenue.estimatedRevenue === 0) return messageCardOf(noRevenueCardOf())
  const { currency } = revenue
  return cardOf({
    label,
    figureOf: ({ revenue: each }) => (each.refusal ? undefined : each.estimatedRevenue),
    textOf: (value) => wrappableMoneyTextOf(value, currency, locale),
    changeOf: (current) => revenueChangeOf(current, currency),
  })
}

function messageCardOf(card: Card): YearCard {
  return { card, rows: [], zero: null }
}

function figureCardOf(
  { label, figureOf, textOf, changeOf }: YearFigure,
  { selected, earlier: before }: YearReportAnswer,
  earlier: ChannelSummaryEarlier,
  locale?: string,
): YearCard {
  const years = [selected, ...before]
  const figures = years.map(({ totals }) => totals && figureOf(totals))
  const current = figures[0] ?? 0
  const { bars, zero } = barsOf(figures)
  return {
    card: {
      label,
      text: textOf(current),
      change: changeLineOf(earlier, changeOf(current), locale),
    },
    rows: years.map(({ year, span, held }, index) => {
      const figure = figures[index]
      return {
        year,
        selected: index === 0,
        days: held < span ? heldDaysLabelOf(held, span) : null,
        value: figure === undefined ? yearReportText.unavailable : textOf(figure),
        bar: bars[index] ?? null,
      }
    }),
    zero,
  }
}

/**
 * The bars of a card's years on one scale, which always holds zero, so a bar's length is its share
 * of the largest. A figure below zero, as an adjustment can leave a year's revenue, draws to the
 * left of zero.
 */
function barsOf(figures: (number | undefined)[]): {
  bars: (YearBar | null)[]
  zero: number | null
} {
  const known = figures.filter((figure) => figure !== undefined)
  const low = Math.min(0, ...known)
  const scale = Math.max(0, ...known) - low
  const at = (figure: number) => ((figure - low) / scale) * 100
  return {
    bars: figures.map((figure) => {
      if (!figure) return null
      const start = at(Math.min(0, figure))
      return { start, width: at(Math.max(0, figure)) - start }
    }),
    zero: low < 0 ? at(0) : null,
  }
}
