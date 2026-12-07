import { type CSSProperties, useId, useState } from 'react'
import type { Period } from './chart-grouping.ts'
import {
  defaultViewsSort,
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
import type { ChartDay } from './views-chart.ts'

export interface NumbersTableText {
  caption: string
  headings: Record<ViewsColumn, string>
  total: string
}

/**
 * The charts' numbers, always in view: a box ten body rows high that scrolls under its heading rows,
 * sorted by any heading, the sort announced to a screen reader. Its rows are always each day's own
 * numbers, or each period's under a grouping, and its foot always YouTube's own total, which stays last whatever the sort and in view
 * at the box's bottom: the charts' mode never changes the table. With revenue, a button above it
 * shows or hides the revenue source columns, which then sit under their own heading. The sort lives
 * only here: it is not in the address and sends no event. Its columns are those of the saved
 * metric set (`metricSetOf`, stillstats#124): in Revenue only, the date and the revenue alone, with
 * the same button and source columns (stillstats#102). Under a grouping (stillstats#249) its rows
 * are the periods (`periods`), each named for its period, with "4 of 7 days" under the name of one
 * the range holds only part of, and under the impressions and CTR of one the history holds less of.
 */
export function NumbersTable({
  days,
  periods,
  total,
  text,
}: {
  days: ChartDay[]
  /** The periods `days` stand for under a grouping, one per day. */
  periods?: Period[]
  total: ViewsTotal
  text: NumbersTableText
}) {
  const [asked, setSort] = useState<ViewsSort>(defaultViewsSort)
  const { saved } = usePreferences()
  const captionId = useId()
  const {
    columns,
    sort,
    rows,
    total: totalRow,
  } = viewsTableOf(days, total, asked, undefined, {
    sources: revenueSourcesOf(saved),
    adsAndPremiumOnly: rpmAdsAndPremiumOnlyOf(saved),
    metrics: metricSetOf(saved),
    periods,
  })
  const [, ...valueColumns] = columns
  const sourceColumns = columns.filter(isSourceColumn)
  const grouped = sourceColumns.length > 0

  function headingOf(column: ViewsColumn, rowSpan?: number) {
    return (
      <SortableHeading
        key={column}
        label={text.headings[column]}
        sort={headingSortOf(column, sort)}
        onSort={setSort}
        rowSpan={rowSpan}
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
        className="numbers-table"
        style={{ '--rows': numbersTableBoxRowsOf(grouped) } as CSSProperties}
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
              {columns
                .filter((column) => !isSourceColumn(column))
                .map((column) => headingOf(column, grouped ? 2 : undefined))}
              {grouped && (
                <th scope="colgroup" colSpan={sourceColumns.length} className="numbers-table-group">
                  {revenueSourcesText.heading}
                </th>
              )}
            </tr>
            {grouped && <tr>{sourceColumns.map((column) => headingOf(column))}</tr>}
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.day}>
                <th scope="row">
                  {row.day}
                  {row.partial && <span className="numbers-table-held">{row.partial}</span>}
                </th>
                {valueColumns.map((column) => (
                  <td key={column}>
                    {row[column]}
                    {row.historyPartial && (column === 'impressions' || column === 'ctr') && (
                      <span className="numbers-table-held">{row.historyPartial}</span>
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
