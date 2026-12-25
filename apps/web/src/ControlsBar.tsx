import type { RangeBounds, VideoFormatFilter } from '@creator-analytics/api-types'
import {
  Fragment,
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { cn } from '@/lib/utils'
import { track } from './analytics.ts'
import {
  type BarMove,
  barChangeOf,
  barShowsFormat,
  formatFilterOptions,
  formatLabel,
  phoneControlsBarClass,
  processedLineExpectedOf,
  rangeReachesLastProcessedDay,
} from './controls-bar.ts'
import { DateRangePicker } from './DateRangePicker.tsx'
import { ListSelect } from './ListSelect.tsx'
import { everyMetric, type MetricSet } from './metric-set.ts'
import { Placeholder } from './Placeholder.tsx'
import { holdProcessedTextFitOn } from './processed-line-fit.ts'
import { dataThroughOf, delayNoteOf, processedNoteName } from './processing.ts'
import type { Navigate, Route } from './route.ts'
import { SegmentedControl } from './SegmentedControl.tsx'
import { Toggletip } from './Toggletip.tsx'
import { useWideViewport } from './wide-viewport.ts'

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
export function ProcessedLine({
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

/**
 * The controls that shape the numbers below them, in a bar that stays at the top of the screen
 * while the page scrolls: the date range (`DateRangePicker`, stillstats#498), with the windows
 * `barWindowOptionsOf` offers, opening an anchored panel on desktop and a modal bottom sheet on
 * phones, and the format where `barShowsFormat` says so. The channel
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
 * while the next answer is read as once it lands. On a phone the line is a row of its own, so with
 * no bounds yet and an answer on its way (`reading`), the bar holds that row's place where it
 * expects the line (`processedLineExpectedOf`, stillstats#687).
 */
export function ControlsBar({
  route,
  navigate,
  bounds,
  ref,
  metrics = everyMetric,
  processedLine = false,
  phoneControls = false,
  reading = false,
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
   * Whether `release_phone_controls` is on (stillstats#570), which App reads: off when absent.
   * Below 40rem with it on, Date range and a labelled Format select share a row when they fit,
   * the Change switch takes its own row, Data through keeps its own line, and the bar scrolls away.
   */
  phoneControls?: boolean
  /** Whether an answer that can bring the bounds is on its way: off when absent. */
  reading?: boolean
  /**
   * The publish day of the video on view, as YYYY-MM-DD in Pacific Time, null for a video with none:
   * absent on the channel screen, and for a video the page has had no answer for.
   */
  publishDay?: string | null | undefined
  children?: ReactNode
}) {
  const wide = useWideViewport()
  const phoneBar = phoneControls && !wide
  const processed = useRef<HTMLDivElement>(null)
  const wasPhoneBar = useRef(phoneBar)
  const refocusProcessed = useRef(false)
  if (wasPhoneBar.current !== phoneBar) {
    const active = document.activeElement
    // The open toggletip holds the focus, and is portaled outside the line, which remounts here.
    const popupId = processed.current?.querySelector('button')?.getAttribute('aria-controls')
    const popup = popupId ? document.getElementById(popupId) : null
    if (active !== null && (processed.current?.contains(active) || popup?.contains(active))) {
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

  const inlineProcessed =
    !phoneBar && showProcessed ? (
      <ProcessedLine lastProcessedDay={bounds.lastProcessedDay} line={processed} />
    ) : null

  const rangeControl = (
    <div key="range" className="controls-bar-range">
      <DateRangePicker route={route} bounds={bounds} metrics={metrics} wide={wide} onMove={move} />
      {inlineProcessed}
    </div>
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
        ) : processedLine &&
          reading &&
          bounds === null &&
          processedLineExpectedOf(route, publishDay) ? (
          // The Year report's place for the same row.
          <Placeholder key="processed-place" shape="year-processed" />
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
