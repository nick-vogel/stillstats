import {
  type YearReportAnswer,
  type YearReportMetric,
  yearBeforeOf,
} from '@creator-analytics/api-types'
import type { ChangeLine } from './card-change.ts'
import type { RpmOptions } from './cards.ts'
import type { Option } from './ListSelect.tsx'
import type { ProductEvent } from './landing.ts'
import { wrappableMoneyTextOf } from './revenue.ts'
import { watchHoursOf } from './watch-hours.ts'
import {
  type MetricBox,
  metricChecklistOf,
  metricLabels,
  viewCountChangesOn,
  type YearRow,
  yearCardsOf,
  yearHeadOf,
} from './year-report.ts'

// The **Year image** (stillstats#688): what the picture of a Year report says, and what its panel
// offers. `year-image-layout.ts` places it and `year-image-draw.ts` draws it. Every figure, change,
// day and bar is the page's own card's (`yearCardsOf`), so the picture holds no rule of its own for
// any of them. Its own are what it draws in place of a metric's bars (`YearChart`) and the rounding
// of an earlier year's number (`rowNumberOf`). Every text here is approved word for word: in
// stillstats#688 on 2026-12-24, the picture's spoken description in stillstats#681 on 2026-12-25, and
// the order list's in stillstats#695 on the same day. Change it only with Nick.

/** The shape of a picture: one for a chat, one for a story. */
export type YearImageSize = 'chat' | 'story'

export const yearImageText = {
  size: 'Size',
  /** Under the checklist's name, how many metrics one picture holds (`mostImageMetrics`). */
  most: 'Up to three.',
  privacy: 'Made in your browser. Nothing is uploaded or stored.',
  copy: 'Copy image',
  save: 'Save image',
  share: 'Share',
  copied: 'Image copied. Paste it into your chat.',
  /** Over the list of the picked metrics in the picture's order. */
  order: 'Order',
  /** The spoken names of the two buttons that move a metric in the list, by its own name. */
  moveUp: (label: string) => `Move ${label} up`,
  moveDown: (label: string) => `Move ${label} down`,
  /** What a screen reader hears after a move: the metric's new place, and how many are ticked. */
  moved: (label: string, place: number, of: number) => `${label}, ${place} of ${of}`,
  /** The spoken name of the panel's close button. */
  close: 'Close share image',
}

/** Why a picture was not copied or shared: the browser has no way to, or it refused. */
export const yearImageFailures = {
  copy: {
    missing: 'This browser cannot copy an image. Save it, then add the file to your chat.',
    refused: 'The image was not copied. Save it, then add the file to your chat.',
  },
  share: {
    missing:
      'This browser cannot share an image. Save it, then add the file to your chat or story.',
    refused: 'The image was not shared. Save it, then add the file to your chat or story.',
  },
}

/** The sizes the panel offers, the one it opens on first. */
export const yearImageSizes: Option<YearImageSize>[] = [
  { value: 'chat', label: 'Chat' },
  { value: 'story', label: 'Story' },
]

/** The most metrics one picture holds. */
export const mostImageMetrics = 3

/**
 * Whether the selected year has a figure for a metric, as its card on the page shows one: revenue and
 * RPM can have none, and RPM has none without engaged views too.
 */
function hasFigure(
  answer: YearReportAnswer,
  metric: YearReportMetric,
  options?: RpmOptions,
): boolean {
  const [card] = yearCardsOf(answer, [metric], undefined, options)
  return typeof card?.rows[0]?.figure === 'number'
}

/**
 * The metrics the panel opens with, given those the page shows: engaged views first, then estimated
 * revenue when the page shows it and the year has a figure for it.
 */
export function openingImageMetricsOf(
  answer: YearReportAnswer,
  shown: readonly YearReportMetric[],
): YearReportMetric[] {
  return shown.includes('estimatedRevenue') && hasFigure(answer, 'estimatedRevenue')
    ? ['engagedViews', 'estimatedRevenue']
    : ['engagedViews']
}

/** One box of the panel's checklist. */
export interface ImageMetricBox extends MetricBox {
  /** The only ticked box, which stays ticked. It is not `disabled`, so it can hold the focus. */
  last: boolean
}

/**
 * The panel's checklist: the page's own metrics in its order, without revenue and RPM in a year that
 * has no figure for them. With as many ticked as a picture holds, the others are disabled.
 */
export function imageChecklistOf(
  answer: YearReportAnswer,
  picked: readonly YearReportMetric[],
  options?: RpmOptions,
): ImageMetricBox[] {
  const full = picked.length >= mostImageMetrics
  return metricChecklistOf(picked)
    .filter(({ metric }) => hasFigure(answer, metric, options))
    .map((box) => ({ ...box, last: box.disabled, disabled: full && !box.checked }))
}

/** The picked metrics once a box is ticked, its metric then the last, or unticked. */
export function nextImageMetricsOf(
  picked: readonly YearReportMetric[],
  metric: YearReportMetric,
  on: boolean,
): YearReportMetric[] {
  const others = picked.filter((each) => each !== metric)
  return on ? [...others, metric] : others
}

/** One metric of the panel's order list, and whether it can move up and down there. */
export interface PlacedMetric {
  metric: YearReportMetric
  label: string
  up: boolean
  down: boolean
}

/** The panel's order list: the picked metrics as the picture has them, the large one first. */
export function imageOrderOf(picked: readonly YearReportMetric[]): PlacedMetric[] {
  return picked.map((metric, index) => ({
    metric,
    label: metricLabels[metric],
    up: index > 0,
    down: index < picked.length - 1,
  }))
}

/** The picked metrics once one has swapped with its neighbor, as they are where it has none. */
export function movedImageMetricsOf(
  picked: readonly YearReportMetric[],
  metric: YearReportMetric,
  by: -1 | 1,
): YearReportMetric[] {
  const neighbor = picked[picked.indexOf(metric) + by]
  if (neighbor === undefined) return [...picked]
  return picked.map((each) => (each === metric ? neighbor : each === neighbor ? metric : each))
}

/**
 * How a picture draws a metric's years: as bars from zero, as the page does, each as a dot on a
 * number line that runs from `low` to `high`, zero between them, or each as a circle filled to its
 * share of 100%.
 */
export type YearChart =
  | { kind: 'bars' }
  | { kind: 'line'; low: number; high: number }
  | { kind: 'circles' }

/** One metric of a picture, as its card on the page shows it but for its `chart`. */
export interface YearImageMetric {
  label: string
  /** The selected year's exact total. */
  total: string
  /** The change from the year before, or null for a year with none to set against. */
  change: ChangeLine | null
  chart: YearChart
  /** The selected year, then up to four before it, newest first. */
  rows: YearImageRow[]
}

/** One year of a metric, as its row on the page. */
export interface YearImageRow extends YearRow {
  /**
   * What an earlier year's row in the picture says: its total (`rowNumberOf`), "Unavailable", or an
   * en dash for a year with no RPM.
   */
  number: string
}

/** What a picture says. */
export interface YearImage {
  channel: string
  year: string
  /** "through 28 Dec" when the year stops there, or null for a whole year. */
  through: string | null
  /** At least one, in the creator's own order (stillstats#695). The first is the large one. */
  metrics: YearImageMetric[]
  /** The small print on how YouTube counts views, or null. */
  print: string | null
  /** What a screen reader reads in place of the picture. */
  description: string
}

/**
 * What the picture of a report says, for the `picked` metrics in their order, RPM of the revenue the
 * page's own counts. A year with no full year before it says nothing of a change, where its card says
 * "Too new".
 */
export function yearImageOf(
  answer: YearReportAnswer,
  channel: string,
  picked: readonly YearReportMetric[],
  locale?: string,
  options?: RpmOptions,
): YearImage {
  const { year } = answer.selected
  const { through, name } = yearHeadOf(year, answer, locale)
  const { tooNew } = yearBeforeOf(year, answer)
  const metrics = picked.flatMap((metric) =>
    yearCardsOf(answer, [metric], locale, options).map(({ card, rows, zero }) => ({
      label: card.label,
      total: card.text,
      change: tooNew ? null : (card.change ?? null),
      chart: chartOf(metric, rows, zero),
      rows: rows.map((row) => ({ ...row, number: rowNumberOf(metric, row, answer, locale) })),
    })),
  )
  return {
    channel,
    year: String(year),
    through,
    metrics,
    print: picked.includes('views') ? viewsPrintOf(answer) : null,
    description: [`${channel}, ${name}`, ...metrics.flatMap(spokenMetricOf)]
      .map(sentenceOf)
      .join(' '),
  }
}

/**
 * Average view percentage takes circles, since a bar that fills its column reads as 100%, and a year
 * below zero puts its metric on a number line, since bars on both sides of zero leave a total no side
 * of its own (Nick, 2026-12-25). `zero` is where the page's card marks it, null with no such year.
 */
function chartOf(metric: YearReportMetric, rows: YearRow[], zero: number | null): YearChart {
  if (metric === 'averageViewPercentage') return { kind: 'circles' }
  if (zero === null) return { kind: 'bars' }
  const figures = rows.map(({ figure }) => figure ?? 0)
  return { kind: 'line', low: Math.min(0, ...figures), high: Math.max(0, ...figures) }
}

/** From this on an earlier year's number is a whole one. */
const wholeFrom = 1000
const whole = { minimumFractionDigits: 0, maximumFractionDigits: 0 }

/**
 * An earlier year's number in the picture (Nick, 2026-12-25): rounded to a whole one from
 * `wholeFrom`, since with cents and decimals watch hours and amounts of money have no room side by
 * side, and as the page writes it below that. The selected year's large total keeps its decimals.
 * Every other metric is a whole number already, a time or a percent.
 */
function rowNumberOf(
  metric: YearReportMetric,
  { figure, value }: YearRow,
  { selected }: YearReportAnswer,
  locale?: string,
): string {
  if (figure === null) return value
  if (metric === 'estimatedMinutesWatched') {
    const hours = watchHoursOf(figure)
    return hours < wholeFrom ? value : hours.toLocaleString(locale, whole)
  }
  const { revenue } = selected.totals
  const money = metric === 'estimatedRevenue' || metric === 'rpm'
  if (!money || revenue.refusal || Math.abs(figure) < wholeFrom) return value
  return wrappableMoneyTextOf(figure, revenue.currency, locale, whole)
}

function spokenMetricOf({ label, total, change }: YearImageMetric): string[] {
  return [`${label} ${total}`, ...(change ? [change.spoken] : [])]
}

/** The text with one full stop at its end, where some languages end a short month in one too. */
function sentenceOf(text: string): string {
  return text.endsWith('.') ? text : `${text}.`
}

/** The small print of a picture with Views, naming the years the page's own note has a date in. */
function viewsPrintOf(answer: YearReportAnswer): string | null {
  const years = viewCountChangesOn(answer).map(({ day }) => day.slice(0, 4))
  return years.length > 0 ? `YouTube changed how it counts views in ${years.join(' and ')}.` : null
}

/** The name a picture is saved and shared under. */
export function yearImageFileOf(year: string, size: YearImageSize): string {
  return size === 'chat' ? `stillstats-${year}.png` : `stillstats-${year}-${size}.png`
}

/** A picture copied, saved or shared: its size and how many metrics it held, and never which. */
export function yearImageEvent(
  done: 'copied' | 'saved' | 'shared',
  size: YearImageSize,
  { metrics }: YearImage,
): ProductEvent {
  return { name: `year_report_image_${done}`, size, metrics: metrics.length }
}
