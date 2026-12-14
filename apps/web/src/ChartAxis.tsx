import { type Ref, useCallback, useState } from 'react'
import { type AxisTick, holdTrackWidthOn } from './chart-axis.ts'

/** Measure one axis per stack, after the y labels' gutter. A different first plot takes over
 * the observer when a chart is hidden or reordered. */
export function useAxisWidth() {
  const [widthRem, setWidthRem] = useState(0)
  const measure = useCallback((axis: HTMLDivElement | null) => {
    if (!axis) return
    return holdTrackWidthOn(axis, window.ResizeObserver, (width) => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      setWidthRem(rem ? width / rem : 0)
    })
  }, [])
  return { widthRem, measure }
}

export function ChartAxis({
  ticks,
  measure,
  retention = false,
}: {
  ticks: AxisTick[]
  measure?: Ref<HTMLDivElement>
  retention?: boolean
}) {
  return (
    <div
      className={retention ? 'retention-chart-axis' : 'metric-charts-axis'}
      ref={measure}
      aria-hidden="true"
    >
      {ticks.map(({ place, label }) => (
        <div key={place} className="chart-tick" style={{ left: `${place * 100}%` }}>
          {label && <span>{label}</span>}
        </div>
      ))}
    </div>
  )
}
