import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ListSelect } from './ListSelect.tsx'
import { OptionsSheet } from './OptionsSheet.tsx'
import type { OptionsSheetState } from './OptionsSheetButton.tsx'
import type { VideoChoices } from './PhoneVideoControls.tsx'
import { allTrafficSources, trafficSourceLabel, trafficSourceOptions } from './traffic-sources.ts'
import { columnsGroupLabel, minImpressionsChangeOf, minImpressionsLabel } from './video-list.ts'

function minimumChange(text: string) {
  const change = minImpressionsChangeOf(text)
  return change?.minImpressions !== undefined && !Number.isSafeInteger(change.minImpressions)
    ? null
    : change
}

// Drafts for Nick's word-for-word approval on stillstats#574.
function Filters({ route, history, visibilitySwitch, changeControl }: VideoChoices) {
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const hadHistory = useRef(history)
  const minimum = route.minImpressions
  const applied = minimum === undefined ? '' : String(minimum)
  // The field's text as last typed, committed or applied, which its error follows. The field keeps
  // its own value, and a newly applied minimum replaces both.
  const [text, setText] = useState(applied)
  const [lastApplied, setLastApplied] = useState(applied)
  if (lastApplied !== applied) {
    setLastApplied(applied)
    setText(applied)
  }
  const invalid = minimumChange(text) === null
  useLayoutEffect(() => {
    if (field.current) field.current.value = applied
  }, [applied])

  // Clearing the last filter on a channel without history, or a late answer without
  // history, can remove the focused field. Keep focus inside the open dialog.
  useLayoutEffect(() => {
    if (hadHistory.current && !history && document.activeElement === document.body) {
      body.current?.querySelector<HTMLElement>('[role="switch"]')?.focus()
    }
    hadHistory.current = history
  }, [history])

  // A mobile keyboard can shrink and pan the visual viewport without changing 100dvh.
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const sheet = body.current?.closest<HTMLElement>('.options-sheet')
    if (!viewport || !sheet) return
    const fit = () => {
      sheet.style.bottom = `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`
      sheet.style.maxHeight = `calc(${viewport.height}px - 3rem)`
      if (field.current === document.activeElement)
        field.current?.scrollIntoView({ block: 'nearest' })
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
    }
  }, [])

  // Validate as the text changes. Adding an error on blur moves the sheet between
  // pointer down and up on Close or Apply. Only Enter and Apply commit a draft.
  function commit() {
    const input = field.current
    if (!input) return
    setText(input.value)
    const change = minimumChange(input.value)
    if (!change) {
      input.focus()
      return
    }
    if (change.minImpressions !== minimum) changeControl(change)
  }

  return (
    <div ref={body} className="video-filters">
      {history && (
        <>
          <ListSelect
            label={trafficSourceLabel}
            value={route.trafficSource ?? allTrafficSources}
            options={trafficSourceOptions}
            onChange={(value) =>
              changeControl({ trafficSource: value === allTrafficSources ? undefined : value })
            }
          />
          <div>
            <label className="options-sheet-label" htmlFor={id}>
              {minImpressionsLabel}
            </label>
            <div className="flex gap-2">
              <input
                id={id}
                ref={field}
                type="text"
                inputMode="numeric"
                defaultValue={applied}
                className="min-w-0 w-full rounded-field! border border-input [background:transparent] px-3 font-sans text-base text-foreground"
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? `${id}-error` : undefined}
                onInput={({ currentTarget }) => setText(currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commit()
                }}
              />
              <button type="button" className="button button-quiet" onClick={commit}>
                Apply
              </button>
            </div>
            {invalid && (
              <p id={`${id}-error`} role="alert">
                Enter a whole number of 1 or more, or clear the field.
              </p>
            )}
          </div>
        </>
      )}
      {visibilitySwitch}
      {(route.trafficSource || minimum !== undefined) && (
        <button
          type="button"
          className="button button-quiet video-clear-filters"
          onClick={() => {
            if (field.current) field.current.value = ''
            setText('')
            body.current?.querySelector<HTMLElement>('[role="switch"]')?.focus()
            changeControl({ trafficSource: undefined, minImpressions: undefined })
          }}
        >
          Clear source and minimum
        </button>
      )}
    </div>
  )
}

export default function VideoSheets({
  choices,
  filters,
  columns,
  filtersLabel,
}: {
  choices: VideoChoices
  filters: OptionsSheetState
  columns: OptionsSheetState
  filtersLabel: string
}) {
  return (
    <>
      <OptionsSheet
        sheet={filters}
        title={filtersLabel}
        closeName="Close filters"
        doneText="Done"
        slot="video-filters-sheet"
      >
        <Filters {...choices} />
      </OptionsSheet>
      <OptionsSheet
        sheet={columns}
        title={columnsGroupLabel}
        closeName="Close columns"
        doneText="Done"
        slot="video-columns-sheet"
      >
        {choices.columns}
        {choices.sourcesButton}
      </OptionsSheet>
    </>
  )
}
