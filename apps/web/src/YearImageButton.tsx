import type { YearReportAnswer, YearReportMetric } from '@creator-analytics/api-types'
import { lazy, Suspense, useRef, useState } from 'react'
import { track } from './analytics.ts'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import { yearImageOpenedEvent, yearReportText } from './year-report.ts'

const YearImagePanel = lazy(() =>
  import('./YearImagePanel.tsx').then((m) => ({ default: m.YearImagePanel })),
)

/**
 * The button that opens the panel of the **Year image** (stillstats#688). The panel, the picture's
 * layout and its drawing load on the first press. The panel belongs to the report it opened on, so
 * another year or channel closes it, as the browser's Back can under it. While a report is read the
 * button does nothing, but it can hold the focus the closing panel gives back.
 */
export function YearImageButton({
  report,
  channel,
  shown,
  adsAndPremiumOnly,
}: {
  /** The report on the page, or null while it is read. */
  report: YearReportAnswer | null
  /** The channel's name, as the picture shows it. */
  channel: string
  /** The metrics the page shows. */
  shown: readonly YearReportMetric[]
  /** Whether RPM counts ads and YouTube Premium alone, as the page's own does. */
  adsAndPremiumOnly: boolean
}) {
  const [openedOn, setOpenedOn] = useState<YearReportAnswer | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const open = report !== null && openedOn === report

  function press() {
    if (report === null || open) return
    setOpenedOn(report)
    track(yearImageOpenedEvent)
  }

  return (
    <>
      <button
        type="button"
        ref={button}
        className="button button-quiet"
        aria-haspopup="dialog"
        aria-disabled={report === null || undefined}
        onClick={press}
      >
        {yearReportText.shareImage}
      </button>
      {openedOn && (
        <ChunkErrorBoundary>
          <Suspense fallback={null}>
            <YearImagePanel
              open={open}
              onClose={() => setOpenedOn(null)}
              button={button}
              report={openedOn}
              channel={channel}
              shown={shown}
              adsAndPremiumOnly={adsAndPremiumOnly}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}
    </>
  )
}
