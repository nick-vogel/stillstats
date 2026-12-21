import type { Visibility } from '@creator-analytics/api-types'
import { lazy, type ReactNode, Suspense, useState } from 'react'
import { Dialog, DialogClose, DialogSheet, DialogTitle } from '@/components/ui/dialog'
import {
  OptionsSheetButton,
  type OptionsSheetState,
  useOptionsSheet,
} from './OptionsSheetButton.tsx'
import type { ListControl, Route } from './route.ts'
import { trafficSourceNameOf } from './traffic-sources.ts'
import { columnsGroupLabel, listLabel, minImpressionsLabel } from './video-list.ts'

// The phone heading loads with the list. Only a press needs the dialog and its fields.
const VideoSheets = lazy(() => import('./VideoSheets.tsx'))

// Drafts for Nick's word-for-word approval on stillstats#574.
const filtersLabel = 'Filters'

export interface VideoChoices {
  route: Route
  changeControl: (change: ListControl) => void
  history: boolean
  visibility: Visibility
  visibilitySwitch: ReactNode
  columns: ReactNode[]
  sourcesButton: ReactNode
}

function PendingSheet({ sheet, title }: { sheet: OptionsSheetState; title: string }) {
  return (
    <Dialog open={sheet.open} onOpenChange={sheet.setOpen}>
      <DialogSheet
        className="options-sheet"
        aria-busy="true"
        finalFocus={() => sheet.button.current ?? true}
      >
        <div className="options-sheet-header">
          <DialogTitle className="options-sheet-title">{title}</DialogTitle>
        </div>
        <div className="options-sheet-footer">
          <DialogClose className="button options-sheet-done">Done</DialogClose>
        </div>
      </DialogSheet>
    </Dialog>
  )
}

export default function PhoneVideoControls(choices: VideoChoices) {
  const { route, history, visibility, columns, sourcesButton } = choices
  const hasColumns = columns.length > 0 || Boolean(sourcesButton)
  const filters = useOptionsSheet(true)
  const columnSheet = useOptionsSheet(hasColumns)
  // Keep the dialog mounted through closing so Base UI can return focus to its opener.
  const [loaded, setLoaded] = useState(false)
  if (!loaded && (filters.open || columnSheet.open)) setLoaded(true)
  const summary = [
    history && (route.trafficSource ? trafficSourceNameOf(route.trafficSource) : 'All sources'),
    visibility === 'all' ? 'Public, unlisted and private' : 'Public only',
    history &&
      (route.minImpressions
        ? `${minImpressionsLabel} ${route.minImpressions.toLocaleString()}`
        : 'No minimum impressions'),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <>
      <div className="video-list-heading">
        <h2>{listLabel}</h2>
        <OptionsSheetButton sheet={filters} text={filtersLabel} name={filtersLabel} icon={false} />
        {hasColumns && (
          <OptionsSheetButton
            sheet={columnSheet}
            text={columnsGroupLabel}
            name={columnsGroupLabel}
            icon={false}
          />
        )}
      </div>
      <p className="video-filter-summary">{summary}</p>
      {loaded && (
        <Suspense
          fallback={
            <>
              <PendingSheet sheet={filters} title={filtersLabel} />
              <PendingSheet sheet={columnSheet} title={columnsGroupLabel} />
            </>
          }
        >
          <VideoSheets
            choices={choices}
            filters={filters}
            columns={columnSheet}
            filtersLabel={filtersLabel}
          />
        </Suspense>
      )}
    </>
  )
}
