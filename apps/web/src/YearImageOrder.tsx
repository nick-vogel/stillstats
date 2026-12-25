import type { YearReportMetric } from '@creator-analytics/api-types'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { useId, useState } from 'react'
import {
  imageOrderOf,
  mostImageMetrics,
  movedImageMetricsOf,
  type PlacedMetric,
  yearImageText,
} from './year-image.ts'

const allPlaces = Array.from({ length: mostImageMetrics }, (_, index) => index + 1)

/**
 * The picked metrics in the order the picture has them, the large one first, each with a button to
 * move it up and one to move it down (stillstats#695). The list always has a place for as many as a
 * picture holds, so the checklist under it stays where it is. A button with nowhere to go is faded
 * and does nothing, but it can hold the focus, which stays on the pressed button at both ends.
 */
export function YearImageOrder({
  picked,
  onOrder,
}: {
  picked: readonly YearReportMetric[]
  onOrder: (order: YearReportMetric[]) => void
}) {
  // What a move said, which belongs to the order it made: a tick after it takes the words away, so
  // the same place is heard again when a later move leads there.
  const [said, setSaid] = useState<{ of: readonly YearReportMetric[]; text: string } | null>(null)
  // How often each metric's row was made anew (`move`), a part of its key.
  const [made, setMade] = useState<Partial<Record<YearReportMetric, number>>>({})
  const titleId = useId()

  function move({ metric, label }: PlacedMetric, by: -1 | 1) {
    const order = movedImageMetricsOf(picked, metric, by)
    const place = order.indexOf(metric)
    // React moves the row that goes down and leaves the other. On a press of "down" that takes the
    // pressed button off the page for a moment, and a screen reader says its name again over the
    // move. A neighbor made anew lets the pressed row stay.
    const neighbor = order[place - 1]
    if (by === 1 && neighbor) setMade({ ...made, [neighbor]: (made[neighbor] ?? 0) + 1 })
    setSaid({ of: order, text: yearImageText.moved(label, place + 1, order.length) })
    onOrder(order)
  }

  return (
    <div className="year-image-order">
      <p id={titleId}>{yearImageText.order}</p>
      <ol aria-labelledby={titleId}>
        {imageOrderOf(picked).map((placed, index) => (
          <li key={`${placed.metric} ${made[placed.metric] ?? 0}`}>
            <PlaceNumber place={index + 1} />
            <span className="year-image-placed">{placed.label}</span>
            {picked.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label={yearImageText.moveUp(placed.label)}
                  aria-disabled={!placed.up || undefined}
                  onClick={() => placed.up && move(placed, -1)}
                >
                  <ChevronUpIcon aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={yearImageText.moveDown(placed.label)}
                  aria-disabled={!placed.down || undefined}
                  onClick={() => placed.down && move(placed, 1)}
                >
                  <ChevronDownIcon aria-hidden="true" />
                </button>
              </>
            )}
          </li>
        ))}
        {allPlaces.slice(picked.length).map((place) => (
          <li key={place} aria-hidden="true">
            <PlaceNumber place={place} />
          </li>
        ))}
      </ol>
      {/* Read whole, or a screen reader may say only the figure that changed. */}
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {said?.of === picked ? said.text : ''}
      </p>
    </div>
  )
}

/** A place's number, for the eye alone: a screen reader counts the list itself. */
function PlaceNumber({ place }: { place: number }) {
  return (
    <span className="year-image-place" aria-hidden="true">
      {place}
    </span>
  )
}
