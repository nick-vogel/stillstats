import {
  type ChannelSummaryEarlier,
  type EarlierYear,
  openingYearOf,
  type RangeBounds,
  rpmRevenueOf,
  type YearReportAnswer,
  type YearReportMetric,
  type YearTotals,
  yearBeforeOf,
  yearDaysOf,
  yearReportMetrics,
  yearsOf,
} from '@creator-analytics/api-types'
import {
  averageViewDurationChangeOf,
  averageViewedChangeOf,
  type ChangeFigure,
  changeLineOf,
  countChangeOf,
  earlierWordsOf,
  revenueChangeOf,
  watchHoursChangeOf,
} from './card-change.ts'
import type { ToggletipNote } from './card-notes.ts'
import {
  averageViewedTextOf,
  type Card,
  cardLabels,
  noRevenueCardOf,
  type RpmOptions,
} from './cards.ts'
import type { ProductEvent } from './landing.ts'
import { heldDaysLabelOf, longDateOf } from './processing.ts'
import { refusalMessageOf } from './refusals.ts'
import { timeLabelOf } from './retention.ts'
import { revenueText, rpmOf, wrappableMoneyTextOf } from './revenue.ts'
import { watchHoursTextOf } from './watch-hours.ts'

// The page's text is approved word for word in stillstats#675 on 2026-12-24, but `aboutViews`, a
// draft there, and `shareImage`, approved in stillstats#688 on the same day. "Unavailable" is the
// change line's own (stillstats#277), and "Done" the other options sheets' (stillstats#572). Change
// it only with Nick.
export const yearReportText = {
  /** The label of the select that picks the year, and the heading of the bars' first column. */
  year: 'Year',
  /** What a screen reader hears after the selected year in a card's bars. */
  selectedYear: 'selected year',
  /** In place of a year's figure whose read was refused. */
  unavailable: 'Unavailable',
  /** In place of the RPM of a year with no engaged views, as the change line writes no figure. */
  noFigure: '–',
  /** The label of the button that opens the checklist. */
  metrics: 'Metrics',
  /** The checklist's name, over its boxes. */
  metricsToInclude: 'Metrics to include',
  /** The spoken name of the close button on the checklist's sheet. */
  closeMetrics: 'Close metrics',
  /** Under the checklist's sheet, to close it. */
  done: 'Done',
  /** The spoken name of the Views card's info button, and of the note it opens. */
  aboutViews: 'About these views',
  /** The button that opens the panel of the **Year image**, and the panel's title (stillstats#688). */
  shareImage: 'Share image',
  /** The sponsor report's own name for the button that opens the print dialog. */
  savePdf: 'Save as PDF',
  /** Where the metrics come from, on the printed page alone. */
  source: 'Metrics from YouTube, through Stillstats.',
}

/**
 * Each metric's name, on its card, in the checklist, and in the **Year image**'s picture, checklist
 * and order list: the channel screen's own, but for the average view percentage, which is named as on
 * the sponsor report (stillstats#675, decision 4).
 */
export const metricLabels: Record<YearReportMetric, string> = {
  estimatedRevenue: cardLabels.estimatedRevenue,
  engagedViews: cardLabels.engagedViews,
  estimatedMinutesWatched: cardLabels.watchHours,
  // The glossary's term, as the channel screen's own chart and numbers table name it.
  rpm: 'RPM',
  views: cardLabels.views,
  netSubscribers: 'Net subscribers',
  averageViewDuration: cardLabels.averageViewDuration,
  averageViewPercentage: 'Average view percentage',
  likes: 'Likes',
  comments: 'Comments',
  shares: 'Shares',
  subscribersGained: cardLabels.subscribersGained,
}

/** What a screen reader reads as the name of a card's bars: "Engaged views by year". */
export function barsNameOf(label: string): string {
  return `${label} by year`
}

/** The page opened: once a visit, with no channel, user or figure. */
export const yearReportOpenedEvent: ProductEvent = { name: 'year_report_opened' }

/** The Year image's panel opened, with nothing about what it shows. */
export const yearImageOpenedEvent: ProductEvent = { name: 'year_report_image_opened' }

/** A pick in the Year select: how many years before the newest one it is, and no figure. */
export function yearChangedEvent(year: number, bounds: RangeBounds): ProductEvent {
  const [newest = year] = yearsOf(bounds)
  return { name: 'year_report_year_changed', yearsBack: newest - year }
}

/** A tick or an untick in the checklist: the metric's name and whether it is on, and no figure. */
export function metricToggledEvent(metric: YearReportMetric, on: boolean): ProductEvent {
  return { name: 'year_report_metric_toggled', metric, on }
}

/** A press of "Save as PDF": how many metrics the page shows, and none of their names or figures. */
export function yearSavedEvent({ length }: readonly YearReportMetric[]): ProductEvent {
  return { name: 'year_report_saved', metrics: length }
}

/**
 * The metrics a channel with no stored choice shows. One with no revenue to show, with no revenue
 * consent or outside the YouTube Partner Program, starts without revenue, and can still tick it.
 */
export function defaultMetricsOf({ selected }: YearReportAnswer): YearReportMetric[] {
  const { refusal } = selected.totals.revenue
  const noRevenue = refusal === 'consent_missing' || refusal === 'not_monetized'
  return [
    ...(noRevenue ? [] : (['estimatedRevenue'] as const)),
    'engagedViews',
    'estimatedMinutesWatched',
  ]
}

/** One box of the checklist. */
export interface MetricBox {
  metric: YearReportMetric
  label: string
  checked: boolean
  /** The only ticked box, so the choice is never empty. */
  disabled: boolean
}

export function metricChecklistOf(chosen: readonly YearReportMetric[]): MetricBox[] {
  return yearReportMetrics.map((metric) => {
    const checked = chosen.includes(metric)
    return {
      metric,
      label: metricLabels[metric],
      checked,
      disabled: checked && chosen.length === 1,
    }
  })
}

/** What the Metrics button shows: how many of the metrics are on, "3 of 12". */
export function metricCountOf(chosen: readonly YearReportMetric[]): string {
  return `${chosen.length} of ${yearReportMetrics.length}`
}

/** The choice after a box is ticked or unticked, in the fixed order. */
export function nextMetricsOf(
  chosen: readonly YearReportMetric[],
  metric: YearReportMetric,
  on: boolean,
): YearReportMetric[] {
  return yearReportMetrics.filter((each) => (each === metric ? on : chosen.includes(each)))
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
  /**
   * The year's total in its metric's own unit, watch time in minutes, or null for a refused one and
   * for the RPM of a year with no engaged views.
   */
  figure: number | null
  /** The year's exact total, "Unavailable" for a refused one, or an en dash for a year with none. */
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
  /** The note behind the card's info button, on the Views card alone (`viewsNoteOf`), else null. */
  note: ToggletipNote | null
}

/**
 * How a card reads its figure from a year's totals: undefined when that read was refused, and null
 * when the year has no such figure, as RPM with no engaged views.
 */
interface YearFigure {
  figureOf(totals: YearTotals): number | null | undefined
  textOf(value: number, locale?: string): string
  /** The change of a selected year's figure, given the year before's totals when they were read. */
  changeOf(current: number, before: YearTotals | undefined): ChangeFigure
  perView?: true
}

function countTextOf(value: number, locale?: string): string {
  return value.toLocaleString(locale)
}

/** A count, whose change is a count and a percent. */
function countFigureOf(figureOf: (totals: YearTotals) => number): YearFigure {
  return {
    figureOf,
    textOf: countTextOf,
    changeOf: (current, before) => ({
      // Every count's change is written as the views card's: only the earlier figure is its own.
      ...countChangeOf('views', current),
      earlierOf: () => before && figureOf(before),
    }),
  }
}

/** Subscribers gained less those lost, over every format, which can fall below zero. */
const netSubscribers = countFigureOf(
  ({ subscribersGained, subscribersLost }) => subscribersGained - subscribersLost,
)

/**
 * The change of a figure that can fall below zero, given how `figure` writes it: a percent of a figure
 * below zero says nothing true, and a fall from above zero to below it is more than the whole earlier
 * figure, so either shows the difference alone, with the en dash a year before of zero puts in the
 * percent's place. `fall` is the word a screen reader hears for less of it.
 */
function lineAroundZeroOf(
  { lineOf }: ChangeFigure,
  textOf: YearFigure['textOf'],
  fall: 'fewer' | 'less',
): ChangeFigure['lineOf'] {
  return (current, before, previous, locale) => {
    if (before === 0 || (before > 0 && current >= 0)) {
      return lineOf(current, before, previous, locale)
    }
    const difference = current - before
    const line = lineOf(difference, 0, previous, locale)
    const size = textOf(Math.abs(difference), locale)
    if (size === textOf(0, locale)) return line
    const belowZero = before < 0 ? ', which was below zero' : ''
    const more = difference > 0 ? 'more' : fall
    return { ...line, spoken: `${size} ${more} than ${previous}${belowZero}` }
  }
}

/** The two metrics in the creator's currency, which only the answer says (`moneyCardOf`). */
type MoneyMetric = 'estimatedRevenue' | 'rpm'

/** Every other metric's figure. */
const figures: Record<Exclude<YearReportMetric, MoneyMetric>, YearFigure> = {
  engagedViews: countFigureOf(({ engagedViews }) => engagedViews),
  estimatedMinutesWatched: {
    figureOf: ({ estimatedMinutesWatched }) => estimatedMinutesWatched,
    textOf: watchHoursTextOf,
    changeOf: watchHoursChangeOf,
  },
  views: countFigureOf(({ views }) => views),
  netSubscribers: {
    ...netSubscribers,
    // A true minus sign, as the change line under it writes, never the hyphen-minus.
    textOf: (value, locale) => countTextOf(value, locale).replace('-', '−'),
    changeOf: (current, before) => {
      const change = netSubscribers.changeOf(current, before)
      return { ...change, lineOf: lineAroundZeroOf(change, countTextOf, 'fewer') }
    },
  },
  averageViewDuration: {
    figureOf: ({ averageViewDuration }) => averageViewDuration,
    textOf: timeLabelOf,
    changeOf: averageViewDurationChangeOf,
    perView: true,
  },
  averageViewPercentage: {
    figureOf: ({ averageViewPercentage }) => averageViewPercentage,
    textOf: averageViewedTextOf,
    changeOf: averageViewedChangeOf,
    perView: true,
  },
  likes: countFigureOf(({ likes }) => likes),
  comments: countFigureOf(({ comments }) => comments),
  shares: countFigureOf(({ shares }) => shares),
  subscribersGained: countFigureOf(({ subscribersGained }) => subscribersGained),
}

/**
 * The report's cards, one for each of the `chosen` metrics, in their fixed order. Every figure is
 * YouTube's own total for its year's days, or simple arithmetic on them, net subscribers' two totals
 * one less the other and RPM's one over the other, and the change is one year's figure less another's
 * (ADR 0013). RPM counts the revenue the RPM switch on Settings says, off by default, in every year
 * alike. A refused year reads "Unavailable" in its row, and in the change line too when it is the year
 * before; a refused revenue read costs its row on the revenue and the RPM card, or the selected year's
 * those two cards alone, which then say why.
 */
export function yearCardsOf(
  answer: YearReportAnswer,
  chosen: readonly YearReportMetric[],
  locale?: string,
  options: RpmOptions = {},
): YearCard[] {
  return yearReportMetrics
    .filter((metric) => chosen.includes(metric))
    .map((metric) => {
      if (metric === 'estimatedRevenue' || metric === 'rpm') {
        return moneyCardOf(metric, answer, locale, options)
      }
      const card = figureCardOf(metricLabels[metric], figures[metric], answer, locale)
      return metric === 'views' ? { ...card, note: viewsNoteOf(answer, locale) } : card
    })
}

/**
 * The days YouTube began to count a view the moment a video starts to play. Sources, as
 * stillstats#675 holds them: the API's revision history, 26 March 2025, for Shorts
 * (developers.google.com/youtube/analytics/revision_history), and YouTube's announcement for
 * long-form videos and live streams (support.google.com/youtube/thread/433409976).
 */
const viewCountChanges = [
  { day: '2025-03-31', counted: 'Shorts' },
  { day: '2026-08-24', counted: 'every video' },
]

/**
 * Each of `viewCountChanges` the report's bars reach across: the days they count start before it and
 * end on or after it. A refused year, or one with none of its days yet, has no bar to count.
 */
export function viewCountChangesOn({ selected, earlier, creationDay }: YearReportAnswer) {
  const drawn = [selected, ...earlier].filter(({ totals, held }) => totals && held > 0)
  const firstDay = [drawn.at(-1)?.from ?? selected.from, creationDay ?? ''].sort()[1] ?? ''
  return viewCountChanges.filter(({ day }) => firstDay < day && day <= selected.to)
}

/**
 * The Views card's note on how YouTube counts views, naming each change its bars reach across
 * (`viewCountChangesOn`), or null when they reach across none.
 */
function viewsNoteOf(answer: YearReportAnswer, locale?: string): ToggletipNote | null {
  const crossed = viewCountChangesOn(answer)
  if (crossed.length === 0) return null
  const since = crossed.map(({ day, counted }) => `${longDateOf(day, locale)} for ${counted}`)
  return {
    name: yearReportText.aboutViews,
    texts: [
      `Since ${since.join(', and ')}, YouTube counts a view the moment a video starts to play. That can raise views on its own. Engaged views are not affected.`,
    ],
  }
}

/** The year before the selected one, as the answer carries it. */
function readYearBeforeOf({ selected, earlier }: YearReportAnswer): EarlierYear | undefined {
  return earlier.find(({ year }) => year === selected.year - 1)
}

/** The year before the selected one as the change line reads an earlier range. */
function yearBeforeTotalsOf(answer: YearReportAnswer): ChannelSummaryEarlier {
  const { earlier, tooNew } = yearBeforeOf(answer.selected.year, answer)
  if (tooNew) return { ...earlier, refusal: 'too_new' }
  const before = readYearBeforeOf(answer)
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
 * A year's RPM, the app's own (`rpmRevenueOf`, `rpmOf`), from the exact totals: undefined when its
 * revenue was refused, and null with no engaged views. An answer from before the ad and YouTube
 * Premium parts cannot say what the RPM switch leaves, so with the switch on it has none either.
 */
function yearRpmOf(
  { revenue, engagedViews }: YearTotals,
  { adsAndPremiumOnly = false }: RpmOptions,
): number | null | undefined {
  if (revenue.refusal) return undefined
  const { estimatedRevenue, estimatedAdRevenue, estimatedRedPartnerRevenue } = revenue
  const parted = estimatedAdRevenue !== undefined && estimatedRedPartnerRevenue !== undefined
  if (!parted) return adsAndPremiumOnly ? undefined : rpmOf(estimatedRevenue, engagedViews)
  const amounts = { estimatedRevenue, estimatedAdRevenue, estimatedRedPartnerRevenue }
  return rpmOf(rpmRevenueOf(amounts, adsAndPremiumOnly), engagedViews)
}

/**
 * The revenue card, or the RPM card, which has no figure where revenue has none: the channel screen's
 * own message in place of the number without revenue consent, outside the YouTube Partner Program and
 * for a year YouTube reports no revenue for, or why the read was refused.
 */
function moneyCardOf(
  metric: MoneyMetric,
  answer: YearReportAnswer,
  locale: string | undefined,
  options: RpmOptions,
): YearCard {
  const label = metricLabels[metric]
  const { totals } = answer.selected
  const { revenue } = totals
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
  if (revenue.estimatedRevenue === 0) return messageCardOf({ ...noRevenueCardOf(), label })
  const { currency } = revenue
  const textOf = (value: number) => wrappableMoneyTextOf(value, currency, locale)
  const moneyChangeOf = (current: number): ChangeFigure => {
    const change = revenueChangeOf(current, currency)
    return { ...change, lineOf: lineAroundZeroOf(change, textOf, 'less') }
  }
  if (metric === 'estimatedRevenue') {
    const figure: YearFigure = {
      figureOf: ({ revenue: each }) => (each.refusal ? undefined : each.estimatedRevenue),
      textOf,
      changeOf: moneyChangeOf,
    }
    return figureCardOf(label, figure, answer, locale)
  }
  const figureOf = (each: YearTotals) => yearRpmOf(each, options)
  if (figureOf(totals) === undefined) {
    return messageCardOf({ label, text: yearReportText.unavailable, message: true })
  }
  const changeOf = (current: number, before: YearTotals | undefined): ChangeFigure => ({
    ...moneyChangeOf(current),
    earlierOf: () => before && figureOf(before),
  })
  return figureCardOf(label, { figureOf, textOf, changeOf }, answer, locale)
}

function messageCardOf(card: Card): YearCard {
  return { card, rows: [], zero: null, note: null }
}

function figureCardOf(
  label: string,
  { figureOf, textOf, changeOf, perView }: YearFigure,
  answer: YearReportAnswer,
  locale?: string,
): YearCard {
  const years = [answer.selected, ...answer.earlier]
  const values = years.map(({ totals }) => totals && figureOf(totals))
  const current = values[0] ?? null
  const { bars, zero } = barsOf(values)
  // A year with no such figure, or no views to take an average of, is compared to nothing.
  const compared = current !== null && !(perView && answer.selected.totals.views === 0)
  const change = compared && changeOf(current, readYearBeforeOf(answer)?.totals)
  const writtenOf = (value: number | null) =>
    value === null ? yearReportText.noFigure : textOf(value, locale)
  return {
    card: {
      label,
      text: writtenOf(current),
      change: change ? changeLineOf(yearBeforeTotalsOf(answer), change, locale) : null,
    },
    rows: years.map(({ year, span, held }, index) => {
      const value = values[index]
      return {
        year,
        selected: index === 0,
        days: held < span ? heldDaysLabelOf(held, span) : null,
        figure: value ?? null,
        value: value === undefined ? yearReportText.unavailable : writtenOf(value),
        bar: bars[index] ?? null,
      }
    }),
    zero,
    note: null,
  }
}

/**
 * The bars of a card's years on one scale, which always holds zero, so a bar's length is its share
 * of the largest. A figure below zero, as net subscribers can be and an adjustment can leave a
 * year's revenue and RPM, draws to the left of zero.
 */
function barsOf(figures: (number | null | undefined)[]): {
  bars: (YearBar | null)[]
  zero: number | null
} {
  const known = figures.filter((figure) => figure != null)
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
