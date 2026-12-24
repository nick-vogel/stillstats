import type { ChannelDay, VideoDay } from '@creator-analytics/api-types'
import { createChartCursor } from '@tanstack/charts/cursor'
import { createChartScene } from '@tanstack/charts/scene'
import { describe, expect, test } from 'vitest'
import {
  engagedViewsEarlierSeries,
  metricPlotDefinitionOf,
  rpmSeriesOf,
  stackedSeries,
  yDomainOf,
  zeroPlaceOf,
} from './metric-plot.ts'
import type { ChartPoint } from './views-chart.ts'

const size = { width: 400, height: 160 }

const dayOf = (engagedViews: number, views: number, estimatedRevenue = 0): VideoDay => ({
  day: '2026-09-01',
  engagedViews,
  views,
  estimatedMinutesWatched: 0,
  estimatedRevenue,
  estimatedAdRevenue: 0,
  estimatedRedPartnerRevenue: 0,
})

const pointsOf = (days: (VideoDay | ChannelDay)[]): ChartPoint[] => days.map((day) => ({ day }))

type Polyline = { kind: 'polyline'; points: [number, number][]; style?: { stroke?: string } }

/** Every line the scene paints, as the points it runs through, by its stroke. */
function linesOf(nodes: readonly unknown[]): Polyline[] {
  return nodes.flatMap((node) => {
    const { kind, children } = node as { kind: string; children?: unknown[] }
    if (kind === 'polyline') return [node as Polyline]
    return children ? linesOf(children) : []
  })
}

type Dot = { kind: 'dot'; x: number; y: number; style?: { fill?: string } }

/** Every dot the scene paints, as its centre and its fill. */
function dotsOf(nodes: readonly unknown[]): { x: number; y: number; fill: string | undefined }[] {
  return nodes.flatMap((node) => {
    const { kind, children } = node as { kind: string; children?: unknown[] }
    if (kind === 'dot') {
      const { x, y, style } = node as Dot
      return [{ x, y, fill: style?.fill }]
    }
    return children ? dotsOf(children) : []
  })
}

function sceneOf(
  days: (VideoDay | ChannelDay)[],
  card: keyof typeof stackedSeries,
  domain: [number, number],
) {
  const definition = metricPlotDefinitionOf({
    points: pointsOf(days),
    series: stackedSeries[card],
    domain,
    cursor: createChartCursor<number, number>(),
  })
  return createChartScene(definition, size)
}

describe("a stacked chart's y domain", () => {
  test('runs from zero to the top', () => {
    expect(yDomainOf(120)).toEqual([0, 120])
  })

  test('runs from the lowest day when one is below zero, as revenue can after a refund', () => {
    expect(yDomainOf(3, -1.2)).toEqual([-1.2, 3])
  })

  test('has a height of one with only zeros, so the line lies on the bottom edge', () => {
    expect(yDomainOf(0)).toEqual([0, 1])
  })
})

// stillstats#294: the net subscribers chart's zero line, drawn over the plot's box.
describe("a stacked chart's zero line", () => {
  test('sits a third of the way up from the bottom edge when the lowest day is half the top below zero', () => {
    expect(zeroPlaceOf([-5, 10])).toBeCloseTo(2 / 3)
  })

  test('sits on the bottom edge when no day is below zero', () => {
    expect(zeroPlaceOf([0, 10])).toBe(1)
  })

  test('sits on the top edge when every day is below zero', () => {
    expect(zeroPlaceOf(yDomainOf(0, -4))).toBe(0)
  })
})

describe("a stacked chart's plot", () => {
  test('draws each day at its index, the first at the left edge and the last at the right', () => {
    const scene = sceneOf([dayOf(0, 0), dayOf(5, 10), dayOf(10, 10)], 'engagedViews', [0, 10])

    expect(scene.points.filter(({ markId }) => markId === 'engagedViews')).toMatchObject([
      { xValue: 0, x: 0, y: size.height },
      { xValue: 1, x: size.width / 2, y: size.height / 2 },
      { xValue: 2, x: size.width, y: 0 },
    ])
  })

  test('draws the revenue line from its lowest day below zero', () => {
    const scene = sceneOf([dayOf(0, 0, -1), dayOf(0, 0, 3)], 'revenue', yDomainOf(3, -1))

    expect(scene.points).toMatchObject([
      { x: 0, y: size.height },
      { x: size.width, y: 0 },
    ])
  })

  test('lays an all-zero line on the bottom edge', () => {
    const scene = sceneOf([dayOf(0, 0), dayOf(0, 0)], 'watchTime', yDomainOf(0))

    expect(scene.points.map(({ y }) => y)).toEqual([size.height, size.height])
  })

  test('draws a single day across the whole width, its one point in the middle', () => {
    const scene = sceneOf([dayOf(4, 8)], 'engagedViews', [0, 8])

    expect(scene.points).toMatchObject([
      { markId: 'views', xValue: 0, x: size.width / 2, y: 0 },
      { markId: 'engagedViews', xValue: 0, x: size.width / 2, y: size.height / 2 },
    ])
    const across = linesOf(scene.nodes).filter(
      ({ points }) => points.at(0)?.[0] === 0 && points.at(-1)?.[0] === size.width,
    )
    expect(across.map(({ points }) => points.map(([, y]) => y))).toEqual([
      [0, 0],
      [size.height / 2, size.height / 2],
    ])
  })

  test('marks grouped values, including partial ends, without filling gaps or taking focus', () => {
    const days = [dayOf(10, 10, 2), dayOf(20, 20, 1), dayOf(0, 3), dayOf(10, 10, 2)]
    const points = pointsOf(days)
    points[0] = { day: days[0] as VideoDay, partial: true }
    const scene = createChartScene(
      metricPlotDefinitionOf({
        points,
        showDots: true,
        earlier: days.map(() => dayOf(10, 10, 1)),
        series: stackedSeries.rpm,
        domain: yDomainOf(200),
        cursor: createChartCursor<number, number>(),
      }),
      size,
    )

    expect(dotsOf(scene.nodes).map(({ x, y }) => [Math.round(x), y])).toEqual([
      [0, 0],
      [133, 120],
      [400, 0],
    ])
    expect(new Set(scene.points.map(({ markId }) => markId))).toEqual(new Set(['every-day', 'rpm']))
  })

  test('draws views dashed and engaged views solid', () => {
    const scene = sceneOf([dayOf(1, 2), dayOf(2, 3)], 'engagedViews', [0, 3])

    expect(linesOf(scene.nodes).map(({ style }) => style)).toMatchObject([
      { stroke: 'var(--ink-soft)', strokeDasharray: '6 4' },
      { stroke: 'var(--accent)', strokeDasharray: undefined },
    ])
  })
})

describe('the RPM plot', () => {
  // dayOf(engagedViews, views, revenue): an RPM of revenue over engaged views, times 1,000.
  const gapped = [dayOf(10, 10, 2), dayOf(0, 3, 0), dayOf(20, 20, 1)]
  const rpmLines = (nodes: readonly unknown[]) =>
    linesOf(nodes).filter(({ style }) => style?.stroke === 'var(--accent)')

  test('draws one accent line of the daily RPM', () => {
    const scene = sceneOf([dayOf(10, 10, 2), dayOf(20, 20, 1)], 'rpm', yDomainOf(200))

    expect(rpmLines(scene.nodes).map(({ points }) => points)).toEqual([
      [
        [0, 0],
        [size.width, size.height * 0.75],
      ],
    ])
  })

  // creator-analytics#357: $2 of revenue over 10 engaged views, $1 of it from ads and YouTube
  // Premium, an RPM of 100 with the switch on; $1 over 20, all of it, 50.
  test('with the RPM switch on, draws the ads and YouTube Premium RPM', () => {
    const sourcedDays = [
      { ...dayOf(10, 10, 2), estimatedAdRevenue: 0.75, estimatedRedPartnerRevenue: 0.25 },
      { ...dayOf(20, 20, 1), estimatedAdRevenue: 1 },
    ]
    const scene = createChartScene(
      metricPlotDefinitionOf({
        points: pointsOf(sourcedDays),
        series: rpmSeriesOf(true),
        domain: yDomainOf(200),
        cursor: createChartCursor<number, number>(),
      }),
      size,
    )

    expect(rpmLines(scene.nodes).map(({ points }) => points)).toEqual([
      [
        [0, size.height * 0.5],
        [size.width, size.height * 0.75],
      ],
    ])
  })

  test('breaks its line at a day with no RPM, so the line runs in two pieces', () => {
    const scene = sceneOf([...gapped, dayOf(40, 40, 2)], 'rpm', yDomainOf(200))

    // The days sit at a third of the width apart: 0, 133, 267 and 400.
    expect(rpmLines(scene.nodes).map(({ points }) => points.map(([x]) => Math.round(x)))).toEqual([
      [0],
      [267, 400],
    ])
  })

  test('marks a day whose neighbours have no RPM with a dot, as a one-point piece draws no line', () => {
    // RPM 200, none, 50, none, 50: every day with an RPM stands alone, the first and last too.
    const alone = [dayOf(10, 10, 2), dayOf(0, 3, 0), dayOf(20, 20, 1), dayOf(0, 3, 0)]
    const scene = sceneOf([...alone, dayOf(20, 20, 1)], 'rpm', yDomainOf(200))

    expect(dotsOf(scene.nodes)).toEqual([
      { x: 0, y: 0, fill: 'var(--accent)' },
      { x: size.width / 2, y: size.height * 0.75, fill: 'var(--accent)' },
      { x: size.width, y: size.height * 0.75, fill: 'var(--accent)' },
    ])
  })

  test('draws no dot where its line runs, nor on a single day across the width', () => {
    const pieces = sceneOf([...gapped, dayOf(40, 40, 2)], 'rpm', yDomainOf(200))
    const single = sceneOf([dayOf(10, 10, 1)], 'rpm', yDomainOf(200))

    expect(dotsOf(pieces.nodes)).toEqual([{ x: 0, y: 0, fill: 'var(--accent)' }])
    expect(dotsOf(single.nodes)).toEqual([])
  })

  test("leaves a lone day's focus to its line, so the dot adds no point", () => {
    const scene = sceneOf(gapped, 'rpm', yDomainOf(200))

    expect(new Set(scene.points.map(({ markId }) => markId))).toEqual(new Set(['every-day', 'rpm']))
  })

  test('holds a point at every day, a day with no RPM too, so the shared cursor shows its card there', () => {
    const scene = sceneOf(gapped, 'rpm', yDomainOf(200))

    expect([...new Set(scene.points.map(({ xValue }) => xValue))].sort()).toEqual([0, 1, 2])
  })

  test('draws no visible line when no day has an RPM, and still holds a point at every day', () => {
    const scene = sceneOf([dayOf(0, 1, 0), dayOf(0, 2, 0)], 'rpm', yDomainOf(0))

    expect(rpmLines(scene.nodes).flatMap(({ points }) => points)).toEqual([])
    expect([...new Set(scene.points.map(({ xValue }) => xValue))].sort()).toEqual([0, 1])
  })

  test('paints its point at every day without a stroke anyone sees', () => {
    const scene = sceneOf(gapped, 'rpm', yDomainOf(200))
    const unseen = linesOf(scene.nodes).filter(({ style }) => style?.stroke !== 'var(--accent)')

    expect(unseen.length).toBeGreaterThan(0)
    expect(unseen.map(({ style }) => (style as { strokeOpacity?: number }).strokeOpacity)).toEqual(
      unseen.map(() => 0),
    )
  })

  test('draws a single day across the whole width, as every stacked chart does', () => {
    const scene = sceneOf([dayOf(10, 10, 1)], 'rpm', yDomainOf(200))

    const across = rpmLines(scene.nodes).filter(
      ({ points }) => points.at(0)?.[0] === 0 && points.at(-1)?.[0] === size.width,
    )
    expect(across.map(({ points }) => points.map(([, y]) => y))).toEqual([
      [size.height / 2, size.height / 2],
    ])
  })
})

describe('the impressions and CTR plots', () => {
  // A range that starts two days before the history start, so its first two days hold no history.
  const days: ChannelDay[] = [
    dayOf(1, 1),
    dayOf(1, 1),
    { ...dayOf(1, 1), impressions: 100, ctr: 0.1 },
    { ...dayOf(1, 1), impressions: 300, ctr: 0.02 },
  ]

  test.each([
    ['impressions', yDomainOf(300)],
    ['ctr', yDomainOf(0.1)],
  ] as const)('the %s line draws no day before the history start', (card, domain) => {
    const lines = linesOf(sceneOf(days, card, domain).nodes).filter(
      ({ style }) => style?.stroke === 'var(--accent)',
    )

    // The days sit at a third of the width apart: 0, 133, 267 and 400.
    expect(lines.map(({ points }) => points.map(([x]) => Math.round(x)))).toEqual([[267, 400]])
  })
})

describe('a plot with a partial period, under a grouping (stillstats#249)', () => {
  const days = [dayOf(4, 4), dayOf(8, 8), dayOf(8, 8), dayOf(2, 2)]

  /** The engaged views line's pieces: the days each runs through, by place, and its dash. */
  const sceneWith = (partial: boolean[]) =>
    createChartScene(
      metricPlotDefinitionOf({
        points: days.map((day, i) => ({ day, partial: partial[i] === true })),
        series: stackedSeries.engagedViews,
        domain: [0, 8],
        cursor: createChartCursor<number, number>(),
      }),
      size,
    )

  function engagedViewsPieces(partial: boolean[]) {
    const scene = sceneWith(partial)
    // The days sit a third of the width apart: 0, 133, 267 and 400.
    return linesOf(scene.nodes)
      .filter(({ style }) => style?.stroke === 'var(--accent)')
      .map(({ points, style }) => ({
        places: points.map(([x]) => Math.round((x / size.width) * 3)),
        dash: (style as { strokeDasharray?: string } | undefined)?.strokeDasharray,
      }))
  }

  test('dashes the segment into a partial last period and the one out of a partial first, and draws the rest solid', () => {
    expect(engagedViewsPieces([true, false, false, true])).toEqual([
      { places: [1, 2], dash: undefined },
      { places: [0, 1], dash: '2 4' },
      { places: [2, 3], dash: '2 4' },
    ])
  })

  test('holds a point at every period, a partial one too, so the shared cursor shows its card there', () => {
    const scene = sceneWith([true, false, false, true])

    expect([...new Set(scene.points.map(({ xValue }) => xValue))].sort()).toEqual([0, 1, 2, 3])
  })
})

// stillstats#281: the earlier range drawn as a second line, its day k under the chosen range's day
// k. The scene has no stylesheet, so these read the stroke the plot asks for; the browser walk
// checks the line is drawn under the chosen one in Chrome, and Nick checks its look at /app.
describe("the earlier range's line", () => {
  const sceneWithEarlier = (
    days: (VideoDay | ChannelDay)[],
    earlier: (VideoDay | ChannelDay | undefined)[],
    card: keyof typeof stackedSeries,
    domain: [number, number],
    partial: boolean[] = [],
    earlierPartial: boolean[] = partial,
  ) =>
    createChartScene(
      metricPlotDefinitionOf({
        points: days.map((day, i) => ({
          day,
          partial: partial[i] === true,
          earlierPartial: earlierPartial[i] === true,
        })),
        series: stackedSeries[card],
        earlier,
        domain,
        cursor: createChartCursor<number, number>(),
      }),
      size,
    )

  /** The lines in the chart's own colour, in the order the scene paints them. */
  const accentLines = (nodes: readonly unknown[]) =>
    linesOf(nodes).filter(({ style }) => style?.stroke === 'var(--accent)')

  test("the Average viewed series plots each day's percentage, the earlier range's too", () => {
    const day = (averageViewPercentage: number) => ({ ...dayOf(1, 2), averageViewPercentage })
    const scene = sceneWithEarlier(
      [day(0), day(120)],
      [day(160), day(80)],
      'averageViewPercentage',
      yDomainOf(160),
    )
    expect(accentLines(scene.nodes).map((line) => line.points)).toEqual([
      [
        [0, 0],
        [size.width, size.height / 2],
      ],
      [
        [0, size.height],
        [size.width, size.height / 4],
      ],
    ])
  })

  test("draws the earlier range's day k at the chosen range's day k", () => {
    const scene = sceneWithEarlier(
      [dayOf(0, 0), dayOf(5, 5), dayOf(10, 10)],
      [dayOf(10, 10), dayOf(0, 0), dayOf(5, 5)],
      'views',
      [0, 10],
    )

    const [earlierLine] = accentLines(scene.nodes)
    expect(earlierLine?.points).toEqual([
      [0, 0],
      [size.width / 2, size.height],
      [size.width, size.height / 2],
    ])
  })

  test("is drawn first, under the chosen line, in the chart's own colour made quieter", () => {
    const scene = sceneWithEarlier(
      [dayOf(1, 1), dayOf(2, 2)],
      [dayOf(2, 2), dayOf(1, 1)],
      'views',
      [0, 2],
    )

    const [earlierLine, chosenLine] = accentLines(scene.nodes)
    const opacityOf = (line: Polyline | undefined) =>
      (line?.style as { strokeOpacity?: number } | undefined)?.strokeOpacity ?? 1
    expect(chosenLine?.points.map(([, y]) => y)).toEqual([size.height / 2, 0])
    expect(opacityOf(chosenLine)).toBe(1)
    expect(opacityOf(earlierLine)).toBeLessThan(1)
    expect(opacityOf(earlierLine)).toBeGreaterThan(0)
  })

  test('leaves the focus to the chosen line, so the shared cursor names the same point on every plot', () => {
    const scene = sceneWithEarlier(
      [dayOf(1, 1), dayOf(2, 2)],
      [dayOf(2, 2), dayOf(1, 1)],
      'views',
      [0, 2],
    )

    expect([
      accentLines(scene.nodes).length,
      new Set(scene.points.map(({ markId }) => markId)),
    ]).toEqual([2, new Set(['views'])])
  })

  test('draws no earlier point at a day the stored history does not hold', () => {
    const held = (impressions: number): ChannelDay => ({ ...dayOf(1, 1), impressions, ctr: 0.1 })
    const scene = sceneWithEarlier(
      [held(100), held(100), held(100), held(100)],
      [dayOf(1, 1), dayOf(1, 1), held(300), held(200)],
      'impressions',
      yDomainOf(300),
    )

    const [earlierLine] = accentLines(scene.nodes)
    // The days sit at a third of the width apart: 0, 133, 267 and 400.
    expect(earlierLine?.points.map(([x]) => Math.round(x))).toEqual([267, 400])
  })

  test('draws no earlier point past the days the earlier range holds', () => {
    const scene = sceneWithEarlier(
      [dayOf(1, 1), dayOf(1, 1), dayOf(1, 1)],
      [dayOf(2, 2), dayOf(2, 2)],
      'views',
      [0, 2],
    )

    const [earlierLine] = accentLines(scene.nodes)
    expect(earlierLine?.points.map(([x]) => x)).toEqual([0, size.width / 2])
  })

  test('dashes its segment into a partial period, as the chosen line does', () => {
    const scene = sceneWithEarlier(
      [dayOf(1, 1), dayOf(2, 2), dayOf(1, 1)],
      [dayOf(2, 2), dayOf(1, 1), dayOf(2, 2)],
      'views',
      [0, 2],
      [false, false, true],
    )

    const dashed = accentLines(scene.nodes).filter(
      ({ style }) => (style as { strokeDasharray?: string }).strokeDasharray === '2 4',
    )
    // The chosen line's segment into the partial last period, and the earlier line's.
    expect(dashed.map(({ points }) => points.map(([, y]) => y))).toEqual([
      [size.height / 2, 0],
      [0, size.height / 2],
    ])
  })

  // stillstats#534: an earlier range matched by the calendar holds its own partial periods, such
  // as a partial earlier week paired with a whole chosen one.
  test("dashes each line into its own side's partial periods: the earlier line into its partial first period, the chosen line into its partial last", () => {
    const scene = sceneWithEarlier(
      [dayOf(1, 1), dayOf(2, 2), dayOf(1, 1)],
      [dayOf(2, 2), dayOf(1, 1), dayOf(2, 2)],
      'views',
      [0, 2],
      [false, false, true],
      [true, false, false],
    )

    // The days sit half the width apart: 0, 200 and 400.
    const pieces = accentLines(scene.nodes).map(({ points, style }) => ({
      places: points.map(([x]) => Math.round((x / size.width) * 2)),
      dash: (style as { strokeDasharray?: string } | undefined)?.strokeDasharray,
      quiet: (style as { strokeOpacity?: number } | undefined)?.strokeOpacity !== undefined,
    }))
    expect(pieces).toEqual([
      { places: [1, 2], dash: undefined, quiet: true },
      { places: [0, 1], dash: '2 4', quiet: true },
      { places: [0, 1], dash: undefined, quiet: false },
      { places: [1, 2], dash: '2 4', quiet: false },
    ])
  })
  // stillstats#481: the engaged views chart draws its views line again, and the earlier range's
  // engaged views line alone under it, never an earlier views line.
  test("on the engaged views chart, draws the earlier range's engaged views line alone, under both of the chosen range's lines", () => {
    const scene = createChartScene(
      metricPlotDefinitionOf({
        points: pointsOf([dayOf(1, 4), dayOf(2, 4)]),
        series: stackedSeries.engagedViews,
        earlierSeries: engagedViewsEarlierSeries,
        earlier: [dayOf(4, 8), dayOf(0, 8)],
        domain: [0, 4],
        cursor: createChartCursor<number, number>(),
      }),
      size,
    )

    const lines = linesOf(scene.nodes).map(({ points, style }) => ({
      stroke: style?.stroke,
      quiet: ((style as { strokeOpacity?: number } | undefined)?.strokeOpacity ?? 1) < 1,
      ys: points.map(([, y]) => y),
    }))
    expect(lines).toEqual([
      { stroke: 'var(--accent)', quiet: true, ys: [0, size.height] },
      { stroke: 'var(--ink-soft)', quiet: false, ys: [0, 0] },
      { stroke: 'var(--accent)', quiet: false, ys: [(size.height * 3) / 4, size.height / 2] },
    ])
  })
})
