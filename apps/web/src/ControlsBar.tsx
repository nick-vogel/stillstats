import type { RangeBounds, VideoFormatFilter } from '@creator-analytics/api-types'
import {
  Fragment,
  type ReactNode,
  type Ref,
  type RefObject,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { track } from './analytics.ts'
import { ChunkErrorBoundary } from './ChunkErrorBoundary.tsx'
import {
  appliedOf,
  type BarMove,
  type BarStep,
  barChangeOf,
  barShowsFormat,
  barWindowOptionsOf,
  dateRangeLabel,
  dayPickedOf,
  dismissedOf,
  draftOnViewOf,
  formatFilterOptions,
  formatLabel,
  phoneControlsBarClass,
  rangeFieldsOf,
  rangeReachesLastProcessedDay,
  untouchedRangeDraft,
  windowPickedOf,
} from './controls-bar.ts'
import {
  compactRangeNameOf,
  compactRangeTextOf,
  customRangeText,
  twoMonthsQuery,
} from './custom-range.ts'
import { DateRangePicker } from './DateRangePicker.tsx'
import {
  FocusDayOnShow,
  focusTargetDayIn,
  LazyCustomRangeCalendar,
} from './LazyCustomRangeCalendar.tsx'
import { ListSelect } from './ListSelect.tsx'
import { everyMetric, type MetricSet } from './metric-set.ts'
import { holdProcessedTextFitOn } from './processed-line-fit.ts'
import { dataThroughOf, delayNoteOf, processedNoteName } from './processing.ts'
import type { Navigate, Route } from './route.ts'
import { SegmentedControl } from './SegmentedControl.tsx'
import { Toggletip } from './Toggletip.tsx'

/**
 * The bounds the bar takes on a channel's screen: those of the channel's last answer, kept while
 * the next one is read, and none once another channel is on view. The setter takes the bounds of
 * an answer for `channelId`.
 */
export function useChannelBounds(
  channelId: string | null,
): [RangeBounds | null, (bounds: RangeBounds) => void] {
  const [kept, setKept] = useState<{ channelId: string | null; bounds: RangeBounds } | null>(null)
  const take = useCallback((bounds: RangeBounds) => setKept({ channelId, bounds }), [channelId])
  return [kept?.channelId === channelId ? kept.bounds : null, take]
}

/**
 * "Data through <long date>" and the info button whose toggletip holds the note on how current the
 * numbers are (`delayNoteOf`), the cards' toggletip (stillstats#385), after the date range in the
 * bar's item they share. Where that item has no room for the date range at its basis beside the
 * whole line (`processedTextFitsIn`), the text is visually hidden, still read by a screen reader,
 * and the button stays, so the date range takes the room the text leaves.
 */
function ProcessedLine({
  lastProcessedDay,
  ownLine = false,
  line,
}: {
  lastProcessedDay: string
  /** When true (phone controls bar, stillstats#570), the line takes its own row and never hides its text. */
  ownLine?: boolean
  line: RefObject<HTMLDivElement | null>
}) {
  const text = useRef<HTMLSpanElement>(null)
  const [textFits, setTextFits] = useState(true)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another day is another text to measure
  useLayoutEffect(() => {
    if (ownLine) return
    const shown = line.current
    const words = text.current
    const item = shown?.parentElement
    const dateRange = shown?.previousElementSibling
    const button = shown?.querySelector('button')
    if (!shown || !words || !item || !dateRange || !button) return
    return holdProcessedTextFitOn<Element>(
      [item, words],
      () => ({
        item: item.clientWidth,
        basis: Number.parseFloat(getComputedStyle(dateRange).flexBasis),
        itemGap: Number.parseFloat(getComputedStyle(item).columnGap),
        text: words.scrollWidth,
        lineGap: Number.parseFloat(getComputedStyle(shown).columnGap),
        button: button.offsetWidth,
      }),
      window.ResizeObserver,
      setTextFits,
    )
  }, [lastProcessedDay, ownLine])
  return (
    <div className="processed-line" ref={line}>
      <span
        className={cn('processed-line-text', !ownLine && !textFits && 'visually-hidden')}
        ref={text}
      >
        {dataThroughOf(lastProcessedDay)}
      </span>
      <Toggletip
        note={{ name: processedNoteName, texts: [delayNoteOf(lastProcessedDay)] }}
        layer="top"
      />
    </div>
  )
}

/**
 * The bar's Format filter: segments from 40rem up (and with `release_phone_controls` off), or a
 * labelled native select below 40rem when `asSelect` is on (stillstats#570). Preserves focus on
 * Format when a resize across 40rem swaps between segments and the select.
 */
function FormatControl({
  asSelect,
  value,
  onChange,
}: {
  asSelect: boolean
  value: VideoFormatFilter
  onChange: (format: VideoFormatFilter) => void
}) {
  const groupRef = useRef<HTMLDivElement>(null)
  const selectRef = useRef<HTMLSelectElement>(null)
  const previous = useRef(asSelect)
  const restoreFocus = useRef(false)

  if (previous.current !== asSelect) {
    const active = document.activeElement
    const hadFocus = previous.current
      ? active === selectRef.current
      : active !== null && (groupRef.current?.contains(active) ?? false)
    if (hadFocus) restoreFocus.current = true
  }

  useLayoutEffect(() => {
    previous.current = asSelect
    if (!restoreFocus.current) return
    restoreFocus.current = false
    if (asSelect) {
      selectRef.current?.focus()
    } else {
      groupRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus()
    }
  }, [asSelect])

  if (asSelect) {
    return (
      <ListSelect
        className="controls-bar-format"
        label={formatLabel}
        value={value}
        options={formatFilterOptions}
        ref={selectRef}
        onChange={onChange}
      />
    )
  }

  return (
    <SegmentedControl
      ref={groupRef}
      label={formatLabel}
      value={value}
      options={formatFilterOptions}
      onChange={onChange}
    />
  )
}

function subscribeToViewport(onChange: () => void): () => void {
  const query = window.matchMedia(twoMonthsQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the screen is at least `twoMonthsQuery` wide: two Calendar months and the desktop picker. */
function useWideViewport(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(twoMonthsQuery).matches,
    // Only the tests' server renderer reads this, as no server renders the app: desktop width.
    () => true,
  )
}

/**
 * The controls that shape the numbers below them, in a bar that stays at the top of the screen
 * while the page scrolls: the date range with the windows `barWindowOptionsOf` offers, and the
 * format where `barShowsFormat` says so. With `dateRangePicker` on (stillstats#498), the date
 * range renders `DateRangePicker`, which replaces the native select and compact custom range
 * button with a field button opening an anchored panel on desktop and a modal bottom sheet on
 * phones. With it off, choosing "Custom range" in the native select opens a Popover against the
 * select that holds `CustomRangeCalendar`, and reads nothing until Apply (`rangeFieldsOf`), so the
 * bar keeps its height; on a custom range a compact button beside the select names the applied
 * range and reopens the Popover against itself. In either mode the Calendar shows the window's
 * days once the screen's answer gives the bounds, under the days the creator picked
 * (`dayPickedOf`), in two months on a screen at least `twoMonthsQuery` wide and one below it,
 * Escape or a press outside closes without applying (`dismissedOf`), focus moves onto the
 * Calendar's focused day (`FocusDayOnShow`) and back to the control that opened it on close, and
 * opening or closing sends no event while a choice or Apply sends the window change. The channel
 * screen passes a `ref`, which the video list's heading rows read to sit under the bar, and the
 * metric set (`metrics`), which leaves the windows after publish out of its date range without
 * engaged views (stillstats#102, stillstats#125); every metric by default. A screen's own controls
 * (`children`), such as the channel summary's change switch (stillstats#279), sit beside the date
 * range, before the format. With `processedLine`, as the channel screen and a video's detail
 * screen take it (stillstats#385), the line on how current the numbers are sits right after the
 * date range, in the one item of the bar's row the date range takes, once the bounds give the last
 * processed day (`ProcessedLine`), so the bar's rows are the same with the line and without it. It
 * shows only while the range on view reaches that day (`rangeReachesLastProcessedDay`,
 * stillstats#398), read from the route and the bounds the bar holds, so the bar decides the same
 * while the next answer is read as once it lands.
 */
export function ControlsBar({
  route,
  navigate,
  bounds,
  ref,
  metrics = everyMetric,
  processedLine = false,
  dateRangePicker = false,
  phoneControls = false,
  publishDay,
  children,
}: {
  route: Route
  navigate: Navigate
  bounds: RangeBounds | null
  ref?: Ref<HTMLDivElement>
  metrics?: MetricSet
  /** Whether the bar holds the line on how current the numbers are: off when absent. */
  processedLine?: boolean
  /**
   * Whether `release_date_range_picker` is on (stillstats#496, stillstats#498), which App reads:
   * off when absent. With it on, `DateRangePicker` replaces the native select and compact button,
   * and Last 12 months and Last 24 months replace Last 365 days unless it is active.
   */
  dateRangePicker?: boolean
  /**
   * Whether `release_phone_controls` is on (stillstats#570), which App reads: off when absent.
   * Below 40rem with it on, Date range and a labelled Format select share a row when they fit,
   * the Change switch takes its own row, Data through keeps its own line, and the bar scrolls away.
   */
  phoneControls?: boolean
  /**
   * The publish day of the video on view, as YYYY-MM-DD in Pacific Time, null for a video with none:
   * absent on the channel screen, and for a video the page has had no answer for.
   */
  publishDay?: string | null | undefined
  children?: ReactNode
}) {
  const [draft, setDraft] = useState(untouchedRangeDraft)
  const kept = draftOnViewOf(draft, route)
  if (kept !== draft) setDraft(kept)
  const { window, open, fields, applied, error } = rangeFieldsOf(kept, route, bounds)
  const select = useRef<HTMLSelectElement>(null)
  const compact = useRef<HTMLButtonElement>(null)
  const [openedFrom, setOpenedFrom] = useState<'select' | 'compact'>('select')
  const opener = openedFrom === 'compact' ? compact : select
  const popup = useRef<HTMLDivElement>(null)
  const wide = useWideViewport()
  const months: 1 | 2 = wide ? 2 : 1
  const phoneBar = phoneControls && !wide
  const processed = useRef<HTMLDivElement>(null)
  const wasPhoneBar = useRef(phoneBar)
  const refocusProcessed = useRef(false)
  if (wasPhoneBar.current !== phoneBar) {
    const active = document.activeElement
    if (active !== null && (processed.current?.contains(active) ?? false)) {
      refocusProcessed.current = true
    }
  }
  useLayoutEffect(() => {
    wasPhoneBar.current = phoneBar
    if (!refocusProcessed.current) return
    refocusProcessed.current = false
    processed.current?.querySelector<HTMLElement>('button')?.focus()
  }, [phoneBar])
  const showProcessed =
    processedLine &&
    bounds !== null &&
    rangeReachesLastProcessedDay(route, bounds.lastProcessedDay, publishDay)

  function move(next: BarMove | null) {
    if (!next) return
    navigate(next.route)
    if (next.event) track(next.event)
  }

  function step({ draft: next, move: made }: BarStep) {
    setDraft(next)
    move(made)
  }

  const inlineProcessed =
    !phoneBar && showProcessed ? (
      <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} line={processed} />
    ) : null

  const rangeControl = dateRangePicker ? (
    <div key="range" className="controls-bar-range">
      <DateRangePicker route={route} bounds={bounds} metrics={metrics} wide={wide} onMove={move} />
      {inlineProcessed}
    </div>
  ) : (
    <Popover
      key="range"
      open={open}
      onOpenChange={(opening, details) => {
        if (!opening) {
          // creator-analytics#729: Chrome sends a click to the select after a choice from its
          // native menu, and the Popover that choice opened reads it as a press outside. A press
          // on the select belongs to the select, so it leaves the Popover open.
          const { reason, event } = details
          if (
            reason === 'outside-press' &&
            event.target instanceof Node &&
            select.current?.contains(event.target)
          ) {
            return details.cancel()
          }
          return setDraft(dismissedOf(draft, route))
        }
        setOpenedFrom('compact')
        step(windowPickedOf(route, 'custom', bounds))
      }}
    >
      <div className="controls-bar-range">
        <ListSelect
          className="min-w-0 flex-[1_1_12rem]"
          label={dateRangeLabel}
          value={window}
          options={barWindowOptionsOf(route, metrics, dateRangePicker)}
          ref={select}
          onChange={(picked) => {
            setOpenedFrom('select')
            step(windowPickedOf(route, picked, bounds))
          }}
        />
        {inlineProcessed}
      </div>
      {applied && (
        <PopoverTrigger
          ref={compact}
          aria-label={compactRangeNameOf(applied)}
          render={<Button variant="quiet" className="py-[0.6rem]!" />}
        >
          {compactRangeTextOf(applied, new Date().getFullYear())}
        </PopoverTrigger>
      )}
      <PopoverContent
        layer="top"
        ref={popup}
        anchor={opener}
        initialFocus={() => focusTargetDayIn(popup.current) ?? true}
        finalFocus={opener}
        aria-label={customRangeText.option}
      >
        {fields && (
          <ChunkErrorBoundary>
            <Suspense fallback={null}>
              <LazyCustomRangeCalendar
                fields={fields}
                bounds={bounds}
                error={error}
                months={months}
                onPick={(day) => setDraft(dayPickedOf(draft, route, bounds, day))}
                onApply={() => step(appliedOf(draft, route, bounds))}
              />
              <FocusDayOnShow popup={popup} />
            </Suspense>
          </ChunkErrorBoundary>
        )}
      </PopoverContent>
    </Popover>
  )

  const formatControl = barShowsFormat(route) ? (
    <FormatControl
      key="format"
      asSelect={phoneBar}
      value={route.format}
      onChange={(format) => move(barChangeOf(route, { format }))}
    />
  ) : null

  const screenControls = children ? <Fragment key="screen-controls">{children}</Fragment> : null

  const itemsAfterRange = phoneBar
    ? [
        formatControl,
        screenControls,
        showProcessed ? (
          <ProcessedLine
            key="processed"
            lastProcessedDay={bounds.lastProcessedDay}
            line={processed}
            ownLine
          />
        ) : null,
      ]
    : [screenControls, formatControl]

  return (
    <div className={cn('controls-bar', phoneBar && phoneControlsBarClass)} ref={ref}>
      {rangeControl}
      {itemsAfterRange}
    </div>
  )
}
