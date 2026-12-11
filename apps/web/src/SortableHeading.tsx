import type { ToggletipNote } from './card-notes.ts'
import { Toggletip } from './Toggletip.tsx'
import { directionMarks, type HeadingSort } from './tables.ts'

/**
 * A column heading of a sorted table, the video list's, the numbers table's or the since publish
 * table's: a button with the heading and its direction mark that moves to the next sort, under the
 * heading's `aria-sort`. A heading its table cannot sort by is its text alone. With a `note`, the
 * note's info button follows the sort control as its sibling, so a press on either acts on that one
 * alone (stillstats#383).
 */
export function SortableHeading<Sort>({
  label,
  sort,
  onSort,
  className,
  rowSpan,
  note = null,
}: {
  label: string
  sort: HeadingSort<Sort> | null
  onSort: (next: Sort) => void
  className?: string | undefined
  rowSpan?: number | undefined
  note?: ToggletipNote | null | undefined
}) {
  const heading = sort ? (
    <button type="button" className="sortable-heading" onClick={() => onSort(sort.next)}>
      {label}
      <span aria-hidden="true">{directionMarks[sort.direction]}</span>
    </button>
  ) : (
    label
  )
  return (
    <th scope="col" rowSpan={rowSpan} className={className} aria-sort={sort?.direction}>
      {note ? (
        <span className="heading-with-info">
          {heading}
          <Toggletip note={note} />
        </span>
      ) : (
        heading
      )}
    </th>
  )
}
