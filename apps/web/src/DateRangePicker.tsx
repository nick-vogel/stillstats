import type { CustomRange, RangeBounds, VideoWindow } from '@creator-analytics/api-types'
import {
  ArrowLeftIcon,
  CalendarRangeIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ListVideoIcon,
  XIcon,
} from 'lucide-react'
import {
  type ReactNode,
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Dialog, DialogSheet, DialogTrigger } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import {
  appliedOf,
  type BarMove,
  type BarStep,
  customApplyOf,
  dateRangeLabel,
  dayPickedOf,
  dismissedOf,
  draftOnViewOf,
  rangeFieldsOf,
  untouchedRangeDraft,
  viewOf,
  windowPickedOf,
} from './controls-bar.ts'
import { customRangeText } from './custom-range.ts'
import {
  customRangeStatusOf,
  initialPickerViewOf,
  isCustomRangeSelected,
  isPeriodSelected,
  type PickerPeriod,
  type PickerRow,
  type PickerView,
  pickerFieldOf,
  pickerModelOf,
  pickerText,
  pickerYearOf,
  rowAccessibleNameOf,
  type YearOfMonths,
  yearOfMonthsOf,
} from './date-range-picker.ts'
import { FocusDayOnShow, LazyCustomRangeCalendar } from './LazyCustomRangeCalendar.tsx'
import { everyMetric, type MetricSet } from './metric-set.ts'
import { PickerField, pickerTriggerClassOf } from './PickerField.tsx'
import { dataThroughOf } from './processing.ts'
import { isWindowAfterPublish, type Route } from './route.ts'
import { usePickerPanel } from './wide-viewport.ts'

function selectedButtonIn(popup: HTMLElement | null): HTMLButtonElement | null {
  return popup?.querySelector<HTMLButtonElement>('button[data-selected="true"]') ?? null
}

function firstListButtonIn(popup: HTMLElement | null): HTMLButtonElement | null {
  return popup?.querySelector<HTMLButtonElement>('[data-slot="picker-list"] button') ?? null
}

/**
 * Keeps the second press of a double press off the page (stillstats#598). A choice, Apply and Close
 * take the picker away at once, so that press lands on what was under it, such as a video's link.
 * Its `mousedown` goes too, since that alone opens a select and focuses an input. A key's click has
 * no `detail` and always goes through.
 */
function ignoreSecondPress() {
  const until = performance.now() + 400
  for (const type of ['mousedown', 'click'] as const) {
    window.addEventListener(
      type,
      (event) => {
        if (event.detail && event.timeStamp < until) {
          event.preventDefault()
          event.stopPropagation()
        }
      },
      { capture: true, once: true },
    )
  }
}

function ChoiceRow({
  row,
  selected,
  onSelect,
}: {
  row: PickerRow
  selected: boolean
  onSelect: (window: VideoWindow) => void
}) {
  return (
    <button
      type="button"
      className="date-picker-row"
      aria-pressed={selected}
      aria-label={rowAccessibleNameOf(row)}
      data-selected={selected ? 'true' : undefined}
      onClick={() => onSelect(row.value)}
    >
      <span className="date-picker-row-main">
        <span className="date-picker-check" aria-hidden="true">
          {selected && <CheckIcon className="size-4" />}
        </span>
        <span className="date-picker-row-label" data-slot="picker-row-label">
          {row.label}
        </span>
      </span>
      {row.dates && (
        <span className="date-picker-row-dates" data-slot="picker-row-dates" aria-hidden="true">
          {row.dates.visible}
        </span>
      )}
    </button>
  )
}

function PeriodButton({
  period,
  selected,
  kind,
  onSelect,
}: {
  period: PickerPeriod
  selected: boolean
  kind: 'month' | 'year'
  onSelect: (range: CustomRange) => void
}) {
  const { range } = period
  return (
    <button
      type="button"
      className={kind === 'month' ? 'date-picker-month' : 'date-picker-year-button'}
      aria-label={period.name}
      aria-pressed={selected}
      data-selected={selected ? 'true' : undefined}
      disabled={!range}
      onClick={range ? () => onSelect(range) : undefined}
    >
      <span className="date-picker-period-main">
        <span className="date-picker-check" data-slot="picker-check" aria-hidden="true">
          {selected && <CheckIcon className="size-4" />}
        </span>
        <span className="date-picker-period-label" data-slot={`picker-${kind}-label`}>
          {period.label}
        </span>
      </span>
      {period.dates && (
        <span
          className="date-picker-period-dates"
          data-slot={`picker-${kind}-dates`}
          aria-hidden="true"
        >
          {period.dates}
        </span>
      )}
    </button>
  )
}

/**
 * The year of months beside Recent (stillstats#499): the year between arrows that browse it and
 * never change the report, its twelve months in four columns, and the year buttons: the channel's
 * latest year over the pair of the two years before it, with the year on view above them when it
 * is older than those three (stillstats#529). A month or a year applies its days at once.
 */
function YearOfMonthsSection({
  shown,
  route,
  onBrowse,
  onSelect,
}: {
  shown: YearOfMonths
  route: Route
  onBrowse: (year: number) => void
  onSelect: (range: CustomRange) => void
}) {
  const headingId = useId()
  const { shownYear, latestYear, earlierYears } = shown
  const wideYears = [shownYear, latestYear].filter((year): year is PickerPeriod => year !== null)
  const arrow = (name: string, enabled: boolean, year: number, icon: ReactNode) => (
    <button
      type="button"
      className="date-picker-icon-button"
      aria-label={name}
      aria-disabled={!enabled}
      onClick={enabled ? () => onBrowse(year) : undefined}
    >
      {icon}
    </button>
  )
  return (
    <section className="date-picker-year" aria-labelledby={headingId} data-slot="picker-year">
      <div className="date-picker-year-bar">
        {arrow(
          pickerText.previousYear,
          shown.previous,
          shown.year - 1,
          <ChevronLeftIcon className="size-4" aria-hidden="true" />,
        )}
        <h3
          id={headingId}
          className="date-picker-year-heading"
          aria-live="polite"
          data-slot="picker-year-heading"
        >
          {shown.year}
        </h3>
        {arrow(
          pickerText.nextYear,
          shown.next,
          shown.year + 1,
          <ChevronRightIcon className="size-4" aria-hidden="true" />,
        )}
      </div>
      <div className="date-picker-months" data-slot="picker-months">
        {shown.months.map((month) => (
          <PeriodButton
            key={month.label}
            period={month}
            kind="month"
            selected={isPeriodSelected(month, route)}
            onSelect={onSelect}
          />
        ))}
      </div>
      {(wideYears.length > 0 || earlierYears.length > 0) && (
        <div className="date-picker-years" data-slot="picker-year-buttons">
          {wideYears.map((year) => (
            <PeriodButton
              key={year.label}
              period={year}
              kind="year"
              selected={isPeriodSelected(year, route)}
              onSelect={onSelect}
            />
          ))}
          {earlierYears.length > 0 && (
            <div className="date-picker-years-pair">
              {earlierYears.map((year) => (
                <PeriodButton
                  key={year.label}
                  period={year}
                  kind="year"
                  selected={isPeriodSelected(year, route)}
                  onSelect={onSelect}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * The shared date range picker (stillstats#498): a field button that opens a panel anchored under
 * it on a desktop window (at least 40rem wide and tall, `pickerPanelQuery`) and a modal bottom
 * sheet on phones and other short screens, as a phone held sideways (stillstats#608). `wide`, the
 * width alone, still sets the Calendar's months and the layout inside either.
 *
 * The main view shows the heading "Date range", the full processed date once `bounds` are known,
 * the Recent rows with their resolved dates beside the rolling ones, the year of months beside
 * Recent on desktop and below it on phones once `bounds` give dated choices (stillstats#499), and
 * the action rows "Custom range" and "After publish" side by side, each with its icon until it
 * holds the check (stillstats#526). Opening, moving between views and browsing
 * the years read no metrics and send no event; choosing a row, a month or a year, or pressing
 * Apply, navigates once and sends the existing window change event. A month or a year applies its
 * days as a custom range, through the same validation and navigation as Apply.
 */
export function DateRangePicker({
  route,
  bounds,
  metrics = everyMetric,
  wide,
  onMove,
}: {
  route: Route
  bounds: RangeBounds | null
  metrics?: MetricSet
  wide: boolean
  onMove: (move: BarMove | null) => void
}) {
  const months: 1 | 2 = wide ? 2 : 1
  const panel = usePickerPanel()
  const viewKey = viewOf(route)

  const [openForView, setOpenForView] = useState<string | null>(null)
  const open = openForView === viewKey
  const [view, setView] = useState<PickerView>(() => initialPickerViewOf(route))
  const [draft, setDraft] = useState(untouchedRangeDraft)
  const [browsedYear, setBrowsedYear] = useState<number | null>(null)

  if (openForView !== null && openForView !== viewKey) {
    setOpenForView(null)
    setBrowsedYear(null)
  }

  const kept = draftOnViewOf(draft, route)
  if (kept !== draft) setDraft(kept)
  const { fields, error } = rangeFieldsOf(kept, route, bounds)

  const triggerId = useId()
  const headingId = useId()
  const recentHeadingId = useId()

  const popupRef = useRef<HTMLDivElement>(null)
  const customActionRef = useRef<HTMLButtonElement>(null)
  const afterPublishActionRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<'selected' | 'custom-action' | 'after-publish-action' | null>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const wasPanel = useRef(panel)
  const refocusTrigger = useRef(false)
  if (wasPanel.current !== panel) {
    const active = document.activeElement
    if (!open && active !== null && (fieldRef.current?.contains(active) ?? false)) {
      refocusTrigger.current = true
    }
  }
  useLayoutEffect(() => {
    wasPanel.current = panel
    if (!refocusTrigger.current) return
    refocusTrigger.current = false
    fieldRef.current?.querySelector<HTMLButtonElement>('[data-slot="date-range-trigger"]')?.focus()
  }, [panel])

  const model = pickerModelOf(route, bounds, metrics)
  const openingYear = pickerYearOf(route, bounds)
  const yearOfMonths =
    openingYear === null ? null : yearOfMonthsOf(browsedYear ?? openingYear, bounds)
  const field = pickerFieldOf(route, new Date().getFullYear())

  useEffect(() => {
    if (!open) return
    if (view === 'main') {
      if (pendingFocus.current === 'custom-action') {
        pendingFocus.current = null
        customActionRef.current?.focus()
      } else if (pendingFocus.current === 'after-publish-action') {
        pendingFocus.current = null
        afterPublishActionRef.current?.focus()
      }
    } else if (view === 'after-publish' && pendingFocus.current === 'selected') {
      pendingFocus.current = null
      ;(selectedButtonIn(popupRef.current) ?? firstListButtonIn(popupRef.current))?.focus()
    }
  }, [open, view])

  function openPicker() {
    pendingFocus.current = null
    setView(initialPickerViewOf(route))
    setDraft(untouchedRangeDraft)
    setBrowsedYear(null)
    setOpenForView(viewKey)
  }

  function closePicker() {
    pendingFocus.current = null
    setOpenForView(null)
    setDraft(dismissedOf(draft, route))
  }

  function handleOpenChange(nextOpen: boolean, details: { event: Event; cancel: () => void }) {
    if (nextOpen) {
      openPicker()
      return
    }
    // The label's click presses the field, which closes the panel. Closed here first, that click
    // would open it again (stillstats#598).
    if ((details.event.target as HTMLLabelElement | null)?.htmlFor === triggerId) {
      details.cancel()
      return
    }
    closePicker()
  }

  function closeWith({ draft, move }: BarStep) {
    ignoreSecondPress()
    setOpenForView(null)
    setDraft(draft)
    onMove(move)
  }

  function chooseWindow(window: VideoWindow) {
    closeWith(windowPickedOf(route, window, bounds))
  }

  function choosePeriod(range: CustomRange) {
    const applied = customApplyOf(route, range.from, range.to, bounds)
    if (applied && 'error' in applied) return
    closeWith({ draft: untouchedRangeDraft, move: applied })
  }

  function openCustomView() {
    pendingFocus.current = null
    setDraft(windowPickedOf(route, 'custom', bounds).draft)
    setView('custom')
  }

  function openAfterPublishView() {
    pendingFocus.current = 'selected'
    setView('after-publish')
  }

  function backToMain(from: 'custom' | 'after-publish') {
    pendingFocus.current = from === 'custom' ? 'custom-action' : 'after-publish-action'
    if (from === 'custom') setDraft(dismissedOf(draft, route))
    setView('main')
  }

  function applyCustomRange() {
    const step = appliedOf(draft, route, bounds)
    if (step.draft.error) {
      setDraft(step.draft)
      return
    }
    closeWith(step)
  }

  const heading =
    view === 'main'
      ? dateRangeLabel
      : view === 'custom'
        ? customRangeText.option
        : pickerText.afterPublish

  const isCustomSelected = isCustomRangeSelected(route, bounds)
  const isAfterPublishSelected = isWindowAfterPublish(route.window)

  const initialFocus = () =>
    selectedButtonIn(popupRef.current) ?? firstListButtonIn(popupRef.current) ?? true

  const content = (
    <>
      <div className="date-picker-header">
        <div className="date-picker-header-bar">
          {view !== 'main' && (
            <button
              type="button"
              className="date-picker-icon-button"
              aria-label={pickerText.backName}
              onClick={() => backToMain(view)}
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
            </button>
          )}
          <h2 id={headingId} className="date-picker-title">
            {heading}
          </h2>
          <button
            type="button"
            className="date-picker-icon-button date-picker-close"
            aria-label={pickerText.closeName}
            onClick={() => {
              ignoreSecondPress()
              closePicker()
            }}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
        {view === 'main' && bounds && (
          <p className="date-picker-subtitle">{dataThroughOf(bounds.lastProcessedDay)}</p>
        )}
        {view === 'after-publish' && (
          <p className="date-picker-subtitle">{pickerText.afterPublishNote}</p>
        )}
      </div>

      <div className="date-picker-scroll" data-slot="picker-scroll">
        {view === 'main' && (
          <div className="date-picker-columns" data-slot="picker-columns">
            <section
              className="date-picker-recent"
              aria-labelledby={recentHeadingId}
              data-slot="picker-recent"
            >
              <h3 id={recentHeadingId} className="date-picker-section-heading">
                {pickerText.recentHeading}
              </h3>
              <div className="date-picker-list" data-slot="picker-list">
                {model.recent.map((row) => (
                  <ChoiceRow
                    key={row.value}
                    row={row}
                    selected={route.window === row.value}
                    onSelect={chooseWindow}
                  />
                ))}
              </div>
            </section>
            {yearOfMonths && (
              <YearOfMonthsSection
                shown={yearOfMonths}
                route={route}
                onBrowse={setBrowsedYear}
                onSelect={choosePeriod}
              />
            )}
          </div>
        )}

        {view === 'after-publish' && (
          <div className="date-picker-list" data-slot="picker-list">
            {model.afterPublish.map((row) => (
              <ChoiceRow
                key={row.value}
                row={row}
                selected={route.window === row.value}
                onSelect={chooseWindow}
              />
            ))}
          </div>
        )}

        {view === 'custom' && fields && (
          <div className="date-picker-custom">
            <ChunkErrorBoundary>
              <Suspense fallback={null}>
                <LazyCustomRangeCalendar
                  fields={fields}
                  bounds={bounds}
                  error={error}
                  months={months}
                  status={customRangeStatusOf(fields)}
                  onPick={(day) => setDraft(dayPickedOf(draft, route, bounds, day))}
                  onApply={applyCustomRange}
                />
                <FocusDayOnShow popup={popupRef} />
              </Suspense>
            </ChunkErrorBoundary>
          </div>
        )}
      </div>

      {view === 'main' && (
        <div
          className={cn(
            'date-picker-actions',
            model.showAfterPublish && 'date-picker-actions-pair',
          )}
          data-slot="picker-actions"
        >
          <button
            ref={customActionRef}
            type="button"
            className="date-picker-action"
            aria-pressed={isCustomSelected}
            data-selected={isCustomSelected ? 'true' : undefined}
            onClick={openCustomView}
          >
            <span className="date-picker-row-main">
              <span className="date-picker-check" aria-hidden="true">
                {isCustomSelected && <CheckIcon className="size-4" />}
              </span>
              {!isCustomSelected && (
                <CalendarRangeIcon className="date-picker-action-icon" aria-hidden="true" />
              )}
              <span className="date-picker-row-label" data-slot="picker-row-label">
                {customRangeText.option}
              </span>
            </span>
            <ChevronRightIcon className="date-picker-action-chevron" aria-hidden="true" />
          </button>
          {model.showAfterPublish && (
            <button
              ref={afterPublishActionRef}
              type="button"
              className="date-picker-action"
              aria-pressed={isAfterPublishSelected}
              onClick={openAfterPublishView}
            >
              <span className="date-picker-row-main">
                <span className="date-picker-check" aria-hidden="true">
                  {isAfterPublishSelected && <CheckIcon className="size-4" />}
                </span>
                {!isAfterPublishSelected && (
                  <ListVideoIcon className="date-picker-action-icon" aria-hidden="true" />
                )}
                <span className="date-picker-row-label" data-slot="picker-row-label">
                  {pickerText.afterPublish}
                </span>
              </span>
              <ChevronRightIcon className="date-picker-action-chevron" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </>
  )

  const triggerProps = {
    id: triggerId,
    'data-slot': 'date-range-trigger',
    'aria-label': field.name,
    className: pickerTriggerClassOf(open),
    children: <span className="block">{field.text}</span>,
  }

  const fieldWrap = (button: ReactNode) => (
    <PickerField
      ref={fieldRef}
      label={dateRangeLabel}
      triggerId={triggerId}
      className="date-picker-field min-w-0 flex-[1_1_12rem]"
    >
      {button}
    </PickerField>
  )

  if (panel) {
    return (
      <Popover open={open} onOpenChange={handleOpenChange}>
        {fieldWrap(<PopoverTrigger {...triggerProps} />)}
        <PopoverContent
          layer="top"
          collisionAvoidance={{ fallbackAxisSide: 'none' }}
          ref={popupRef}
          data-slot="date-range-panel"
          aria-labelledby={headingId}
          initialFocus={initialFocus}
          className="date-picker-panel p-0"
        >
          {content}
        </PopoverContent>
      </Popover>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {fieldWrap(<DialogTrigger {...triggerProps} />)}
      <DialogSheet
        ref={popupRef}
        data-slot="date-range-sheet"
        aria-labelledby={headingId}
        initialFocus={initialFocus}
        className="date-picker-sheet"
      >
        {content}
      </DialogSheet>
    </Dialog>
  )
}
