import type { CSSProperties, ReactNode } from 'react'
import type { Placed, SummaryGridItem } from './summary-grid.ts'

/**
 * The channel summary's grid (stillstats#127): one child per item, in order, each carrying its card
 * type and its width, height, start column and start row as custom properties, which the stylesheet
 * places it by on a wide screen; a phone stacks the children in the same order. React sets the
 * properties through the CSSOM, so the content security policy has nothing to allow. A metric
 * card's child is a `dl` around its `MetricCard`; the notes' child carries no card type.
 */
export function SummaryGrid({
  items,
  children,
}: {
  items: Placed<SummaryGridItem>[]
  /** What the item's child holds. */
  children: (item: Placed<SummaryGridItem>) => ReactNode
}) {
  return (
    <div className="summary-grid">
      {items.map((item) => {
        const style = {
          '--card-width': item.width,
          '--card-rows': item.rows,
          '--card-column': item.column,
          '--card-row': item.row,
        } as CSSProperties
        if (item.type === 'notes') {
          return (
            <div key={item.key} className="summary-grid-notes" style={style}>
              {children(item)}
            </div>
          )
        }
        const Child = item.card ? 'dl' : 'div'
        return (
          <Child key={item.key} data-card-type={item.type} style={style}>
            {children(item)}
          </Child>
        )
      })}
    </div>
  )
}
