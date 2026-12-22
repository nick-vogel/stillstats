/**
 * One stacked metric chart as a TanStack Charts definition: its lines over the drawn days and the
 * guide rules at its bottom and top, over what every cursor plot shares (`cursorPlotOf`). Each
 * day's x is its index, so the group's one cursor names the same day on every plot. A line can
 * have a gap, as RPM does at a day with no engaged views (creator-analytics#356). Every colour is
 * a `var()` of a visual system token, which chart-colours.test.ts holds.
 */
import type { ChartCard } from '@creator-analytics/api-types'
import { dot, lineY, ruleY } from '@tanstack/charts'
import type { ChartCursorController } from '@tanstack/charts/cursor'
import { decorative } from '@tanstack/charts/mark/decorative'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { dayCtrOf, impressionsOf } from './history.ts'
import { dayRpmOf, revenueOf } from './metric-charts.ts'
import { cursorPlotOf } from './plot-definition.ts'
import {
  averageViewDurationOf,
  averageViewPercentageOf,
  type ChartDay,
  type ChartPoint,
  netSubscribersOf,
  subscribersGainedOf,
} from './views-chart.ts'

/** How a series' line looks: the accent, or soft ink dashed, so neither reads by colour alone. */
type SeriesLook = 'accent' | 'soft-dashed'

/**
 * One line of a chart: its key, its number on a day as the chart draws it, and its look. A null
 * number is no point: the line breaks there.
 */
export interface MetricSeries {
  key: string
  numberOf: (day: ChartDay) => number | null
  look: SeriesLook
}

/** The stroke of each look, from the visual system's tokens. */
const strokes: Record<SeriesLook, { stroke: string; strokeDasharray?: string }> = {
  accent: { stroke: 'var(--accent)' },
  'soft-dashed': { stroke: 'var(--ink-soft)', strokeDasharray: '6 4' },
}

/**
 * The dash of a line's segment into a partial period (stillstats#249), finer than the views line's,
 * so a dashed views line still shows where its partial segment starts.
 */
const partialDash = '2 4'

/**
 * The earlier range's line (stillstats#281): its series' own stroke, quieter, so it reads as the
 * chart's own colour and never as a colour that grades it (ADR 0011).
 */
const earlierLook = { strokeOpacity: 0.4, strokeWidth: 1.5 }

/** The key of a series' earlier line in a plot's rows. */
function earlierKeyOf(key: string): string {
  return `${key}-earlier`
}

/**
 * The RPM chart's one line: the whole estimated revenue's RPM, or with the RPM switch on
 * (`adsAndPremiumOnly`), the ads and YouTube Premium RPM.
 */
export function rpmSeriesOf(adsAndPremiumOnly: boolean): MetricSeries[] {
  return adsAndPremiumOnly ? rpmSeries.adsAndPremiumOnly : rpmSeries.all
}

// One array for each, so a plot's definition, whose identity is the library's update boundary,
// keeps it across renders.
const rpmSeries = {
  all: [{ key: 'rpm', numberOf: (day) => dayRpmOf(day, false), look: 'accent' }],
  adsAndPremiumOnly: [{ key: 'rpm', numberOf: (day) => dayRpmOf(day, true), look: 'accent' }],
} satisfies Record<string, MetricSeries[]>

/** The lines of each stacked chart, views first so engaged views draws over it. */
export const stackedSeries: Record<ChartCard, MetricSeries[]> = {
  engagedViews: [
    { key: 'views', numberOf: ({ views }) => views, look: 'soft-dashed' },
    { key: 'engagedViews', numberOf: ({ engagedViews }) => engagedViews, look: 'accent' },
  ],
  watchTime: [
    {
      key: 'minutes',
      numberOf: ({ estimatedMinutesWatched }) => estimatedMinutesWatched,
      look: 'accent',
    },
  ],
  revenue: [{ key: 'revenue', numberOf: revenueOf, look: 'accent' }],
  rpm: rpmSeriesOf(false),
  views: [{ key: 'views', numberOf: ({ views }) => views, look: 'accent' }],
  // stillstats#294: no point on a day that carries none, which the chart never draws.
  subscribersGained: [{ key: 'subscribersGained', numberOf: subscribersGainedOf, look: 'accent' }],
  // stillstats#295: each day's own figure, in seconds, in both modes.
  averageViewDuration: [
    { key: 'averageViewDuration', numberOf: averageViewDurationOf, look: 'accent' },
  ],
  averageViewPercentage: [
    { key: 'averageViewPercentage', numberOf: averageViewPercentageOf, look: 'accent' },
  ],
  // No point on a day the history does not hold, so neither line draws a day before its start.
  impressions: [{ key: 'impressions', numberOf: impressionsOf, look: 'accent' }],
  ctr: [{ key: 'ctr', numberOf: dayCtrOf, look: 'accent' }],
  subscribers: [{ key: 'netSubscribers', numberOf: netSubscribersOf, look: 'accent' }],
}

/**
 * The series of the engaged views chart's earlier line (stillstats#481): engaged views alone, as its
 * hover card gives the earlier engaged views only, so the chart draws no earlier views line beside
 * its views line.
 */
export const engagedViewsEarlierSeries: MetricSeries[] = [
  { key: 'engagedViews', numberOf: ({ engagedViews }) => engagedViews, look: 'accent' },
]

/**
 * A chart's y domain from the numbers at its bottom and top edges, as its scale labels read them:
 * from zero, or the lowest day below zero, to the top, with a height of one when the two meet, so
 * a line of zeros lies on the bottom edge.
 */
export function yDomainOf(top: number, bottom = 0): [number, number] {
  return [bottom, top > bottom ? top : bottom + 1]
}

/**
 * Where zero sits in a plot of the y domain (`yDomainOf`), from 0 at its top edge to 1 at its
 * bottom edge, as the plot draws its lines edge to edge with no margin: the bottom edge when no day
 * is below zero, and above it when one is, as on the net subscribers chart's losing day
 * (stillstats#294).
 */
export function zeroPlaceOf([bottom, top]: [number, number]): number {
  return top / (top - bottom)
}

/**
 * A place on the plot: a chart point, or with no `day` a place the chosen range has no day at, and
 * whether the earlier range holds only part of its period there (`earlierPartial`), which dashes
 * the earlier line into it as `partial` dashes the chosen line (stillstats#534).
 */
export type PlotPoint = Omit<ChartPoint, 'day'> & {
  day: ChartDay | undefined
  earlierPartial?: boolean
}

type Row = { i: number } & Record<string, number | null>

/**
 * A plot's row at index `i`: each series' number on the chosen range's day, none where the chosen
 * range has no day at the place (stillstats#534), and each of the `earlierSeries`' on the earlier
 * range's day at the same index, when the earlier line draws, none where it has none.
 */
function rowOf(
  series: MetricSeries[],
  earlierSeries: MetricSeries[],
  day: ChartDay | undefined,
  i: number,
  earlierDay: ChartDay | undefined,
): Row {
  return Object.assign(
    { i },
    ...series.map(({ key, numberOf }) => ({ [key]: day ? numberOf(day) : null })),
    ...earlierSeries.map(({ key, numberOf }) => ({
      [earlierKeyOf(key)]: earlierDay ? numberOf(earlierDay) : null,
    })),
  )
}

/**
 * The definition of one stacked chart over the drawn points, with the group's cursor. A single
 * day sits in the middle of a flat line across the whole width, as the hand-drawn line had it:
 * the library draws nothing for a one-point line, so a decorative line through the plot's two
 * edges draws it, and the one point, which owns the focus, sits between them.
 * A line with a gap has no point at the gap's days, and the focus snaps to the nearest point, so
 * the shared cursor would show no card on this plot there, and a pointer would jump to a neighbour
 * day. So a plot with a gap also holds a line no one sees along its bottom edge, a point at every
 * day, which owns the focus at the gap: the card then shows the day with no value. A day whose
 * neighbours both fall in a gap is a line of one point, which the library draws as nothing, so a
 * decorative dot marks it, and its one point keeps the focus.
 * A point that stands for a partial period (its `partial`, under a grouping) is joined to its
 * neighbour by a dashed segment rather than the solid line, drawn as a decorative line of its own,
 * so the line no one sees along the bottom edge owns the focus at every point there too.
 * With `earlier` (stillstats#281), the earlier range's points, each at the index of the chosen
 * point it lines up with, each of the `earlierSeries` (every series when absent) draws an earlier
 * line first, under the chosen lines, in its quieter look (`earlierLook`), broken where the earlier
 * range has no number, dashed into its own partial periods (`earlierPartial`, stillstats#534) as
 * the chosen line is into its own, and decorative throughout, so the chosen line keeps the focus.
 */
export function metricPlotDefinitionOf({
  points,
  series,
  showDots = false,
  earlierSeries = series,
  earlier,
  domain,
  cursor,
}: {
  /**
   * The drawn places: a point with no `day` is a place only the earlier line has a point at, such
   * as 31 October against November (stillstats#534), where the chosen lines have a gap.
   */
  points: readonly PlotPoint[]
  /** Mark each grouped value when the plot has room. */
  showDots?: boolean
  series: MetricSeries[]
  /** The series whose earlier lines draw with `earlier`: every one of `series` when absent. */
  earlierSeries?: MetricSeries[] | undefined
  earlier?: readonly (ChartDay | undefined)[] | undefined
  domain: [number, number]
  cursor: ChartCursorController<number, number>
}) {
  const rowAt = (day: ChartDay | undefined, i: number, earlierDay: ChartDay | undefined) =>
    rowOf(series, earlierSeries, day, i, earlierDay)
  const rows = points.map(({ day }, i) => rowAt(day, i, earlier?.[i]))
  const [bottom, top] = domain
  const single = points.length === 1 ? points[0] : undefined
  const edges = single
    ? [rowAt(single.day, -1, earlier?.[0]), rowAt(single.day, 1, earlier?.[0])]
    : []
  // Each line dashes into its own side's partial periods: the chosen lines into `partial` ones,
  // the earlier lines into `earlierPartial` ones.
  const chosenPartials = points.map(({ partial }) => partial === true)
  const earlierPartials = points.map(({ earlierPartial }) => earlierPartial === true)
  const segmentEndsOf = (partials: readonly boolean[]) =>
    single
      ? []
      : partials.flatMap((partial, i) => (i > 0 && (partials[i - 1] || partial) ? [i] : []))
  const partialSegmentEnds = segmentEndsOf(chosenPartials)
  const linesOf = (key: string, look: SeriesLook, quiet: boolean) => {
    const partials = quiet ? earlierPartials : chosenPartials
    const segmentEnds = quiet ? segmentEndsOf(partials) : partialSegmentEnds
    const options = {
      x: 'i',
      y: key,
      strokeWidth: 2,
      ...strokes[look],
      ...(quiet ? earlierLook : {}),
    } as const
    if (single) {
      const point = lineY(rows, { ...options, id: key })
      return [
        decorative(lineY(edges, { ...options, id: `${key}-across` })),
        quiet ? decorative(point) : point,
      ]
    }
    const solidRows = segmentEnds.length
      ? rows.map((row, i) => (partials[i] ? { ...row, [key]: null } : row))
      : rows
    const solid = lineY(solidRows, { ...options, id: key })
    const line = quiet ? decorative(solid) : solid
    const dashed = segmentEnds.map((i) =>
      decorative(
        lineY(rows.slice(i - 1, i + 1), {
          ...options,
          id: `${key}-partial-${i}`,
          strokeDasharray: partialDash,
        }),
      ),
    )
    // Keep comparison lines quiet. An isolated value still needs a dot in every mode.
    const markPeriods = showDots && !quiet
    const marked = rows.filter(
      (row, i) =>
        row[key] !== null &&
        (markPeriods || (rows[i - 1]?.[key] == null && rows[i + 1]?.[key] == null)),
    )
    const dots = marked.length
      ? [
          decorative(
            dot(marked, {
              id: markPeriods ? `${key}-periods` : `${key}-alone`,
              x: 'i',
              y: key,
              r: markPeriods ? 3.5 : 2,
              ...(markPeriods ? { stroke: 'var(--bg)', strokeWidth: 1.5 } : {}),
              fill: strokes[look].stroke,
              ...(quiet ? { fillOpacity: earlierLook.strokeOpacity } : {}),
            }),
          ),
        ]
      : []
    return [line, ...dashed, ...dots]
  }
  const earlierLines = earlier
    ? earlierSeries.flatMap(({ key, look }) => linesOf(earlierKeyOf(key), look, true))
    : []
  const lines = series.flatMap(({ key, look }) => linesOf(key, look, false))
  // A line with a gap, or one whose partial segments leave its own line a gap at a partial point.
  const brokenLine =
    partialSegmentEnds.length > 0 || rows.some((row) => series.some(({ key }) => row[key] === null))
  const everyDay = brokenLine
    ? [
        lineY(
          rows.map(({ i }) => ({ i, bottom })),
          { id: 'every-day', x: 'i', y: 'bottom', stroke: 'var(--line)', strokeOpacity: 0 },
        ),
      ]
    : []
  return cursorPlotOf({
    marks: [
      ruleY([bottom, top], { stroke: 'var(--line)', strokeWidth: 1, strokeOpacity: 1 }),
      ...everyDay,
      ...earlierLines,
      ...lines,
    ],
    scales: {
      x: scaleLinear().domain(single ? [-1, 1] : [0, Math.max(1, rows.length - 1)]),
      y: scaleLinear().domain([bottom, top]),
    },
    cursor,
  })
}
