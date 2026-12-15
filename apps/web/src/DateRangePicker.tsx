import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import type { RangeBounds, VideoWindow } from '@creator-analytics/api-types'
import { ArrowLeftIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, XIcon } from 'lucide-react'
import {
  type KeyboardEvent,
  lazy,
  type RefObject,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { usePopupLayer } from '@/components/ui/popup-layer.ts'
import { cn } from '@/lib/utils'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import {
  appliedOf,
  type BarMove,
  dateRangeLabel,
  dayPickedOf,
  dismissedOf,
  draftOnViewOf,
  rangeFieldsOf,
  untouchedRangeDraft,
  windowPickedOf,
} from './controls-bar.ts'
import { customRangeText, twoMonthsQuery } from './custom-range.ts'
import {
  customRangeStatusOf,
  initialPickerViewOf,
  type PickerRow,
  type PickerView,
  pickerFieldOf,
  pickerModelOf,
  pickerText,
  rowAccessibleNameOf,
} from './date-range-picker.ts'
import { everyMetric, type MetricSet } from './metric-set.ts'
import { dataThroughOf } from './processing.ts'
import { isWindowAfterPublish, type Route } from './route.ts'

const CustomRangeCalendar = lazy(() =>
  import('./CustomRangeCalendar.tsx').then((module) => ({ default: module.CustomRangeCalendar })),
)

function subscribeToWidePicker(onChange: () => void): () => void {
  const query = window.matchMedia(twoMonthsQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Desktop panel at `>= 40rem` (`twoMonthsQuery`), modal bottom sheet below it. */
function useWidePicker(): boolean {
  return useSyncExternalStore(
    subscribeToWidePicker,
    () => window.matchMedia(twoMonthsQuery).matches,
    () => true,
  )
}

function viewKeyOf({ channel, window, range }: Route): string {
  const active = range ? `${window}:${range.from}:${range.to}` : window
  return `${channel ?? ''}|${active}`
}

function selectedButtonIn(popup: HTMLElement | null): HTMLButtonElement | null {
  return popup?.querySelector<HTMLButtonElement>('button[data-selected="true"]') ?? null
}

function firstListButtonIn(popup: HTMLElement | null): HTMLButtonElement | null {
  return popup?.querySelector<HTMLButtonElement>('[data-slot="picker-list"] button') ?? null
}

function focusTargetDayIn(popup: HTMLElement | null): HTMLButtonElement | null {
  return popup?.querySelector<HTMLButtonElement>('[role="grid"] button[tabindex="0"]') ?? null
}

/**
 * Moves focus onto the Calendar's focused day once the lazy CustomRangeCalendar mounts inside the
 * Custom range subview, unless focus is already inside the Calendar grid.
 */
function FocusCalendarDayOnShow({ popup }: { popup: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const shown = popup.current
    if (!shown) return
    const grid = shown.querySelector('[role="grid"]')
    if (grid?.contains(document.activeElement)) return
    focusTargetDayIn(shown)?.focus()
  }, [popup])
  return null
}

/** Moves focus up or down within a list of choice buttons while preserving normal Tab order. */
function onRowKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const list = event.currentTarget.closest('[data-slot="picker-list"]')
  if (!list) return
  const buttons = [...list.querySelectorAll<HTMLButtonElement>('button')]
  const current = buttons.indexOf(event.currentTarget)
  if (current === -1) return
  event.preventDefault()
  const next =
    event.key === 'ArrowDown' ? Math.min(current + 1, buttons.length - 1) : Math.max(current - 1, 0)
  buttons[next]?.focus()
}

function PickerPositioner({
  anchor,
  children,
}: {
  anchor: RefObject<HTMLButtonElement | null>
  children: React.ReactNode
}) {
  const { className, collisionPadding } = usePopupLayer('top')
  return (
    <PopoverPrimitive.Positioner
      className={cn(className, 'outline-none')}
      collisionPadding={collisionPadding}
      anchor={anchor}
      side="bottom"
      align="start"
      sideOffset={4}
    >
      {children}
    </PopoverPrimitive.Positioner>
  )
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
      onKeyDown={onRowKeyDown}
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

/**
 * The shared date range picker behind `release_date_range_picker` (stillstats#498): a field button
 * that opens a panel anchored under it on desktop (`>= 40rem`) and a modal bottom sheet on phones.
 *
 * The main view shows the heading "Date range", the full processed date once `bounds` are known,
 * the Recent rows with their resolved dates beside the rolling ones (leaving room in
 * `.date-picker-columns` for stillstats#499's month grid beside Recent on desktop and below it on
 * phones), and the action rows "Custom range" and "After publish". Opening and moving between views
 * read no metrics and send no event; choosing a row or pressing Apply navigates once and sends the
 * existing window change event.
 */
export function DateRangePicker({
  route,
  bounds,
  metrics = everyMetric,
  onMove,
}: {
  route: Route
  bounds: RangeBounds | null
  metrics?: MetricSet
  onMove: (move: BarMove | null) => void
}) {
  const wide = useWidePicker()
  const months: 1 | 2 = wide ? 2 : 1
  const viewKey = viewKeyOf(route)

  const [openForView, setOpenForView] = useState<string | null>(null)
  const open = openForView === viewKey
  const [view, setView] = useState<PickerView>(() => initialPickerViewOf(route))
  const [draft, setDraft] = useState(untouchedRangeDraft)

  const kept = draftOnViewOf(draft, route)
  if (kept !== draft) setDraft(kept)
  const { fields, error } = rangeFieldsOf(kept, route, bounds)

  const triggerId = useId()
  const headingId = useId()
  const recentHeadingId = useId()

  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const customActionRef = useRef<HTMLButtonElement>(null)
  const afterPublishActionRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<'selected' | 'custom-action' | 'after-publish-action' | null>(null)
  const returnFocusOnClose = useRef(false)
  const wasOpen = useRef(false)

  const model = pickerModelOf(route, bounds, metrics)
  const field = pickerFieldOf(route, new Date().getFullYear())

  useEffect(() => {
    if (open) {
      wasOpen.current = true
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
      return
    }
    if (wasOpen.current) {
      wasOpen.current = false
      if (returnFocusOnClose.current) {
        returnFocusOnClose.current = false
        triggerRef.current?.focus()
      }
    }
  }, [open, view])

  function openPicker() {
    pendingFocus.current = null
    setView(initialPickerViewOf(route))
    setDraft(untouchedRangeDraft)
    setOpenForView(viewKey)
  }

  function closePicker(returnFocus: boolean) {
    pendingFocus.current = null
    returnFocusOnClose.current = returnFocus
    setOpenForView(null)
    setDraft(dismissedOf(draft, route))
  }

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      openPicker()
      return
    }
    closePicker(false)
  }

  function chooseWindow(window: VideoWindow) {
    const step = windowPickedOf(route, window, bounds)
    returnFocusOnClose.current = true
    setOpenForView(null)
    setDraft(step.draft)
    onMove(step.move)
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
    returnFocusOnClose.current = true
    setOpenForView(null)
    setDraft(step.draft)
    onMove(step.move)
  }

  const heading =
    view === 'main'
      ? dateRangeLabel
      : view === 'custom'
        ? customRangeText.option
        : pickerText.afterPublish

  const isCustomSelected = route.window === 'custom'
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
            onClick={() => closePicker(true)}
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
                <CustomRangeCalendar
                  fields={fields}
                  bounds={bounds}
                  error={error}
                  months={months}
                  status={customRangeStatusOf(fields)}
                  onPick={(day) => setDraft(dayPickedOf(draft, route, bounds, day))}
                  onApply={applyCustomRange}
                />
                <FocusCalendarDayOnShow popup={popupRef} />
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

  const trigger = (
    <div className="date-picker-field min-w-0 flex-[1_1_12rem] grid gap-[0.35rem] text-[0.875rem] text-muted-foreground">
      <label htmlFor={triggerId} className="cursor-pointer">
        {dateRangeLabel}
      </label>
      <span className="relative grid min-w-0">
        <button
          id={triggerId}
          ref={triggerRef}
          type="button"
          data-slot="date-range-trigger"
          aria-label={field.name}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={cn(
            'w-full min-w-0 cursor-pointer rounded-field! border border-input [background:transparent] py-[0.6rem] ps-[0.8rem] pe-[2.25rem] text-start font-sans text-base/[1.2] font-normal text-foreground [&:hover]:border-primary',
            open && 'border-primary',
          )}
          onClick={() => {
            if (open) closePicker(true)
            else openPicker()
          }}
        >
          <span className="block truncate">{field.text}</span>
        </button>
        <ChevronDownIcon
          className="pointer-events-none absolute inset-e-[0.8rem] top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </span>
    </div>
  )

  if (wide) {
    return (
      <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
        {trigger}
        <PopoverPrimitive.Portal>
          <PickerPositioner anchor={triggerRef}>
            <PopoverPrimitive.Popup
              ref={popupRef}
              data-slot="date-range-panel"
              aria-labelledby={headingId}
              initialFocus={initialFocus}
              finalFocus={triggerRef}
              className="date-picker-panel"
            >
              {content}
            </PopoverPrimitive.Popup>
          </PickerPositioner>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    )
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      {trigger}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          data-slot="date-range-backdrop"
          className="fixed inset-0 isolate z-2 bg-background opacity-80"
        />
        <DialogPrimitive.Popup
          ref={popupRef}
          data-slot="date-range-sheet"
          aria-modal="true"
          aria-labelledby={headingId}
          initialFocus={initialFocus}
          finalFocus={triggerRef}
          className="date-picker-sheet"
        >
          {content}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
