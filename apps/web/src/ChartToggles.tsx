import { type ChartCardChoice, metricChartsText } from './metric-charts.ts'

/**
 * The charts card's heading toggles (stillstats#291): one per chart
 * the days draw (`choice.charts`), in the order of the screen's cards (stillstats#394), named for
 * its chart by its heading (`metricChartsText.headings`, which the channel summary and a video's
 * detail screen share, stillstats#481), a name that never changes with its state, and pressed
 * while its chart shows. A press goes through the same `choose`
 * as a card's, so a toggle here and its card always show the same state, and it saves the set,
 * writes the address and sends `chart_toggled` as a card's press does. The toggle of the screen's
 * fallback (`choice.fallback`, stillstats#351) is pressed and `aria-disabled`, and a press on it
 * does nothing, as on its card. On the charts card the group has no name of its own, as each
 * button's name already says its chart; with `labelledBy`, as in the phone's Chart options sheet
 * (stillstats#572), the visible label that id names, "Show charts", names it.
 */
export function ChartToggles({
  choice,
  labelledBy,
}: {
  choice: ChartCardChoice
  labelledBy?: string | undefined
}) {
  return (
    <fieldset className="chart-toggles" aria-labelledby={labelledBy}>
      {choice.charts.map((card) => (
        <button
          key={card}
          type="button"
          className="button button-quiet chart-toggle"
          aria-pressed={choice.shown.includes(card)}
          aria-disabled={card === choice.fallback || undefined}
          onClick={() => choice.choose(card)}
        >
          {metricChartsText.headings[card]}
        </button>
      ))}
    </fieldset>
  )
}
