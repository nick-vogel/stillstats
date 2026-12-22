import type { ChartCard } from '@creator-analytics/api-types'
import { type CSSProperties, useId, useState } from 'react'
import { otherSourcesNoteOf } from './card-notes.ts'
import type { Period } from './chart-grouping.ts'
import {
  type AverageColumn,
  averageColumns,
  defaultViewsSort,
  isHistoryColumn,
  numbersTableBoxRowsOf,
  tableSortLabelOf,
  type ViewsColumn,
  type ViewsSort,
  type ViewsTotal,
  viewsTableOf,
} from './numbers-table.ts'
import {
  metricSetOf,
  revenueSourcesOf,
  rpmAdsAndPremiumOnlyOf,
  usePreferences,
} from './preferences.ts'
import { RevenueSourcesButton } from './RevenueSourcesButton.tsx'
import { SortableHeading } from './SortableHeading.tsx'
import { headingSortOf, isSourceColumn, revenueSourcesText } from './tables.ts'

/**
 * "4 of 7 days" after a period's name or figure, spaced from it by its margin on screen and by a
 * comma a screen reader reads, so the two never run together as one number.
 */
function HeldDays({ label }: { label: string }) {
  return (
    <span className="numbers-table-held">
      <span className="visually-hidden">, </span>
      {label}
    </span>
  )
}

export interface NumbersTableText {
  caption: string
  headings: Record<ViewsColumn, string>
  /**
   * Whether a revenue column's heading holds the note on other sources in its toggletip
   * (`otherSourcesNoteOf`, stillstats#383): the other sources heading while the sources show, the
   * revenue heading while they are hidden. Off when absent.
   */
  otherSourcesNoteInHeading?: boolean | undefined
  total: string
}

/**
 * The charts' numbers, always in view: a box ten body rows high that scrolls under its heading
 * rows, sorted by any heading, the sort announced to a screen reader. Its rows are always each
 * day's own numbers, or each period's under a grouping, and its foot always YouTube's own total,
 * which stays last whatever the sort and in view at the box's bottom: the charts' mode never
 * changes the table. With revenue, a button above it shows or hides the revenue source columns,
 * which then sit under their own heading. The sort lives only here: it is not in the address and
 * sends no event. Its columns are those of the saved metric set (`metricSetOf`, stillstats#124): in
 * Revenue only, the date and the revenue alone, with the same button and source columns
 * (stillstats#102). Its rows are the periods `periodsOf` gives (stillstats#249), each named for its
 * period, with "4 of 7 days" after the name of one the range holds only part of, and after the
 * impressions and CTR of one the history holds less of. Its value columns run in the fixed column
 * order, or, given `order`, in the order of the screen's cards, the revenue sources' heading over
 * their columns wherever they sit, right after RPM (stillstats#397).
 */
export function NumbersTable({
  periods,
  total,
  text,
  order,
  averages,
}: {
  /** The rows' periods (`periodsOf`): each day on its own under Day. */
  periods: Period[]
  total: ViewsTotal
  text: NumbersTableText
  /**
   * The screen's charts in the order of its cards, which the value columns follow
   * (stillstats#397); absent, the fixed column order.
   */
  order?: readonly ChartCard[] | undefined
  /** The average columns it shows (stillstats#636, stillstats#591): none when absent. */
  averages?: readonly AverageColumn[] | undefined
}) {
  const [asked, setSort] = useState<ViewsSort>(defaultViewsSort)
  const { saved } = usePreferences()
  const captionId = useId()
  const {
    columns,
    sort,
    rows,
    total: totalRow,
  } = viewsTableOf(periods, total, asked, undefined, {
    sources: revenueSourcesOf(saved),
    adsAndPremiumOnly: rpmAdsAndPremiumOnlyOf(saved),
    metrics: metricSetOf(saved),
    order,
    ...(averages ? { averages } : {}),
  })
  const [, ...valueColumns] = columns
  const sourceColumns = columns.filter(isSourceColumn)
  const sourcesShown = sourceColumns.length > 0
  const grouped = periods.some(({ grouping }) => grouping !== 'day')
  const averagesShown = averageColumns.some((column) => columns.includes(column))

  function headingOf(column: ViewsColumn, rowSpan?: number) {
    return (
      <SortableHeading
        key={column}
        label={text.headings[column]}
        sort={headingSortOf(column, sort)}
        onSort={setSort}
        rowSpan={rowSpan}
        note={text.otherSourcesNoteInHeading ? otherSourcesNoteOf(column, sourcesShown) : null}
      />
    )
  }

  return (
    <>
      {columns.includes('estimatedRevenue') && <RevenueSourcesButton table="numbers" />}
      {/* A screen reader reads a heading's aria-sort only on entering it, so a new sort is announced here. */}
      <p className="visually-hidden" aria-live="polite">
        {tableSortLabelOf(sort, text.headings)}
      </p>
      <section
        className={[
          'numbers-table',
          ...(grouped ? ['numbers-table-periods'] : []),
          ...(averagesShown ? ['numbers-table-averages'] : []),
        ].join(' ')}
        style={{ '--rows': numbersTableBoxRowsOf(sourcesShown) } as CSSProperties}
        aria-labelledby={captionId}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a keyboard scrolls the box only once it has focus.
        tabIndex={0}
      >
        <table>
          <caption id={captionId} className="visually-hidden">
            {text.caption}
          </caption>
          <thead>
            <tr>
              {/* The revenue sources' heading takes the place of their first column, so it sits
                  over them wherever the columns put them (stillstats#397). */}
              {columns.map((column) =>
                !isSourceColumn(column) ? (
                  headingOf(column, sourcesShown ? 2 : undefined)
                ) : column === sourceColumns[0] ? (
                  <th
                    key="sources"
                    scope="colgroup"
                    colSpan={sourceColumns.length}
                    className="numbers-table-group"
                  >
                    {revenueSourcesText.heading}
                  </th>
                ) : null,
              )}
            </tr>
            {sourcesShown && <tr>{sourceColumns.map((column) => headingOf(column))}</tr>}
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">
                  {row.day}
                  {row.partial && <HeldDays label={row.partial} />}
                </th>
                {valueColumns.map((column) => (
                  <td key={column}>
                    {row[column]}
                    {row.historyPartial && isHistoryColumn(column) && (
                      <HeldDays label={row.historyPartial} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{text.total}</th>
              {valueColumns.map((column) => (
                <td key={column}>{totalRow[column]}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </section>
    </>
  )
}
