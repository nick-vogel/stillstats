// Read by the tests that render App in happy-dom: a chart's point through its slider, whose live
// region reads the hover card at a point, which needs no layout.
import { act } from 'react'

/** The landed chart headed `heading`. */
export function chartIn(container: HTMLElement, heading: string): HTMLElement {
  const chart = [...container.querySelectorAll<HTMLElement>('.metric-chart')].find(
    (each) => each.querySelector('h2')?.textContent === heading,
  )
  if (!chart) throw new Error(`No chart headed ${heading}`)
  return chart
}

/**
 * What the chart headed `heading` reads at its point `index`, 0 the first, -1 the last: its
 * hover card's values, as its slider's live region announces them after a key step.
 */
export async function readingAt(container: HTMLElement, heading: string, index: number) {
  const chart = chartIn(container, heading)
  const plot = chart.querySelector<HTMLElement>('.chart-plot')
  if (!plot) throw new Error(`No plot in the chart headed ${heading}`)
  const key = (name: string) =>
    act(async () => {
      plot.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
    })
  await act(async () => plot.focus())
  // A step from the other end first, so the live region reads this render's card even when the
  // cursor is already at the point.
  if (index < 0) {
    await key('Home')
    await key('End')
  } else {
    await key('End')
    await key('Home')
    for (let step = 0; step < index; step += 1) await key('ArrowRight')
  }
  return chart.querySelector('p.visually-hidden[aria-live="polite"] > span')?.textContent
}
