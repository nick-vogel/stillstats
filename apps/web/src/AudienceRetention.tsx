import type { AudienceRetentionPoint } from '@creator-analytics/api-types'
import {
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { ChartAxis, useAxisWidth } from './ChartAxis.tsx'
import { type ChartCursorGroup, CursorPlot, useChartCursor } from './CursorPlot.tsx'
import { blurHidesCard, type HoverCard } from './chart-slider.ts'
import { Placeholder } from './Placeholder.tsx'
import { usePhoneWidth } from './phone-width.ts'
import { type PlayheadStore, playheadRatioOf } from './playhead.ts'
import {
  relativeCardOf,
  relativeName,
  retentionAxisOf,
  retentionChartsOf,
  retentionScaleLabelsOf,
  watchingCardOf,
} from './retention.ts'
import { relativePlotDefinitionOf, watchingPlotDefinitionOf } from './retention-plot.ts'
import {
  goToTextOf,
  type PlayerSeekInput,
  type PlayerSeekPlot,
  playerMoveText,
  playerSecondsAt,
} from './video-player.ts'

/**
 * Moves the video player to a time from a retention plot, returning what the plot's live region
 * says.
 */
export type MovePlayer = (seconds: number, plot: PlayerSeekPlot, input: PlayerSeekInput) => string

// The text is approved word for word in creator-analytics#55, the relative retention explanation
// in creator-analytics#69. Change it only with Nick.
const text = {
  heading: 'Audience retention',
  explanation: 'The share of viewers still watching at each point of the video.',
  relative:
    'Above the dashed line, this video keeps viewers better than half of YouTube videos of a similar length. Below it, worse.',
  empty:
    'YouTube shows retention once a video has enough views. This video does not have enough views yet.',
}

/**
 * The playhead on a retention plot: a thin line at the time the video player is at, over the
 * plot's 0 to 1 x, or nothing before the player has played. It reads the store alone, so a read
 * re-renders the line and never the charts' definitions, and it has no card and moves no cursor.
 */
function Playhead({
  playhead,
  durationSeconds,
}: {
  playhead: PlayheadStore
  durationSeconds: number | null
}) {
  const seconds = useSyncExternalStore(playhead.subscribe, playhead.seconds, playhead.seconds)
  const ratio = playheadRatioOf(seconds, durationSeconds)
  if (ratio === null) return null
  return (
    <span className="retention-playhead" aria-hidden="true" style={{ left: `${ratio * 100}%` }} />
  )
}

/** What the retention section shows once the answer lands: the video's curve and its length. */
export interface RetentionAnswer {
  points: AudienceRetentionPoint[]
  durationSeconds: number | null
}

/**
 * The audience retention section, one element while the video's detail is read and once it lands,
 * so the video player in it stays in the page across a step to the previous or next video: while
 * read, the places of its heading and its two charts with their captions, and once landed the
 * charts. The player sits after the heading, first in the section's body, which holds it and the
 * pair of charts: beside the pair from 60rem and above it below that (`app.css`). The body and the
 * pair are always in the page, so the player keeps its place in both. Each chart's explanation is a
 * caption under its time axis, so the plots start level with the player (Nick, 2026-11-12).
 */
export function AudienceRetention({
  retention,
  player,
  playhead,
  onMove,
  phoneRetention = false,
}: {
  /** The answer's retention, or null while the video's detail is read. */
  retention: RetentionAnswer | null
  /** The video player, or nothing. */
  player: ReactNode
  /** The time the video player is at, for the playhead on both charts, or none. */
  playhead?: PlayheadStore
  /** What a pick on either chart does to the video player, given only when the screen holds it. */
  onMove?: MovePlayer | undefined
  /** Whether `release_phone_retention` is on (stillstats#576), which App reads: off when absent. */
  phoneRetention?: boolean | undefined
}) {
  // Below 40rem with the flag on, the picked point's value sits with the seek action.
  const phone = usePhoneWidth()
  const pointRow = phoneRetention && phone
  return (
    <section className="video-detail-section">
      {retention ? <h2>{text.heading}</h2> : <Placeholder shape="heading" />}
      <div className={player ? 'retention-body retention-body-with-player' : 'retention-body'}>
        {player}
        <div className="retention-pair">
          {retention ? (
            <RetentionCharts
              {...retention}
              playhead={playhead}
              onMove={onMove}
              pointRow={pointRow}
            />
          ) : (
            <>
              <Placeholder shape="chart" />
              <Placeholder shape="axis" />
              <Placeholder shape="line" />
              <Placeholder shape="line" />
              <Placeholder shape="chart" />
              <Placeholder shape="axis" />
              <Placeholder shape="line" />
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * The share of viewers still watching, and Google's relative retention drawn beside it, as
 * Google's own comparison and never a grade (ADR 0011). Both axes show elapsed time when the
 * duration is known and percentage of the video otherwise. They share one cursor, so a
 * pointer, a tap or a key on either shows a card on both at the same point; the stacked charts on
 * the same screen keep theirs. Once the video player has played, the playhead shows on both at its
 * time, beside the cursor and never moving it. With the video player on the screen, a click, a tap,
 * Enter or Space on either chart moves the player to the start of the picked point's slice, and
 * each chart's name says so.
 */
function RetentionCharts({
  points,
  durationSeconds,
  playhead,
  onMove,
  pointRow,
}: RetentionAnswer & {
  playhead: PlayheadStore | undefined
  onMove: MovePlayer | undefined
  pointRow: boolean
}) {
  const charts = useMemo(() => retentionChartsOf(points), [points])
  // Each chart's x is the point in the video, as its line draws it.
  const xs = useMemo(
    () => points.map(({ elapsedVideoTimeRatio }) => elapsedVideoTimeRatio),
    [points],
  )
  const group = useChartCursor(xs)
  const { cursor } = group
  const top = charts?.top ?? 1
  // A definition's identity is the library's update boundary, so it changes only with its line.
  const watching = useMemo(
    () => watchingPlotDefinitionOf({ points, top, cursor }),
    [points, top, cursor],
  )
  const relative = useMemo(() => relativePlotDefinitionOf({ points, cursor }), [points, cursor])
  const { widthRem, measure } = useAxisWidth()
  const ticks = useMemo(
    () => retentionAxisOf(durationSeconds, widthRem),
    [durationSeconds, widthRem],
  )
  const scale = retentionScaleLabelsOf()
  const overlay = playhead && <Playhead playhead={playhead} durationSeconds={durationSeconds} />
  // The point both plots show, for the phone's point row.
  const point = group.index === null ? undefined : points[group.index]
  // The longest of each of the row's parts over every point, which holds the row's height.
  const widest = useMemo(
    () =>
      pointRow
        ? widestCardsOf(
            points.map((each): [HoverCard, HoverCard] => [
              watchingCardOf(each, durationSeconds),
              relativeCardOf(each, durationSeconds),
            ]),
          )
        : null,
    [pointRow, points, durationSeconds],
  )
  const moves = (plot: PlayerSeekPlot) =>
    onMove && durationSeconds
      ? {
          onPick: (at: number, input: PlayerSeekInput) =>
            points[at] ? onMove(playerSecondsAt(points, at, durationSeconds), plot, input) : null,
          labelMore: playerMoveText.moveSentence,
        }
      : {}
  if (!charts) return <p>{text.empty}</p>
  return (
    <>
      <div className="chart">
        <span className="chart-label" style={{ top: `${charts.fullLineY}%` }}>
          {scale.full}
        </span>
        <span className="chart-label" style={{ top: `${charts.halfLineY}%` }}>
          {scale.half}
        </span>
        <CursorPlot
          heading={text.heading}
          points={points}
          cardOf={(point) => watchingCardOf(point, durationSeconds)}
          definition={watching}
          group={group}
          overlay={overlay}
          {...moves('absolute')}
        />
      </div>
      <ChartAxis retention ticks={ticks} measure={measure} />
      {pointRow && (
        <RetentionPoint
          group={group}
          cards={
            point
              ? [watchingCardOf(point, durationSeconds), relativeCardOf(point, durationSeconds)]
              : null
          }
          seconds={
            point && onMove && durationSeconds && group.index !== null
              ? playerSecondsAt(points, group.index, durationSeconds)
              : null
          }
          onMove={onMove}
          widest={widest}
          widestGoTo={onMove && durationSeconds ? goToTextOf(durationSeconds) : null}
        />
      )}
      <p className="retention-caption">{text.explanation}</p>
      <h3>{relativeName}</h3>
      <div className="chart">
        <CursorPlot
          heading={relativeName}
          points={points}
          cardOf={(point) => relativeCardOf(point, durationSeconds)}
          definition={relative}
          group={group}
          overlay={overlay}
          {...moves('relative')}
        />
      </div>
      <ChartAxis retention ticks={ticks} />
      <p className="retention-caption">{text.relative}</p>
    </>
  )
}

/**
 * The row's parts at their longest over every point: each card's title and each value, by
 * characters, so a row that holds them is at least as tall as any one point's.
 */
function widestCardsOf(cards: [HoverCard, HoverCard][]): [HoverCard, HoverCard] | null {
  const longest = (texts: string[]) =>
    texts.reduce((most, each) => (each.length > most.length ? each : most), '')
  const [first] = cards
  if (!first) return null
  const widest = (at: 0 | 1): HoverCard => ({
    title: longest(cards.map((each) => each[at].title)),
    values: first[at].values.map(({ label }, index) => ({
      label,
      value: longest(cards.map((each) => each[at].values[index]?.value ?? '')),
    })),
  })
  return [widest(0), widest(1)]
}

/** The point's time and values, as the row shows them. */
function PointValue({ cards }: { cards: [HoverCard, HoverCard] }) {
  return (
    <p className="retention-point-value">
      <span className="retention-point-time">{cards[0].title}</span>
      {cards.flatMap(({ values }) =>
        values.map(({ label, value }) => (
          <span key={label}>
            {' '}
            {label} <span className="chart-hover-value">{value}</span>
          </span>
        )),
      )}
    </p>
  )
}

/**
 * What a press of "Go to" was made with: a finger, a mouse or a pen, or Enter or Space, whose click
 * carries no pointer type and no press count.
 */
function seekInputOf(event: MouseEvent<HTMLButtonElement>): PlayerSeekInput {
  const { pointerType } = event.nativeEvent as Partial<PointerEvent>
  if (pointerType === 'touch') return 'touch'
  if (pointerType === 'mouse' || pointerType === 'pen') return 'pointer'
  return event.detail === 0 ? 'keyboard' : 'pointer'
}

/**
 * The point both plots show, on a phone with `release_phone_retention` on (stillstats#576): under
 * the share still watching, its time, the share watching and relative retention from the plots'
 * cards, and, where the screen holds a player that can play (ADR 0020), "Go to" and the time a pick
 * on the plot moves the player to, which moves it there again, as a pick does, and says where it
 * is. With no point it is empty, in its place. It is one of the pair's group for focus, so focus
 * moving from a plot to "Go to" keeps the point, and focus leaving it for anything outside the pair
 * hides the point, as leaving a plot does.
 */
function RetentionPoint({
  group,
  cards,
  seconds,
  onMove,
  widest,
  widestGoTo,
}: {
  group: ChartCursorGroup
  /** The share watching's card and relative retention's at the point, or null with no point. */
  cards: [HoverCard, HoverCard] | null
  /** Where "Go to" moves the player, or null when the screen offers no move. */
  seconds: number | null
  onMove: MovePlayer | undefined
  /** Each part of the row at its longest over every point, or null with no points. */
  widest: [HoverCard, HoverCard] | null
  /** "Go to" at its longest, or null where the row offers no move. */
  widestGoTo: string | null
}) {
  // The row's live region, as a plot's (`useSliderGroup`): each "Go to" writes a new node, keyed
  // by its step, so the same place is said again, and a move of the point empties it, so a return
  // to a point says nothing the player did not just do.
  const [spoken, setSpoken] = useState({ step: 0, text: '' })
  const [spokenAt, setSpokenAt] = useState(group.index)
  if (spokenAt !== group.index) {
    setSpokenAt(group.index)
    setSpoken((last) => ({ step: last.step, text: '' }))
  }

  /**
   * A press keeps its default from the browser and focuses "Go to" itself, as a press on a plot
   * focuses the plot: WebKit focuses no button on a press, so focus would leave the plot for
   * nothing, whose blur hides the point and takes "Go to" away before its click.
   */
  function onPress(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
  }

  function onBlur({ relatedTarget }: FocusEvent<HTMLDivElement>) {
    const next =
      relatedTarget instanceof Element
        ? relatedTarget.closest<HTMLElement>('[data-chart-hover]')
        : null
    if (blurHidesCard(group.group.id, next?.dataset.chartHover)) group.show(null)
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the row only hears focus leave its button.
    <div className="retention-point" data-chart-hover={group.group.id} onBlur={onBlur}>
      <div className="retention-point-shown">
        {cards && (
          <>
            <PointValue cards={cards} />
            {seconds !== null && onMove && (
              <Button
                variant="quiet"
                type="button"
                className="retention-point-go"
                onMouseDown={onPress}
                onClick={(event) => {
                  const text = onMove(seconds, 'absolute', seekInputOf(event))
                  setSpoken((last) => ({ step: last.step + 1, text }))
                }}
              >
                {goToTextOf(seconds)}
              </Button>
            )}
          </>
        )}
      </div>
      {/* The row at its longest, unseen and unheard in the shown row's place, so the row is as tall
          before the first point as at any point, at any text size and width, and a press on the
          plot below it lands where it was aimed (stillstats#576). */}
      <div className="retention-point-size" aria-hidden="true" inert>
        {widest && <PointValue cards={widest} />}
        {widestGoTo && (
          <span className={buttonVariants({ variant: 'quiet', className: 'retention-point-go' })}>
            {widestGoTo}
          </span>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite">
        <span key={spoken.step}>{spoken.text}</span>
      </p>
    </div>
  )
}
