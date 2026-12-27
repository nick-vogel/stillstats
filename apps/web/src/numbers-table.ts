import {
  type ChannelDay,
  type ChartCard,
  type ChartGrouping,
  isCalendarMonthWindow,
  otherSourcesOf,
  type RangeBounds,
  type RevenueAmounts,
  type RevenueCurrency,
  revenueSourceSortKeys,
  rpmRevenueOf,
  videoWindowDays,
  type WindowChoice,
} from '@creator-analytics/api-types'
import { averageViewedTextOf } from './cards.ts'
import { mostPeriodsOf, type Period, periodCountOf, periodNameOf } from './chart-grouping.ts'
import { prefillOf, rangeDaysOf } from './custom-range.ts'
import { ctrTextOf, daysCarryHistory } from './history.ts'
import { everyMetric, type MetricSet, rpmShownIn } from './metric-set.ts'
import { timeLabelOf } from './retention.ts'
import { moneyTextOf, rpmOf } from './revenue.ts'
import { isWindowAfterPublish } from './route.ts'
import { isSourceColumn, sortAnnouncementOf, type TableSort } from './tables.ts'
import {
  daysCarryAverageViewDuration,
  daysCarryAverageViewPercentage,
  daysCarryRevenue,
  type NumberColumn,
  numberColumns,
} from './views-chart.ts'
import { watchHoursTextOf } from './watch-hours.ts'

/**
 * The revenue columns: the total, its RPM, its ad and YouTube Premium parts, and the rest of it.
 * Named here, not taken from the video list's revenue sorts, so a sort the list gains never becomes
 * a column of this table.
 */
export const revenueColumns = ['estimatedRevenue', 'rpm', ...revenueSourceSortKeys] as const
export type RevenueColumn = (typeof revenueColumns)[number]

/** The stored history's columns: a paid channel's impressions and their CTR. */
export const historyColumns = ['impressions', 'ctr'] as const
export type HistoryColumn = (typeof historyColumns)[number]

export function isHistoryColumn(column: string): column is HistoryColumn {
  return (historyColumns as readonly string[]).includes(column)
}

type CellText = (value: number, locale?: string) => string

/**
 * The average columns (stillstats#636, stillstats#591): average view duration and Average viewed,
 * each named for its chart and shown only while that chart shows (`averageColumnsOf`). A day's
 * figure is YouTube's own, and a period's the one its chart's point carries (`periodsOf`), so the
 * table works nothing out again.
 */
export const averageColumns = ['averageViewDuration', 'averageViewPercentage'] as const
export type AverageColumn = (typeof averageColumns)[number]

export function isAverageColumn(column: string): column is AverageColumn {
  return (averageColumns as readonly string[]).includes(column)
}

/**
 * Each average column's cell text, and whether the days carry its figure: average view duration in
 * minutes and seconds, and Average viewed a percent in full past 100%, each as its card shows it.
 */
const averageCells: Record<AverageColumn, { textOf: CellText; carried: typeof daysCarryRevenue }> =
  {
    averageViewDuration: { textOf: timeLabelOf, carried: daysCarryAverageViewDuration },
    averageViewPercentage: { textOf: averageViewedTextOf, carried: daysCarryAverageViewPercentage },
  }

/** The average columns a screen shows: those of its charts shown, in their order. */
export function averageColumnsOf(shown: readonly ChartCard[]): AverageColumn[] {
  return shown.filter(isAverageColumn)
}

/** The columns that hold a number: every day's, then the history's, the revenue's and the averages'. */
export type ValueColumn = NumberColumn | HistoryColumn | RevenueColumn | AverageColumn

/**
 * The value columns each chart's place puts in the numbers table (stillstats#397): its own metric's
 * column, the revenue chart's revenue with RPM's place right after it, RPM's own column with the
 * revenue sources after it, and none for a chart the table has no column of.
 */
const chartColumns: Record<ChartCard, readonly ValueColumn[]> = {
  engagedViews: ['engagedViews'],
  views: ['views'],
  watchTime: ['estimatedMinutesWatched'],
  revenue: ['estimatedRevenue'],
  rpm: ['rpm', ...revenueSourceSortKeys],
  impressions: ['impressions'],
  ctr: ['ctr'],
  subscribersGained: [],
  averageViewDuration: ['averageViewDuration'],
  averageViewPercentage: ['averageViewPercentage'],
  subscribers: [],
}

/** Every value column, in the fixed column order `valueCellsOf` gives them in. */
const fixedValueColumns: readonly ValueColumn[] = [
  ...numberColumns,
  ...historyColumns,
  ...revenueColumns,
  ...averageColumns,
]

/**
 * The numbers table's value columns in the order of a screen's
 * charts (stillstats#397), the order of its cards (`chartOrderOf`, or a video's detail screen's
 * `detailCharts`): each chart's columns at its place, RPM and then the revenue sources right after
 * the revenue. Where the charts hold no views chart, as on a video's detail screen, whose engaged
 * views card carries the views, views sits right after engaged views. Every value column the charts
 * place nowhere follows, in the fixed column order, so the list always holds every value column;
 * which of them show is `viewsTableOf`'s.
 */
export function tableColumnOrderOf(charts: readonly ChartCard[]): ValueColumn[] {
  const viewsCharted = charts.includes('views')
  const placed = charts.flatMap((chart) =>
    chart === 'engagedViews' && !viewsCharted
      ? (['engagedViews', 'views'] as const)
      : chartColumns[chart],
  )
  const unique = [...new Set(placed)]
  return [...unique, ...fixedValueColumns.filter((column) => !unique.includes(column))]
}

/** A number cell's text: watch time as watch hours, a count as the locale writes it. */
const cellTextOf: Record<NumberColumn, CellText> = {
  engagedViews: (value, locale) => value.toLocaleString(locale),
  views: (value, locale) => value.toLocaleString(locale),
  estimatedMinutesWatched: watchHoursTextOf,
}

interface ValueCell {
  column: ValueColumn
  textOf: CellText
}

const historyCells: ValueCell[] = [
  { column: 'impressions', textOf: (value, locale) => value.toLocaleString(locale) },
  { column: 'ctr', textOf: ctrTextOf },
]

/**
 * The table's value columns and each one's cell text: every day's numbers, then, with `history`,
 * the stored history's, then, given the currency the revenue is in, the revenue columns in that
 * currency, then the average columns of `averages`.
 */
function valueCellsOf(
  currency: RevenueCurrency | undefined,
  history: boolean,
  averages: readonly AverageColumn[],
): ValueCell[] {
  const numberCells = numberColumns.map((column) => ({ column, textOf: cellTextOf[column] }))
  const cells = history ? [...numberCells, ...historyCells] : numberCells
  const averageCellsShown = averages.map((column) => ({
    column,
    textOf: averageCells[column].textOf,
  }))
  if (currency === undefined) return [...cells, ...averageCellsShown]
  const moneyText: CellText = (value, locale) => moneyTextOf(value, currency, locale)
  return [
    ...cells,
    ...revenueColumns.map((column) => ({ column, textOf: moneyText })),
    ...averageCellsShown,
  ]
}

/**
 * Whether a value column's metric is in the set: watch time's minutes under watch time, the revenue
 * and its sources under revenue, RPM under revenue and engaged views together (`rpmShownIn`). An
 * average column always, as only its chart shown puts it in the table.
 */
function columnShownIn(column: ValueColumn, metrics: MetricSet): boolean {
  if (column === 'estimatedMinutesWatched') return metrics.has('watchTime')
  if (column === 'rpm') return rpmShownIn(metrics)
  if (isAverageColumn(column)) return true
  if (
    column === 'engagedViews' ||
    column === 'views' ||
    column === 'impressions' ||
    column === 'ctr'
  )
    return metrics.has(column)
  return metrics.has('revenue')
}

/**
 * Whether the numbers table is expected to show a column beside the day before the answer lands
 * (stillstats#333): a value column whose metric is in the set, the revenue columns only with the
 * channel's revenue consent, as a channel without it gets no revenue, and impressions and CTR only
 * where the page expects the stored history (`historyExpected`, stillstats#364), as
 * `chartsExpectedOf` counts their charts.
 */
export function tableExpectedIn(
  metrics: MetricSet,
  revenueConsented: boolean,
  historyExpected = true,
): boolean {
  const columns: ValueColumn[] = [
    ...numberColumns,
    ...(historyExpected ? historyColumns : []),
    ...(revenueConsented ? revenueColumns : []),
  ]
  return columns.some((column) => columnShownIn(column, metrics))
}

/**
 * Every column the numbers table under the charts can show: the day, then its numbers, then the
 * history's columns, which show only when the days carry the stored history, then the revenue
 * columns, which show only when the days carry revenue, then the average columns, which show only
 * where `averages` names them and the days carry their figure.
 */
export const viewsColumns = [
  'day',
  ...numberColumns,
  ...historyColumns,
  ...revenueColumns,
  ...averageColumns,
] as const
export type ViewsColumn = (typeof viewsColumns)[number]

/** How the numbers table is sorted: by one column, highest or latest first, or lowest or earliest. */
export type ViewsSort = TableSort<ViewsColumn>

export const defaultViewsSort: ViewsSort = { column: 'day', direction: 'descending' }

/** The numbers table's sort, named by its column's heading, as a screen reader announces it. */
export function tableSortLabelOf(
  { column, direction }: ViewsSort,
  headings: Partial<Record<ViewsColumn, string>>,
): string {
  return sortAnnouncementOf(headings[column] ?? '', direction === 'descending', column === 'day')
}

/**
 * YouTube's own total over the window, never a sum of its days, with its revenue and the currency
 * every revenue amount, the days' included, is in, when the days carry revenue, and the stored
 * history's impressions and channel CTR over the range, when the days carry it, and YouTube's own
 * average view duration and Average viewed for the range, for the average columns' total row.
 */
export type ViewsTotal = Record<NumberColumn, number> &
  Partial<RevenueAmounts> &
  Pick<ChannelDay, 'impressions' | 'ctr' | AverageColumn> & {
    currency?: RevenueCurrency
    /** The first day of the channel's stored history, even when it precedes the range. */
    firstDay?: string
  }

/**
 * One row of the table, as the screen shows it: a text for each of the table's columns, and under a
 * grouping, how much of its period the row holds ("4 of 7 days"), and how much of it the stored
 * history holds for its impressions and CTR, when less.
 */
export type ViewsRow = {
  /** The row's own key: its period's first day, as two weeks a year apart share a name. */
  key: string
  day: string
  partial?: string
  historyPartial?: string
} & Partial<Record<ValueColumn, string>>

export interface ViewsTable {
  /**
   * The columns the table shows, in order: the day, then its numbers, in the fixed column order or
   * the screen's cards' (`order`, stillstats#397).
   */
  columns: ['day', ...ValueColumn[]]
  /** The sort in force: the one asked for, or newest day first when its column is hidden. */
  sort: ViewsSort
  rows: ViewsRow[]
  /**
   * YouTube's own total, always, apart from the rows so no sort moves it. The charts' mode never
   * changes it: the running total's last point can differ from it.
   */
  total: Partial<Record<ValueColumn, string>>
}

interface PeriodInWindow {
  /** The period the row stands for: the day itself under Day. */
  period: Period
  /** The period's place in the window: its first period is 0. */
  place: number
}

/** The revenue amounts of a day or the total, a missing one as 0. */
function amountsOf(numbers: ViewsTotal): RevenueAmounts {
  return {
    estimatedRevenue: numbers.estimatedRevenue ?? 0,
    estimatedAdRevenue: numbers.estimatedAdRevenue ?? 0,
    estimatedRedPartnerRevenue: numbers.estimatedRedPartnerRevenue ?? 0,
  }
}

/**
 * A column's raw value: RPM is the revenue `rpmRevenueOf` counts per 1,000 engaged views, the whole
 * revenue or, with the RPM switch on (`adsAndPremiumOnly`), ads and YouTube Premium only, none with
 * no engaged views; other sources is the revenue less its ad and YouTube Premium parts. Impressions
 * and CTR are none on a day the history does not hold, and CTR none with no impressions.
 */
function columnValueOf(
  numbers: ViewsTotal,
  column: ValueColumn,
  adsAndPremiumOnly: boolean,
): number | null {
  if (isHistoryColumn(column) || isAverageColumn(column)) return numbers[column] ?? null
  if (column === 'rpm')
    return rpmOf(rpmRevenueOf(amountsOf(numbers), adsAndPremiumOnly), numbers.engagedViews)
  if (column !== 'otherSources') return numbers[column] ?? 0
  return otherSourcesOf(amountsOf(numbers))
}

/**
 * The raw value a column sorts by, never its formatted text: watch time sorts by its minutes. None
 * for a day with no RPM.
 */
function sortValueOf(
  { period, place }: PeriodInWindow,
  column: ViewsColumn,
  adsAndPremiumOnly: boolean,
): number | null {
  // The periods, and the days after publish, run in the window's order, so its place sorts both.
  if (column === 'day') return place
  return columnValueOf(period.point, column, adsAndPremiumOnly)
}

function numberTextsOf(
  numbers: ViewsTotal,
  cells: ValueCell[],
  adsAndPremiumOnly: boolean,
  locale?: string,
): Partial<Record<ValueColumn, string>> {
  return Object.fromEntries(
    cells.map(({ column, textOf }) => {
      const value = columnValueOf(numbers, column, adsAndPremiumOnly)
      // A value there is none of, such as RPM with no engaged views, is an empty cell.
      return [column, value === null ? '' : textOf(value, locale)]
    }),
  )
}

/** The order of two values: a value there is none of runs after every number, in either direction. */
function compareValues(a: number | null, b: number | null, sign: number): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0)
  return sign * (a - b)
}

function sorted(
  periods: PeriodInWindow[],
  { column, direction }: ViewsSort,
  adsAndPremiumOnly: boolean,
): PeriodInWindow[] {
  const sign = direction === 'ascending' ? 1 : -1
  const sortKeyOf = (row: PeriodInWindow) => sortValueOf(row, column, adsAndPremiumOnly)
  // A tie keeps the newest period first, so the order never depends on the sort before it.
  return periods.toSorted(
    (a, b) => compareValues(sortKeyOf(a), sortKeyOf(b), sign) || b.place - a.place,
  )
}

/**
 * The numbers table under the charts: each day as YouTube reports it, sorted on their numbers, and
 * the total YouTube reports for the window, whatever mode the charts draw in. Its revenue columns
 * show only when the days carry revenue and the total names their currency, which every amount
 * shows in, and the source columns among them only with `sources`, the creator's saved choice. Its
 * RPM, in the rows, the total row and the sort, follows the RPM switch (`adsAndPremiumOnly`), off
 * by default. Its impressions and CTR columns show only when the days carry the stored history,
 * empty on a day it does not hold, the total row the history's over the range. Each value column
 * shows only when its metric is in the metric set (`metrics`, stillstats#124), every metric by
 * default: Revenue only's set gives the date and the revenue alone, with the source columns under
 * the same rule (stillstats#102). Its rows are the periods `periodsOf` groups the days into
 * (stillstats#249), each day on its own under Day: each row is named for its period and, under a
 * grouping, carries how much of it the range and the history hold. Its value columns run in the
 * fixed column order, or, given `order`, a screen's charts in the order of its cards, in that
 * order (`tableColumnOrderOf`, stillstats#397): the order moves
 * the columns, the rows' texts and the total row's with them, and never changes which show. The
 * average columns of `averages` show among them, each at its chart's place, where the days carry
 * its figure (stillstats#636, stillstats#591): none by default, as on a video's detail screen. A
 * row's is its point's, and the total row's YouTube's own for the range, never worked out from the
 * rows.
 */
export function viewsTableOf(
  periods: Period[],
  total: ViewsTotal,
  asked: ViewsSort,
  locale?: string,
  {
    sources = false,
    adsAndPremiumOnly = false,
    metrics = everyMetric,
    order,
    averages = [],
  }: {
    sources?: boolean
    adsAndPremiumOnly?: boolean
    metrics?: MetricSet
    order?: readonly ChartCard[] | undefined
    averages?: readonly AverageColumn[]
  } = {},
): ViewsTable {
  const days = periods.map(({ point }) => point)
  const fixed = valueCellsOf(
    daysCarryRevenue(days) ? total.currency : undefined,
    daysCarryHistory(days),
    averages.filter((column) => averageCells[column].carried(days)),
  )
  const columnOrder = order && tableColumnOrderOf(order)
  const cells = (
    columnOrder
      ? fixed.toSorted((a, b) => columnOrder.indexOf(a.column) - columnOrder.indexOf(b.column))
      : fixed
  )
    .filter(({ column }) => sources || !isSourceColumn(column))
    .filter(({ column }) => columnShownIn(column, metrics))
  const columns: ViewsTable['columns'] = ['day', ...cells.map(({ column }) => column)]
  const sort = (columns as string[]).includes(asked.column) ? asked : defaultViewsSort
  const historyShown = cells.some(({ column }) => isHistoryColumn(column))
  const rows = sorted(
    periods.map((period, place) => ({ period, place })),
    sort,
    adsAndPremiumOnly,
  ).map(({ period }) => ({
    key: period.start,
    day: periodNameOf(period, locale),
    ...(period.partial ? { partial: period.partial } : {}),
    ...(historyShown && period.historyPartial ? { historyPartial: period.historyPartial } : {}),
    ...numberTextsOf(period.point, cells, adsAndPremiumOnly, locale),
  }))
  return { columns, sort, rows, total: numberTextsOf(total, cells, adsAndPremiumOnly, locale) }
}

/** The body rows the numbers table's box shows before it scrolls. */
const shownBodyRows = 10

/**
 * The rows the numbers table's box holds before it scrolls: the heading row, the revenue sources'
 * heading row when `sources` shows them, ten body rows, and the total row, in either chart mode.
 */
export function numbersTableBoxRowsOf(sources: boolean): number {
  return (sources ? 2 : 1) + shownBodyRows + 1
}

/**
 * The days a window is expected to hold before the answer lands (stillstats#357). A fixed-day
 * calendar window and a window after publish hold every day, as a video older than the window
 * answers; a video still inside its window answers fewer, and so does a channel younger than its
 * window. A custom range holds its own count of days, as a window of that length does. Lifetime
 * and the calendar month windows (`last12months`, `last24months`), whose day count depends on the
 * bounds the answer carries, have none before bounds arrive. With `bounds`, the channel's days
 * from its last answer, Lifetime and a calendar window hold the days they cut it to (`prefillOf`),
 * as the answer will (stillstats#336).
 */
export function windowDaysOf(
  choice: WindowChoice,
  bounds: RangeBounds | null = null,
): number | null {
  if (bounds !== null && !isWindowAfterPublish(choice.window)) {
    const { from, to } = prefillOf(choice, bounds)
    return from === '' ? null : Math.max(0, rangeDaysOf({ from, to }))
  }
  if (choice.window === 'lifetime' || isCalendarMonthWindow(choice.window)) {
    return null
  }
  return choice.window === 'custom' ? rangeDaysOf(choice.range) : videoWindowDays[choice.window]
}

/**
 * The rows the numbers table is expected to show over a window under `grouping`, so its placeholder
 * takes its height: its box's rows, with as many body rows as the window is expected to hold periods
 * up to ten. A custom range holds the periods its own days fall in (`periodCountOf`). Under a
 * grouping (stillstats#336), `bounds`, the channel's days from its last answer when there is one,
 * start and end Lifetime and a calendar window as the API does (`prefillOf`). Otherwise a window holds
 * the most periods its days (`windowDaysOf`) can fall in (`mostPeriodsOf`), a month window's days
 * at the most they can be, and Lifetime the whole box.
 */
export function numbersTableRowsOf(
  choice: WindowChoice,
  sources: boolean,
  grouping: ChartGrouping,
  bounds: RangeBounds | null,
): number {
  const box = numbersTableBoxRowsOf(sources)
  const periods = periodsExpectedOf(choice, grouping, bounds)
  if (periods === null) return box
  return box - shownBodyRows + Math.min(periods, shownBodyRows)
}

/** The periods a window is expected to hold under `grouping`, as `numbersTableRowsOf` counts them. */
function periodsExpectedOf(
  choice: WindowChoice,
  grouping: ChartGrouping,
  bounds: RangeBounds | null,
): number | null {
  const cut = grouping !== 'day' && bounds !== null && !isWindowAfterPublish(choice.window)
  if (choice.window === 'custom' || cut) {
    const { from, to } = prefillOf(choice, bounds)
    return from === '' ? null : periodCountOf(from, to, grouping)
  }
  const { window } = choice
  const days =
    window === 'last12months' ? 366 : window === 'last24months' ? 731 : windowDaysOf(choice)
  return days === null ? null : mostPeriodsOf(days, grouping)
}
