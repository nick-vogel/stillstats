import type { ChartCard } from '@creator-analytics/api-types'
import type { ChartCardChoice } from './metric-charts.ts'

/**
 * With `release_chart_toggles` on, the charts card's heading toggles (stillstats#291): one per chart
 * the days draw (`choice.charts`), in the order of the screen's cards (stillstats#394), named for
 * its chart by the heading that chart has on this screen (`headings`, `chartHeadingsOf`,
 * stillstats#293), a name that never changes with its state, and pressed while its chart shows. A press goes through the same `choose`
 * as a card's, so a toggle here and its card always show the same state, and it saves the set,
 * writes the address and sends `chart_toggled` as a card's press does. The toggle of the screen's
 * fallback (`choice.fallback`, stillstats#351) is pressed and `aria-disabled`, and a press on it
 * does nothing, as on its card.
 */
export function ChartToggles({
  choice,
  headings,
}: {
  choice: ChartCardChoice
  headings: Record<ChartCard, string>
}) {
  return (
    // A group with no name of its own, as each button's name already says its chart.
    <fieldset className="chart-toggles">
      {choice.charts.map((card) => (
        <button
          key={card}
          type="button"
          className="button button-quiet chart-toggle"
          aria-pressed={choice.shown.includes(card)}
          aria-disabled={card === choice.fallback || undefined}
          onClick={() => choice.choose(card)}
        >
          {headings[card]}
        </button>
      ))}
    </fieldset>
  )
}
