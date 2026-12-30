import { hubHoverCardIn, hubPeriodIn, hubViewsChartIn } from '../selectors/analytics.ts'
import { type DayPoint, pointAt } from './chart-scale.ts'
import { renderHoverRow } from './render.ts'

type ViewsChart = NonNullable<ReturnType<typeof hubViewsChartIn>>

/** What a chart shows by its labels, which change with its period and its days. */
const labelsOf = ({ scaleLabels, dateLabels }: ViewsChart): string =>
  JSON.stringify([scaleLabels, dateLabels])

/** Where the guide line stands on the chart, as a share of its width. */
function shareOf(guide: Element, plot: Element): number {
  const [line, area] = [guide, plot].map((part) => part.getBoundingClientRect()) as [
    DOMRect,
    DOMRect,
  ]
  return (line.left + line.width / 2 - area.left) / area.width
}

/**
 * Keeps the hovered day's engaged views in the card Studio opens on `chart` (stillstats#917), whose
 * line runs through `points`, one per processed day of its `length` days. Studio takes the card's
 * content out and puts its body back for each day, with the last day's row still in it, and places
 * the card by that height, so the row is put right before the browser paints. The day is where
 * Studio's guide line stands, and nothing in the card is read. Studio keeps the same chart when the
 * creator picks another period, so a chart whose period or labels have changed gets no row until its
 * own line is up, and so does one whose `line` is off the page. Answers how to stop, which leaves nothing in the card.
 */
export function keepHoverRow({
  document,
  section,
  chart,
  line,
  points,
  length,
  locale,
}: {
  document: Document
  section: Element
  chart: ViewsChart
  line: Element
  points: readonly DayPoint[]
  length: number
  locale: string | undefined
}): () => void {
  const words = hubPeriodIn(section)?.words
  const labels = labelsOf(chart)
  const numbers = new Intl.NumberFormat(locale)
  let ours:
    | (ReturnType<typeof renderHoverRow> & {
        body: Element
        /** Where the body stood, and how high, when Studio placed the card. */
        placed: DOMRect
        point: DayPoint | undefined
      })
    | undefined

  function remove(): void {
    ours?.remove()
    ours = undefined
  }

  function fill(): void {
    // The page watcher clears the page's surfaces by itself, as when the creator picks another tab.
    const now = line.isConnected ? hubViewsChartIn(section) : null
    const card = now && hubHoverCardIn(now)
    const stands = now && hubPeriodIn(section)?.words === words && labelsOf(now) === labels
    const point =
      card && stands ? pointAt(points, { x: shareOf(card.guide, now.plot), length }) : undefined
    // Studio takes the lift out with the card's content each time it places the card.
    const same = ours?.lift.isConnected && ours.body === card?.body ? ours : undefined
    if (same && same.point === point) return
    const placed = same?.placed ?? card?.body.getBoundingClientRect()
    remove()
    if (!card || !placed) return
    const { content, body } = card
    const figure = point && numbers.format(point.engagedViews)
    const drawn = renderHoverRow({ document, surface: 'analytics', content, body, placed, figure })
    ours = { ...drawn, body, placed, point }
  }

  const observer = new MutationObserver(fill)
  const around = chart.holder.parentElement
  if (around) observer.observe(around, { childList: true, subtree: true, attributeFilter: ['x1'] })
  fill()
  return () => {
    observer.disconnect()
    remove()
  }
}
