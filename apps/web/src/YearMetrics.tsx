import type { YearReportMetric } from '@creator-analytics/api-types'
import { useId, useLayoutEffect, useRef } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { track } from './analytics.ts'
import { OptionsSheet } from './OptionsSheet.tsx'
import { useOptionsSheet } from './OptionsSheetButton.tsx'
import { PickerField, pickerTriggerClassOf } from './PickerField.tsx'
import { usePickerPanel } from './wide-viewport.ts'
import {
  metricChecklistOf,
  metricCountOf,
  metricToggledEvent,
  nextMetricsOf,
  yearReportText,
} from './year-report.ts'

/**
 * The Year report's Metrics field (stillstats#679): a button beside the year that says how many of
 * the metrics are on and opens the checklist of them, in a panel under it where the date range
 * picker opens its own, and in the options sheet on any other screen. Focus moves to the first box
 * that can be changed, and back to the button on closing. A tick takes effect at once, sends
 * `year_report_metric_toggled` and leaves the checklist open. A failed save's text shows in the
 * open checklist, which covers the page on a phone, and else as the bar's own last line.
 */
export function YearMetrics({
  chosen,
  failure,
  onChoose,
}: {
  chosen: readonly YearReportMetric[]
  /** Why the newest choice was not saved, else null. */
  failure: string | null
  onChoose: (metrics: YearReportMetric[]) => void
}) {
  const triggerId = useId()
  const wide = usePickerPanel()
  // Each closes when the screen turns to the other's, so neither is found open on a turn back.
  const panel = useOptionsSheet(wide)
  const sheet = useOptionsSheet(!wide)
  const open = panel.open || sheet.open
  const count = metricCountOf(chosen)

  const field = useRef<HTMLDivElement>(null)
  const wasWide = useRef(wide)
  const refocusTrigger = useRef(false)
  if (wasWide.current !== wide && (open || field.current?.contains(document.activeElement))) {
    refocusTrigger.current = true
  }
  useLayoutEffect(() => {
    wasWide.current = wide
    if (!refocusTrigger.current) return
    refocusTrigger.current = false
    field.current?.querySelector<HTMLButtonElement>('[data-slot="year-metrics-trigger"]')?.focus()
  }, [wide])

  const trigger = {
    id: triggerId,
    'data-slot': 'year-metrics-trigger',
    'aria-label': `${yearReportText.metrics}, ${count}`,
    className: pickerTriggerClassOf(open),
    children: count,
  }
  const checklist = (
    <MetricChecklist
      chosen={chosen}
      failure={failure}
      onToggle={(metric, on) => {
        onChoose(nextMetricsOf(chosen, metric, on))
        track(metricToggledEvent(metric, on))
      }}
    />
  )

  return (
    <>
      <PickerField
        ref={field}
        label={yearReportText.metrics}
        triggerId={triggerId}
        className="year-field"
      >
        {wide ? (
          <Popover open={panel.open} onOpenChange={panel.setOpen}>
            <PopoverTrigger {...trigger} />
            <PopoverContent layer="top" aria-label={yearReportText.metricsToInclude}>
              {checklist}
            </PopoverContent>
          </Popover>
        ) : (
          <button
            {...trigger}
            type="button"
            ref={sheet.button}
            aria-haspopup="dialog"
            aria-expanded={sheet.open}
            onClick={() => sheet.setOpen(true)}
          />
        )}
      </PickerField>
      {!wide && (
        <OptionsSheet
          sheet={sheet}
          title={yearReportText.metricsToInclude}
          closeName={yearReportText.closeMetrics}
          doneText={yearReportText.done}
          slot="year-metrics-sheet"
        >
          {checklist}
        </OptionsSheet>
      )}
      {failure && !open && (
        <p role="alert" className="year-metrics-failure">
          {failure}
        </p>
      )}
    </>
  )
}

/** The boxes, one for each metric in the page's order, under the checklist's name. */
function MetricChecklist({
  chosen,
  failure,
  onToggle,
}: {
  chosen: readonly YearReportMetric[]
  failure: string | null
  onToggle: (metric: YearReportMetric, on: boolean) => void
}) {
  return (
    <fieldset className="year-metrics-choice">
      <legend>{yearReportText.metricsToInclude}</legend>
      <div className="year-metrics-options">
        {metricChecklistOf(chosen).map(({ metric, label, checked, disabled }) => (
          <label key={metric}>
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={({ target }) => onToggle(metric, target.checked)}
            />
            {label}
          </label>
        ))}
      </div>
      {failure && <p role="alert">{failure}</p>}
    </fieldset>
  )
}
