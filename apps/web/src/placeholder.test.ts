// Limits: these tests render the markup a component first mounts with, through React's server
// renderer, and run no effect and no browser. They show what the live region holds when it is
// established, not what a screen reader then says. Nick hears each loading text with VoiceOver at
// /app. They show which places a placeholder holds, by its shape's class, not any height, so not
// that the page keeps still when the answer lands; the one exception reads app.css's line counts
// for the awaiting paragraph's place, and states its own limits. Nick checks that at /app, the
// charts in running total mode included, with a throttled network.
import { readFileSync } from 'node:fs'
import type { ListedChannel, Preferences, VideoRow } from '@creator-analytics/api-types'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { Audience } from './Audience.tsx'
import { audienceQueryOf, audienceRequestOf } from './audience.ts'
import { fullAudienceRows, rememberAudienceRowsOf } from './audience-rows.ts'
import { LaunchChart } from './LaunchChart.tsx'
import { launchChartText } from './launch-chart.ts'
import { revenueOnlySaved } from './layout-seeds.ts'
import {
  AfterPublishPlaceholder,
  LoadingStatus,
  MetricChartsPlaceholder,
  PlaceholderBarRows,
} from './Placeholder.tsx'
import { PreferencesContext } from './preferences.ts'
import { rememberAwaitingProcessingOf } from './processing.ts'
import { defaultRoute, type Route } from './route.ts'
import { rememberSincePublishOf } from './since-publish.ts'
import { VideoDetail } from './VideoDetail.tsx'
import { listReadOf, rememberListRowsOf, rememberPublishDayTopRowsOf } from './video-list.ts'

test('the loading status mounts empty, so a screen reader announces the text set after it', () => {
  expect(renderToStaticMarkup(createElement(LoadingStatus, { text: 'Loading videos' }))).toMatch(
    /^<p[^>]*\brole="status"[^>]*><\/p>$/,
  )
})

test('the bar rows placeholder holds as many bar rows as it is given, and three when given none (creator-analytics#510)', () => {
  const rowsOf = (markup: string) => markup.match(/class="placeholder-bar-row"/g)?.length ?? 0
  expect(rowsOf(renderToStaticMarkup(createElement(PlaceholderBarRows, { rows: 11 })))).toBe(11)
  expect(rowsOf(renderToStaticMarkup(createElement(PlaceholderBarRows, { rows: 0 })))).toBe(0)
  expect(rowsOf(renderToStaticMarkup(createElement(PlaceholderBarRows)))).toBe(3)
})

/** The charts placeholder's markup on `route`, with `saved` as the saved preferences. */
function chartsPlaceholderOn(
  route: Route,
  saved: Preferences = {},
  toggles = false,
  revenueConsented = true,
  part?: 'charts' | 'table',
  subscribersCard = false,
  grouped = false,
  ownRates = false,
  everyFormatNoteInHeading = false,
): string {
  return renderToStaticMarkup(
    createElement(
      PreferencesContext,
      { value: { saved, save: () => {}, settled: async () => {} } },
      createElement(MetricChartsPlaceholder, {
        route,
        ...(part ? { part } : {}),
        toggles,
        revenueConsented,
        subscribersCard,
        grouped,
        ownRates,
        everyFormatNoteInHeading,
      }),
    ),
  )
}

/** The names the placeholder's heading toggle places hold, hidden, in order (stillstats#291). */
function togglePlacesIn(markup: string): string[] | null {
  const row = /<div class="chart-toggles placeholder-chart-toggles"[^>]*>(.*?)<\/div>/.exec(markup)
  if (!row) return null
  return [
    ...(row[1] ?? '').matchAll(
      /<span class="button button-quiet chart-toggle placeholder-chart-toggle">([^<]*)<\/span>/g,
    ),
  ].map(([, name]) => name ?? '')
}

// With release_chart_toggles on (stillstats#290), the charts placeholder holds the places of the
// charts the saved choice shows, at 10rem then 6rem (app.css, which web.test.ts holds).
describe('the charts placeholder with the chart toggles (stillstats#290)', () => {
  /** Each chart place's parts, by their shapes, in order, and the marker rows' places by index. */
  function placesIn(markup: string) {
    const section = /<div class="([^"]*)"/.exec(markup)?.[1]
    const places = markup
      .split('<div class="metric-chart')
      .slice(1)
      .map((place) =>
        [...place.matchAll(/class="placeholder placeholder-([\w-]+)"/g)]
          .map(([, shape]) => shape)
          .filter((shape) => shape === 'heading' || shape === 'legend' || shape === 'chart'),
      )
    return {
      section,
      places: places.map((shapes) => shapes.slice(0, shapes.indexOf('chart') + 1)),
      markerRows: (markup.match(/placeholder-upload-markers/g) ?? []).length,
      stackedOnly: markup.includes('placeholder-stacked-only'),
    }
  }

  // The summary's engaged views chart lands with its views line and legend with the toggles on
  // (stillstats#481), so its place holds the legend's.
  test('nothing saved holds one chart place, with the legend, and the marker row under the axis', () => {
    const markup = chartsPlaceholderOn(defaultRoute, {}, true)

    expect(placesIn(markup)).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      places: [['heading', 'legend', 'chart']],
      markerRows: 1,
      stackedOnly: false,
    })
    expect(markup.indexOf('placeholder-axis')).toBeLessThan(
      markup.indexOf('placeholder-upload-markers'),
    )
  })

  test('a saved choice of engaged views, revenue and CTR holds three, the legend in the first, and a marker row under the first', () => {
    const markup = chartsPlaceholderOn(
      defaultRoute,
      { chartChoice: ['engagedViews', 'revenue', 'ctr'] },
      true,
    )

    expect(placesIn(markup)).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      places: [
        ['heading', 'legend', 'chart'],
        ['heading', 'chart'],
        ['heading', 'chart'],
      ],
      markerRows: 2,
      stackedOnly: false,
    })
    const mirror = markup.indexOf('placeholder-upload-markers')
    const charts = [...markup.matchAll(/class="metric-chart"/g)].map(({ index }) => index)
    expect(mirror).toBeGreaterThan(charts[0] ?? Number.POSITIVE_INFINITY)
    expect(mirror).toBeLessThan(charts[1] ?? -1)
  })

  test('a saved choice of engaged views and views holds two places, the legend in the first, and a marker row under the first (stillstats#293, stillstats#481)', () => {
    expect(
      placesIn(chartsPlaceholderOn(defaultRoute, { chartChoice: ['engagedViews', 'views'] }, true)),
    ).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      places: [
        ['heading', 'legend', 'chart'],
        ['heading', 'chart'],
      ],
      markerRows: 2,
      stackedOnly: false,
    })
  })

  // stillstats#334: the marker row sits under the first chart shown, whatever chart that is.
  test('Revenue only holds one chart place with no legend, and the marker row under the axis', () => {
    const markup = chartsPlaceholderOn(defaultRoute, revenueOnlySaved, true)

    expect(placesIn(markup)).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      places: [['heading', 'chart']],
      markerRows: 1,
      stackedOnly: false,
    })
    expect(markup.indexOf('placeholder-axis')).toBeLessThan(
      markup.indexOf('placeholder-upload-markers'),
    )
  })

  // stillstats#333: without revenue consent no chart and no numbers table column can draw in
  // Revenue only, so the landed charts render nothing, and the placeholder holds nothing either.
  test('Revenue only without revenue consent holds nothing, in either part, as nothing lands, where the flag off holds the toolbar, one chart, the axis, the note and the table', () => {
    for (const part of [undefined, 'charts', 'table'] as const) {
      expect(chartsPlaceholderOn(defaultRoute, revenueOnlySaved, true, false, part)).toBe('')
    }

    const shapesOf = (markup: string) =>
      [...markup.matchAll(/class="placeholder placeholder-([\w-]+)"/g)].map(([, shape]) => shape)
    expect(shapesOf(chartsPlaceholderOn(defaultRoute, revenueOnlySaved, false, false))).toEqual([
      'toolbar',
      'heading',
      'chart',
      'axis',
      'note',
      'table',
    ])
  })
})

// stillstats#291: the placeholder holds the places of the charts card's heading toggles, one per
// chart the page expects to draw, and the empty state's line for the saved empty set.
describe("the charts placeholder's heading toggles and empty state (stillstats#291)", () => {
  test('nothing saved, in Everything, holds a toggle place for each of the nine charts in the fixed order, before the toolbar, and one chart place', () => {
    const markup = chartsPlaceholderOn(defaultRoute, {}, true)

    expect(togglePlacesIn(markup)).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
      'Views',
      'Subscribers gained',
      'Average view duration',
      'Impressions',
      'Impressions click-through rate',
    ])
    expect(markup).toMatch(
      /<div class="chart-toggles placeholder-chart-toggles" aria-hidden="true">/,
    )
    expect(markup.indexOf('placeholder-chart-toggles')).toBeLessThan(
      markup.indexOf('placeholder-toolbar'),
    )
    expect(markup.match(/class="metric-chart"/g)).toHaveLength(1)
    expect(markup).not.toContain('placeholder-charts-empty')
    // With the flag off, neither the row nor the empty line, whatever is saved.
    expect(togglePlacesIn(chartsPlaceholderOn(defaultRoute, {}, false))).toBe(null)
    expect(chartsPlaceholderOn(defaultRoute, { chartChoice: [] }, false)).not.toContain(
      'charts-empty',
    )
  })

  test('without revenue consent, holds no revenue or RPM toggle place, and in Revenue only no toggle row, as no chart is expected', () => {
    expect(togglePlacesIn(chartsPlaceholderOn(defaultRoute, {}, true, false))).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Views',
      'Subscribers gained',
      'Average view duration',
      'Impressions',
      'Impressions click-through rate',
    ])
    expect(togglePlacesIn(chartsPlaceholderOn(defaultRoute, revenueOnlySaved, true, false))).toBe(
      null,
    )
  })

  test('the saved empty set holds the toggle places, the toolbar, the empty line and the note, and no chart, axis or marker row', () => {
    const markup = chartsPlaceholderOn(defaultRoute, { chartChoice: [] }, true)
    const shapes = [...markup.matchAll(/class="placeholder placeholder-([\w-]+)"/g)].map(
      ([, shape]) => shape,
    )

    expect(togglePlacesIn(markup)).toHaveLength(9)
    expect(shapes).toEqual(['toolbar', 'charts-empty', 'note', 'table'])
    expect(markup).not.toContain('class="metric-chart"')
  })

  // stillstats#294: the net subscribers chart lands only with the Subscribers card in the layout,
  // and with a format chosen under its note that it counts every format.
  test('with the Subscribers card in the layout, holds the net subscribers toggle place last, and a saved net chart its place, with a note place under a format', () => {
    const saved: Preferences = { chartChoice: ['subscribers'] }
    const all = chartsPlaceholderOn(defaultRoute, { ...saved }, true, true, 'charts', true)
    const short = chartsPlaceholderOn(
      { ...defaultRoute, format: 'short' },
      { ...saved },
      true,
      true,
      'charts',
      true,
    )
    /** The shapes from the first chart place's heading to the axis, the chart places'. */
    const chartShapesOf = (markup: string) => {
      const shapes = [...markup.matchAll(/class="placeholder placeholder-([\w-]+)"/g)].map(
        ([, shape]) => shape,
      )
      return shapes.slice(shapes.indexOf('heading'), shapes.indexOf('axis'))
    }

    expect(togglePlacesIn(all)?.at(-1)).toBe('Net subscribers')
    expect(chartShapesOf(all)).toEqual(['heading', 'chart'])
    expect(chartShapesOf(short)).toEqual(['heading', 'net-every-format-note', 'chart'])
    // Without the card, the saved net chart holds the default's place, engaged views with its
    // legend (stillstats#481), and no toggle place.
    const without = chartsPlaceholderOn(defaultRoute, { ...saved }, true, true, 'charts')
    expect(togglePlacesIn(without)).not.toContain('Net subscribers')
    expect(chartShapesOf(without)).toEqual(['heading', 'legend', 'chart'])
  })

  // stillstats#482: with release_summary_rhythm on, the note that the net subscribers chart counts
  // every format is in its heading's toggletip, so with a format chosen its place holds no note.
  test('with the every-format note in the heading, a saved net chart holds its heading and chart places alone under a format', () => {
    const shapesOf = (inHeading: boolean) => {
      const markup = chartsPlaceholderOn(
        { ...defaultRoute, format: 'short' },
        { chartChoice: ['subscribers'] },
        true,
        true,
        'charts',
        true,
        false,
        false,
        inHeading,
      )
      const shapes = [...markup.matchAll(/class="placeholder placeholder-([\w-]+)"/g)].map(
        ([, shape]) => shape,
      )
      return shapes.slice(shapes.indexOf('heading'), shapes.indexOf('axis'))
    }

    expect(shapesOf(true)).toEqual(['heading', 'chart'])
    expect(shapesOf(false)).toEqual(['heading', 'net-every-format-note', 'chart'])
  })
})

// stillstats#357: with both the toggles and the grouping on, the toolbar's place is the landed
// toolbar's markup, each name hidden, wherever the range is expected to offer more than Day.
describe("the charts placeholder's toolbar under the grouping (stillstats#357)", () => {
  /** The toolbar place's modes, label and segments, by their hidden names, or null without one. */
  function toolbarPlaceIn(markup: string) {
    const start = markup.indexOf(
      '<div class="metric-charts-toolbar placeholder-metric-charts-toolbar" aria-hidden="true">',
    )
    if (start === -1) return null
    // Up to the next shape's place, the first chart's heading or the empty state's line.
    const place = markup.slice(start, markup.indexOf('<div class="placeholder ', start))
    const modes = /<span class="metric-charts-modes">(.*?)<\/span><div/.exec(place)?.[1] ?? ''
    const control = place.slice(place.indexOf('<div', 1))
    return {
      modes: [...modes.matchAll(/<span class="button button-quiet">([^<]*)<\/span>/g)].map(
        ([, name]) => name,
      ),
      label: /<span data-slot="segmented-control-label"[^>]*>([^<]*)<\/span>/.exec(control)?.[1],
      segments: [
        ...control.matchAll(/<span data-slot="radio-group-item"[^>]*>([^<]*)<\/span>/g),
      ].map(([, name]) => name),
      radios: /role="radio|<input/.test(place),
    }
  }
  const shapesOf = (markup: string) =>
    [...markup.matchAll(/class="placeholder placeholder-([\w-]+)"/g)].map(([, shape]) => shape)

  test('over 28 days, holds the modes and the "Group by" control with Day and Week, hidden, in place of the plain toolbar', () => {
    const markup = chartsPlaceholderOn(
      { ...defaultRoute, window: 'last28' },
      {},
      true,
      true,
      'charts',
      false,
      true,
    )

    expect(toolbarPlaceIn(markup)).toEqual({
      modes: ['Daily', 'Running total'],
      label: 'Group by',
      segments: ['Day', 'Week'],
      radios: false,
    })
    expect(shapesOf(markup)).not.toContain('toolbar')
  })

  test('with the grouping off, holds no grouping place with the toggles on or off, and with the toggles off and the grouping on, holds the "Group by" place the stack lands (stillstats#391)', () => {
    const route = { ...defaultRoute, window: 'last28' } as const
    for (const toggles of [true, false]) {
      expect(toolbarPlaceIn(chartsPlaceholderOn(route, {}, toggles, true, 'charts'))).toBeNull()
    }

    expect(
      toolbarPlaceIn(chartsPlaceholderOn(route, {}, false, true, 'charts', false, true, true)),
    ).toEqual({
      modes: ['Daily', 'Running total'],
      label: 'Group by',
      segments: ['Day', 'Week'],
      radios: false,
    })
  })

  test('over 365 days, holds the four segments, and over 7 days, which offer Day alone, the plain toolbar', () => {
    const placeOver = (window: 'last7' | 'last365') =>
      chartsPlaceholderOn({ ...defaultRoute, window }, {}, true, true, 'charts', false, true)

    expect(toolbarPlaceIn(placeOver('last365'))?.segments).toEqual([
      'Day',
      'Week',
      'Month',
      'Quarter',
    ])
    expect(toolbarPlaceIn(placeOver('last7'))).toBeNull()
    expect(shapesOf(placeOver('last7'))).toContain('toolbar')
  })

  test('the saved empty set holds the same toolbar place as the charts', () => {
    const markup = chartsPlaceholderOn(
      { ...defaultRoute, window: 'last28' },
      { chartChoice: [] },
      true,
      true,
      'charts',
      false,
      true,
    )

    expect(toolbarPlaceIn(markup)?.segments).toEqual(['Day', 'Week'])
    expect(shapesOf(markup)).toEqual(['charts-empty', 'note'])
  })
})

// stillstats#336: the landed numbers table holds a row per period of the grouping in force, so its
// place does too. Over the last 28 days, five weeks: the heading row, five body rows and the total.
test("the numbers table's place holds a row per period of the grouping in force, with the chart toggles or without, and a row per day with the grouping off", () => {
  const rowsOn = (route: Route, saved: Preferences, toggles: boolean, grouped: boolean) =>
    /class="placeholder placeholder-table" style="--rows:(\d+)"/.exec(
      chartsPlaceholderOn(route, saved, toggles, true, 'table', false, grouped),
    )?.[1]
  const week = { ...defaultRoute, window: 'last28', chartGrouping: 'week' } as const
  const last28 = { ...defaultRoute, window: 'last28' } as const

  expect([
    rowsOn(week, {}, true, true),
    rowsOn(week, {}, false, true),
    // A saved Quarter the window cannot hold gives way to Week, its largest grouping.
    rowsOn(last28, { chartGrouping: 'quarter' }, true, true),
    rowsOn(week, {}, true, false),
  ]).toEqual(['7', '7', '7', '12'])
})

test('the charts placeholder holds the running total note in running total mode alone', () => {
  const note = 'placeholder-total-note'
  expect(chartsPlaceholderOn({ ...defaultRoute, chart: 'aggregate' })).toContain(note)
  expect(chartsPlaceholderOn({ ...defaultRoute, chart: 'daily' })).not.toContain(note)
  // With no mode in the address, the saved one, as the charts take it.
  expect(chartsPlaceholderOn(defaultRoute, { chartMode: 'aggregate' })).toContain(note)
})

test("the charts placeholder holds the numbers table's place at the same height in both modes, since the table stays daily", () => {
  const tableOn = (markup: string) =>
    /class="placeholder placeholder-table" style="--rows:(\d+)"/.exec(markup)?.[1]
  const daily = tableOn(chartsPlaceholderOn({ ...defaultRoute, chart: 'daily' }))

  expect(daily).toBeDefined()
  expect(tableOn(chartsPlaceholderOn({ ...defaultRoute, chart: 'aggregate' }))).toBe(daily)
})

test("below the stacked charts the charts placeholder holds the engaged views legend only when that card's chart is the one shown", () => {
  const legendOn = (markup: string) =>
    /class="placeholder placeholder-legend[^"]*"/.exec(markup)?.[0]
  const always = 'class="placeholder placeholder-legend"'
  const stackedOnly = 'class="placeholder placeholder-legend placeholder-stacked-only"'

  expect(legendOn(chartsPlaceholderOn(defaultRoute))).toBe(always)
  expect(legendOn(chartsPlaceholderOn({ ...defaultRoute, chartChoice: ['engagedViews'] }))).toBe(
    always,
  )
  expect(legendOn(chartsPlaceholderOn({ ...defaultRoute, chartChoice: ['watchTime'] }))).toBe(
    stackedOnly,
  )
  expect(legendOn(chartsPlaceholderOn(defaultRoute, { chartCard: 'watchTime' }))).toBe(stackedOnly)
  expect(legendOn(chartsPlaceholderOn(defaultRoute, { chartChoice: ['watchTime', 'rpm'] }))).toBe(
    stackedOnly,
  )
  expect(legendOn(chartsPlaceholderOn({ ...defaultRoute, chartChoice: ['revenue'] }))).toBe(
    stackedOnly,
  )
})

test("the charts placeholder holds the revenue sources button's place once a revenue sources choice is saved, shown or hidden, and none with nothing saved", () => {
  const button = 'placeholder-button'
  expect(chartsPlaceholderOn(defaultRoute, { revenueSources: true })).toContain(button)
  expect(chartsPlaceholderOn(defaultRoute, { revenueSources: false })).toContain(button)
  expect(chartsPlaceholderOn(defaultRoute)).not.toContain(button)
})

test("the charts placeholder holds the other sources note's place under the numbers table once a revenue sources choice is saved, shown or hidden, and none with nothing saved (creator-analytics#509)", () => {
  const note = 'placeholder-other-sources-note'
  for (const revenueSources of [true, false]) {
    const markup = chartsPlaceholderOn(defaultRoute, { revenueSources })
    expect(markup).toContain(note)
    expect(markup.indexOf('placeholder-table')).toBeLessThan(markup.indexOf(note))
  }
  expect(chartsPlaceholderOn(defaultRoute)).not.toContain(note)
})

test("with the other sources note in its heading's toggletip, the charts placeholder holds no place for it under the numbers table, a revenue sources choice saved or not (stillstats#383)", () => {
  for (const saved of [{ revenueSources: true }, { revenueSources: false }, {}]) {
    const markup = markupWith(
      saved,
      createElement(MetricChartsPlaceholder, {
        route: defaultRoute,
        part: 'table',
        otherNoteInHeading: true,
      }),
    )
    expect(markup).toContain('placeholder-table')
    expect(markup).not.toContain('placeholder-other-sources-note')
  }
})

/** `element`'s markup under `saved` as the saved preferences. */
function markupWith(saved: Preferences, element: ReactElement): string {
  return renderToStaticMarkup(
    createElement(
      PreferencesContext,
      { value: { saved, save: () => {}, settled: async () => {} } },
      element,
    ),
  )
}

/**
 * The placeholder of the summary's place in a window after publish, on `route`, for `channel`,
 * by default no channel yet, so with no earlier answer.
 */
function afterPublishPlaceholderOn(
  route: Route,
  saved: Preferences = {},
  channel: ListedChannel | null = null,
): string {
  return markupWith(saved, createElement(AfterPublishPlaceholder, { route, channel }))
}

/** A list row with `engagedViewsByDay` as its processed days, none when empty. */
function launchRow(id: string, engagedViewsByDay: number[]): VideoRow {
  return {
    id,
    title: `Upload ${id}`,
    thumbnailUrl: null,
    thumbnails: [],
    durationSeconds: null,
    publishedAt: '2026-09-01T15:00:00Z',
    scheduled: false,
    privacy: 'public',
    format: 'video',
    engagedViews: 0,
    views: 0,
    subscribersGained: 0,
    estimatedMinutesWatched: 0,
    awaitingProcessing: false,
    engagedViewsByDay,
  }
}

/** A page of `size` rows, each processed when `processed`, else none of them. */
function pageOf(size: number, processed: boolean): VideoRow[] {
  return Array.from({ length: size }, (_, index) =>
    launchRow(`video${index + 1}`, processed ? [index + 1, index + 2] : []),
  )
}

/** The loaded launch chart's markup for `videos` on `route`, with `saved` as the saved preferences. */
function launchChartOn(route: Route, videos: VideoRow[], saved: Preferences = {}): string {
  return markupWith(
    saved,
    createElement(LaunchChart, {
      videos,
      window: 'first28',
      route,
      navigate: () => {},
      markedVideoId: null,
      markedBy: null,
      onMark: () => {},
      note: 'YouTube has processed data up to Sep 30.',
    }),
  )
}

/** React's markup of `text`, as it escapes it. */
function htmlOf(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll("'", '&#x27;').replaceAll('"', '&quot;')
}

const placeholderParts: Record<string, string> = {
  toolbar: 'toolbar',
  heading: 'heading',
  chart: 'plot',
  axis: 'axis',
  'first-rows-note': 'first-rows note',
  'launch-total-note': 'total note',
  'total-note': 'total note',
  note: 'note',
}

/**
 * The parts of a launch chart's markup, or of its placeholder's, in order, each named by its role
 * on the page, so the two compare: the mode buttons' toolbar, the heading, the plot, the axis, each
 * note under it by its text, and a bare sentence. A placeholder names each by its shape's class.
 */
function launchPartsOf(markup: string): string[] {
  const pattern =
    /class="placeholder placeholder-([a-z-]+)"|<fieldset class="metric-charts-modes"|<h2>|class="chart"|class="metric-charts-axis"|<p class="note">([^<]*)<\/p>|<p>/g
  return [...markup.matchAll(pattern)].map(([part, shape, note]) => {
    if (shape !== undefined) return placeholderParts[shape] ?? `placeholder ${shape}`
    if (note !== undefined) {
      if (note === htmlOf(launchChartText.firstRowsNote)) return 'first-rows note'
      if (note === htmlOf(launchChartText.runningTotalNote)) return 'total note'
      return 'note'
    }
    if (part.startsWith('<fieldset')) return 'toolbar'
    if (part === '<h2>') return 'heading'
    if (part === 'class="chart"') return 'plot'
    if (part === 'class="metric-charts-axis"') return 'axis'
    return 'text'
  })
}

// Limits: these compare the parts the placeholder and the loaded chart hold, in order, not their
// heights. With no earlier answer for the page, as here, the page size predicts the first-10 note,
// so a page of 10 rows or fewer at page size 25 or 50 holds a place that never fills, an accepted
// mis-prediction (creator-analytics#314) left only for a page the list has not answered on this
// page load (creator-analytics#325). Nick checks the page keeps still at /app with a throttled
// network.
test.each([
  { size: 10, chart: 'daily' },
  { size: 25, chart: 'daily' },
  { size: 50, chart: 'daily' },
  { size: 10, chart: 'aggregate' },
  { size: 25, chart: 'aggregate' },
  { size: 50, chart: 'aggregate' },
] as const)(
  "the launch chart placeholder holds the loaded chart's parts in order at page size $size, $chart",
  ({ size, chart }) => {
    const route: Route = { ...defaultRoute, window: 'first28', chart, pageSize: size }
    const placeholder = launchPartsOf(afterPublishPlaceholderOn(route))

    expect(placeholder).toEqual(launchPartsOf(launchChartOn(route, pageOf(size, true))))
    expect(placeholder).toContain('plot')
  },
)

test("the launch chart placeholder holds the first-10 note's place at the saved page size when the address names none", () => {
  const route: Route = { ...defaultRoute, window: 'first28', chart: 'daily' }
  const saved: Preferences = { pageSize: 25 }
  const placeholder = launchPartsOf(afterPublishPlaceholderOn(route, saved))

  expect(placeholder).toEqual(launchPartsOf(launchChartOn(route, pageOf(25, true), saved)))
  expect(placeholder).toContain('first-rows note')
})

// The rows memo lives as long as the test file, as it does the page, so each case names its own
// channel. The list remembers each answer under the query it read, which `listReadOf` builds.
describe('the launch chart placeholder after the list answered the same page (creator-analytics#325)', () => {
  /** A channel `id` without revenue consent. */
  function channelOf(id: string): ListedChannel {
    return {
      id,
      youtubeChannelId: 'UC1',
      title: 'A channel',
      handle: null,
      revenueConsentedAt: null,
    }
  }
  /** Remembers that the list's read of `route` for `channel` answered `rows` rows. */
  function answered(channel: ListedChannel, route: Route, rows: number) {
    rememberListRowsOf(channel.id, listReadOf(route, channel, {}).query, rows)
  }

  test.each([
    { size: 25, rows: 7, chart: 'daily', firstRowsNote: false },
    { size: 25, rows: 7, chart: 'aggregate', firstRowsNote: false },
    { size: 50, rows: 10, chart: 'daily', firstRowsNote: false },
    { size: 25, rows: 25, chart: 'daily', firstRowsNote: true },
    { size: 50, rows: 11, chart: 'aggregate', firstRowsNote: true },
  ] as const)(
    "after an answer of $rows rows at page size $size, $chart, it holds the loaded chart's parts for $rows rows",
    ({ size, rows, chart, firstRowsNote }) => {
      const channel = channelOf(`c-answered-${size}-${rows}-${chart}`)
      const route: Route = { ...defaultRoute, window: 'first28', chart, page: 3, pageSize: size }
      answered(channel, route, rows)
      const placeholder = launchPartsOf(afterPublishPlaceholderOn(route, {}, channel))

      expect(placeholder).toEqual(launchPartsOf(launchChartOn(route, pageOf(rows, true))))
      expect(placeholder.includes('first-rows note')).toBe(firstRowsNote)
    },
  )

  test("an answer for another page of the channel leaves this page's placeholder to the page size", () => {
    const channel = channelOf('c-answered-other-page')
    const route: Route = {
      ...defaultRoute,
      window: 'first28',
      chart: 'daily',
      page: 3,
      pageSize: 25,
    }
    answered(channel, { ...route, page: 2 }, 7)

    expect(launchPartsOf(afterPublishPlaceholderOn(route, {}, channel))).toContain(
      'first-rows note',
    )
  })
})

// The accepted jump of the shape, which the PR for creator-analytics#314 names: when no row on the
// page is processed, the empty answer keeps the heading and the delay note in their order, and the
// toolbar, plot and axis places drop for its sentence, so what follows moves up. At page size 25 or
// 50 the first-10 note's place drops too, as creator-analytics#311 rules that note out under the
// empty state while the placeholder still predicts it from the page size. In running total mode the
// total note's place drops too, as the empty answer draws no running total and so holds no note on
// it.
test.each([
  { size: 10, chart: 'daily' },
  { size: 25, chart: 'daily' },
  { size: 10, chart: 'aggregate' },
  { size: 25, chart: 'aggregate' },
] as const)(
  "the launch chart's empty answer at page size $size, $chart drops the placeholder's toolbar, plot, axis, first-10 note and total note for its sentence and keeps the delay note, the accepted jump",
  ({ size, chart }) => {
    const route: Route = { ...defaultRoute, window: 'first28', chart, pageSize: size }
    const empty = launchPartsOf(launchChartOn(route, pageOf(size, false)))
    const placeholder = launchPartsOf(afterPublishPlaceholderOn(route))

    const firstRows = size > 10 ? ['first-rows note'] : []
    const total = chart === 'aggregate' ? ['total note'] : []
    expect(empty).toEqual(['heading', 'text', 'note'])
    expect(placeholder).toEqual([
      'toolbar',
      'heading',
      'plot',
      'axis',
      ...firstRows,
      ...total,
      'note',
    ])
  },
)

test("the launch chart placeholder holds the delay note's place last, under the axis and the running total note", () => {
  const daily = afterPublishPlaceholderOn({ ...defaultRoute, window: 'first28', chart: 'daily' })
  const total = afterPublishPlaceholderOn({
    ...defaultRoute,
    window: 'first28',
    chart: 'aggregate',
  })

  expect(daily.match(/placeholder-note/g)).toHaveLength(1)
  expect(daily.indexOf('placeholder-note')).toBeGreaterThan(daily.indexOf('placeholder-axis'))
  expect(total.indexOf('placeholder-note')).toBeGreaterThan(
    total.indexOf('placeholder-launch-total-note'),
  )
})

test("the launch chart placeholder in running total mode holds its own note's place, not the summary's (creator-analytics#324)", () => {
  const markup = afterPublishPlaceholderOn({
    ...defaultRoute,
    window: 'first28',
    chart: 'aggregate',
  })

  expect(markup).toContain('placeholder-launch-total-note')
  expect(markup).not.toContain('placeholder-total-note')
})

test("the publish day top placeholder holds the delay note's place under its bars", () => {
  const markup = afterPublishPlaceholderOn({ ...defaultRoute, window: 'first1' })

  expect(markup.match(/placeholder-note/g)).toHaveLength(1)
  expect(markup.indexOf('placeholder-note')).toBeGreaterThan(markup.lastIndexOf('placeholder-bar'))
})

describe("the publish day top placeholder's bars (creator-analytics#510)", () => {
  const first1: Route = { ...defaultRoute, window: 'first1' }
  const barRowsOf = (markup: string) => markup.match(/class="placeholder-bar-row"/g)?.length ?? 0
  /** A channel `id` without revenue consent. */
  const channelOf = (id: string): ListedChannel => ({
    id,
    youtubeChannelId: 'UC1',
    title: 'A channel',
    handle: null,
    revenueConsentedAt: null,
  })

  test('on a first read, and with no channel yet, it holds the most the top holds: 10 bars', () => {
    expect(barRowsOf(afterPublishPlaceholderOn(first1, {}, channelOf('pd-first')))).toBe(10)
    expect(barRowsOf(afterPublishPlaceholderOn(first1))).toBe(10)
  })

  test('after the same read answered 4 videos it holds 4, and an answer for another read leaves it at 10', () => {
    const channel = channelOf('pd-four')
    rememberPublishDayTopRowsOf(channel.id, listReadOf(first1, channel, {}).query, 4)
    expect(barRowsOf(afterPublishPlaceholderOn(first1, {}, channel))).toBe(4)
    expect(barRowsOf(afterPublishPlaceholderOn({ ...first1, format: 'short' }, {}, channel))).toBe(
      10,
    )
  })

  test("after the same read answered no video it holds the empty text's place in place of the bars, then the delay note's place", () => {
    const channel = channelOf('pd-empty')
    rememberPublishDayTopRowsOf(channel.id, listReadOf(first1, channel, {}).query, 0)
    const markup = afterPublishPlaceholderOn(first1, {}, channel)
    expect(barRowsOf(markup)).toBe(0)
    expect(markup.match(/placeholder-publish-day-empty-text/g)).toHaveLength(1)
    expect(markup.indexOf('placeholder-publish-day-empty-text')).toBeLessThan(
      markup.indexOf('placeholder-note'),
    )
  })
})

test("the video detail placeholder holds the delay note's place under the charts' axis, above their numbers table", () => {
  const markup = renderToStaticMarkup(
    createElement(
      PreferencesContext,
      { value: { saved: {}, save: () => {}, settled: async () => {} } },
      createElement(VideoDetail, {
        channel: null,
        video: 'dQw4w9WgXcQ',
        route: { ...defaultRoute, chart: 'daily' },
        navigate: () => {},
        onGiveRevenueConsent: () => {},
      }),
    ),
  )
  const note = markup.indexOf('placeholder-note')
  expect(note).toBeGreaterThan(markup.indexOf('placeholder-axis'))
  expect(note).toBeLessThan(markup.indexOf('placeholder-table'))
})

test('with the summary rhythm on, the video detail placeholder holds no place for the other sources note under its numbers table, as none lands there, where with it off it does, the revenue sources shown or hidden (stillstats#413)', () => {
  const note = 'placeholder-other-sources-note'
  for (const saved of [{ revenueSources: true }, { revenueSources: false }]) {
    const rhythmOn = detailPlaceholderOf('dQw4w9WgXcQ', defaultRoute, saved, true)

    expect(detailPlaceholderOf('dQw4w9WgXcQ', defaultRoute, saved)).toContain(note)
    expect(rhythmOn).toContain('placeholder-table')
    expect(rhythmOn).not.toContain(note)
  }
})

/**
 * The video detail placeholder's markup for `video` on `route`, before its answer, under `saved` as
 * the saved preferences and with `release_summary_rhythm` on or off.
 */
function detailPlaceholderOf(
  video: string,
  route: Route = defaultRoute,
  saved: Preferences = {},
  summaryRhythm = false,
): string {
  return markupWith(
    saved,
    createElement(VideoDetail, {
      channel: null,
      video,
      route,
      navigate: () => {},
      onGiveRevenueConsent: () => {},
      summaryRhythm,
    }),
  )
}

// stillstats#391: with release_chart_grouping on, "Show numbers as" lands only where a chart shown
// would change between the modes, so the placeholder holds its place, and the running total note's,
// exactly where it lands, from the saved choice before the numbers do.
describe('the charts placeholder\'s "Show numbers as" place (stillstats#391)', () => {
  /** The modes' places, by their hidden names, and the "Group by" segments' places. */
  function toolbarOf(markup: string) {
    const toolbar =
      /<div class="metric-charts-toolbar placeholder-metric-charts-toolbar"[^>]*>(.*?)<\/div><div class="placeholder /.exec(
        markup,
      )?.[1]
    return {
      modes: [
        ...(
          /<span class="metric-charts-modes">(.*?)<\/span><div/.exec(toolbar ?? '')?.[1] ?? ''
        ).matchAll(/<span class="button button-quiet">([^<]*)<\/span>/g),
      ].map(([, name]) => name),
      segments: [
        ...(toolbar ?? '').matchAll(/<span data-slot="radio-group-item"[^>]*>([^<]*)<\/span>/g),
      ].map(([, name]) => name),
    }
  }
  /** Each place's classes past `placeholder`, such as "toolbar placeholder-stacked-only". */
  const placesOf = (markup: string) =>
    [...markup.matchAll(/class="placeholder placeholder-([\w -]+)"/g)].map(([, place]) => place)
  const last28 = { ...defaultRoute, window: 'last28' } as const
  const last7 = { ...defaultRoute, window: 'last7' } as const
  /** The charts part's placeholder with the toggles and the grouping on. */
  const toggledOn = (route: Route, saved: Preferences) =>
    chartsPlaceholderOn(route, saved, true, true, 'charts', false, true, true)

  test('with only charts that keep their own line chosen, holds no modes place beside "Group by", and no running total note in that mode, where with the flag off it holds both over them, as they land', () => {
    const rates = toggledOn(last28, { chartChoice: ['rpm', 'ctr'], chartMode: 'aggregate' })
    const sums = toggledOn(last28, { chartChoice: ['watchTime', 'rpm'], chartMode: 'aggregate' })
    const flagOff = chartsPlaceholderOn(
      last28,
      { chartChoice: ['rpm', 'ctr'], chartMode: 'aggregate' },
      true,
      true,
      'charts',
      false,
      false,
      false,
    )

    expect(toolbarOf(rates)).toEqual({ modes: [], segments: ['Day', 'Week'] })
    expect(placesOf(rates)).not.toContain('total-note')
    expect(toolbarOf(sums)).toEqual({
      modes: ['Daily', 'Running total'],
      segments: ['Day', 'Week'],
    })
    expect(placesOf(sums)).toContain('total-note')
    expect(placesOf(flagOff)[0]).toBe('toolbar')
    expect(placesOf(flagOff)).toContain('total-note')
  })

  test('with no grouping beside it, holds no toolbar place at all, for a rate alone or the saved empty set', () => {
    const rate = toggledOn(last7, { chartChoice: ['averageViewDuration'] })
    const empty = toggledOn(last7, { chartChoice: [] })

    expect(placesOf(rate)).toEqual(['heading', 'chart', 'axis', 'upload-markers', 'note'])
    expect(placesOf(empty)).toEqual(['charts-empty', 'note'])
  })

  test('with the toggles off, holds the modes place and the running total note on a screen that stacks the charts alone, when the card chose a rate', () => {
    const rate = chartsPlaceholderOn(
      last7,
      { chartCard: 'rpm', chartMode: 'aggregate' },
      false,
      true,
      'charts',
      false,
      true,
      true,
    )
    const sum = chartsPlaceholderOn(
      last7,
      { chartCard: 'revenue', chartMode: 'aggregate' },
      false,
      true,
      'charts',
      false,
      true,
      true,
    )

    expect(placesOf(rate)).toContain('toolbar placeholder-stacked-only')
    expect(placesOf(rate)).toContain('total-note placeholder-stacked-only')
    expect(placesOf(sum)).toContain('toolbar')
    expect(placesOf(sum)).toContain('total-note')
  })

  test('with the toggles off under a grouping, holds the modes beside "Group by" on a screen that stacks the charts alone, when the card chose a rate', () => {
    const rate = chartsPlaceholderOn(
      last28,
      { chartCard: 'rpm' },
      false,
      true,
      'charts',
      false,
      true,
      true,
    )
    const sum = chartsPlaceholderOn(
      last28,
      { chartCard: 'revenue' },
      false,
      true,
      'charts',
      false,
      true,
      true,
    )

    expect(rate).toContain('class="metric-charts-modes placeholder-stacked-only"')
    expect(
      [...rate.matchAll(/<span data-slot="radio-group-item"[^>]*>([^<]*)<\/span>/g)].map(
        ([, name]) => name,
      ),
    ).toEqual(['Day', 'Week'])
    expect(sum).toContain('class="metric-charts-modes"')
  })
})

// With release_chart_toggles on (stillstats#292), the detail's charts placeholder holds the places
// of the chosen charts the screen draws (`detailCharts`), and no upload marker row, as the detail
// draws none.
describe("the video detail's charts placeholder with the chart toggles (stillstats#292)", () => {
  /** A channel with revenue consent, or without it. */
  const channelOf = (consented: boolean): ListedChannel => ({
    id: 'c-toggles',
    youtubeChannelId: 'UC1',
    title: 'A channel',
    handle: null,
    revenueConsentedAt: consented ? '2026-10-01T00:00:00.000Z' : null,
  })

  /** The detail placeholder's markup, with the chart toggles on, and `ownRates` with `release_chart_grouping`. */
  function detailOf(saved: Preferences, channel: ListedChannel, ownRates = false): string {
    return renderToStaticMarkup(
      createElement(
        PreferencesContext,
        { value: { saved, save: () => {}, settled: async () => {} } },
        createElement(VideoDetail, {
          channel,
          video: 'dQw4w9WgXcQ',
          route: defaultRoute,
          navigate: () => {},
          onGiveRevenueConsent: () => {},
          chartToggles: true,
          ownRates,
        }),
      ),
    )
  }

  /** The detail placeholder's charts section, from its tag to the numbers table's place. */
  function chartsSectionOf(saved: Preferences, channel: ListedChannel, ownRates = false): string {
    const markup = detailOf(saved, channel, ownRates)
    const start = markup.indexOf('<div class="video-detail-section metric-charts')
    return markup.slice(start, markup.indexOf('placeholder-table', start))
  }

  function placesIn(section: string) {
    return {
      section: /<div class="([^"]*)"/.exec(section)?.[1],
      charts: (section.match(/class="metric-chart"/g) ?? []).length,
      legends: (section.match(/placeholder-legend/g) ?? []).length,
      markerRows: (section.match(/placeholder-upload-markers/g) ?? []).length,
      stackedOnly: section.includes('placeholder-stacked-only'),
    }
  }

  test('nothing saved holds one chart place with the legend and no marker row', () => {
    expect(placesIn(chartsSectionOf({}, channelOf(true)))).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      charts: 1,
      legends: 1,
      markerRows: 0,
      stackedOnly: false,
    })
  })

  test('a saved choice of watch hours, revenue and impressions holds two places on a channel with revenue consent, no legend and no marker row', () => {
    const saved: Preferences = { chartChoice: ['watchTime', 'revenue', 'impressions'] }

    expect(placesIn(chartsSectionOf(saved, channelOf(true)))).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      charts: 2,
      legends: 0,
      markerRows: 0,
      stackedOnly: false,
    })
  })

  test('holds a toggle place for each of its four charts with revenue consent, and two without (stillstats#291)', () => {
    expect(togglePlacesIn(chartsSectionOf({}, channelOf(true)))).toEqual([
      'Engaged views and views',
      'Watch hours',
      'Estimated revenue',
      'RPM',
    ])
    expect(togglePlacesIn(chartsSectionOf({}, channelOf(false)))).toEqual([
      'Engaged views and views',
      'Watch hours',
    ])
  })

  // stillstats#391: "Show numbers as" lands on the detail screen only beside a chart it changes.
  test('with release_chart_grouping on, the RPM chart alone holds no modes place, and beside the revenue chart it does', () => {
    const rate = chartsSectionOf({ chartChoice: ['rpm'] }, channelOf(true), true)
    const sum = chartsSectionOf({ chartChoice: ['revenue', 'rpm'] }, channelOf(true), true)
    const flagOff = chartsSectionOf({ chartChoice: ['rpm'] }, channelOf(true))

    expect(rate).not.toContain('placeholder-toolbar')
    expect(sum).toContain('placeholder-toolbar')
    expect(flagOff).toContain('placeholder-toolbar')
  })

  test('the saved empty set holds the empty line in place of the charts (stillstats#291)', () => {
    const section = chartsSectionOf({ chartChoice: [] }, channelOf(true))

    expect(placesIn(section).charts).toBe(0)
    expect(section).toContain('placeholder-charts-empty')
    expect(section).not.toContain('placeholder-axis')
  })

  test('Revenue only holds the revenue chart place with revenue consent, and no charts section without it, as none lands (stillstats#333)', () => {
    expect(placesIn(chartsSectionOf(revenueOnlySaved, channelOf(true))).charts).toBe(1)
    expect(detailOf(revenueOnlySaved, channelOf(false))).not.toContain('metric-charts')
  })

  test('the same saved choice holds watch hours alone without revenue consent', () => {
    const saved: Preferences = { chartChoice: ['watchTime', 'revenue', 'impressions'] }

    expect(placesIn(chartsSectionOf(saved, channelOf(false)))).toEqual({
      section: 'video-detail-section metric-charts metric-charts-toggled',
      charts: 1,
      legends: 0,
      markerRows: 0,
      stackedOnly: false,
    })
  })
})

test("the video detail placeholder holds the since publish table's place in its own shape, not the numbers table's, every row for a video the page knows nothing of", () => {
  const markup = detailPlaceholderOf('dQw4w9WgXcQ')
  expect(markup.match(/placeholder-table\b/g)).toHaveLength(1)
  expect(markup).toMatch(/class="placeholder placeholder-since-publish-table" style="--rows:7"/)
})

test('the video detail placeholder holds only the since publish rows a video the page has an answer for will show', () => {
  // Three processed days old: the heading row, the publish day and lifetime.
  rememberSincePublishOf([{ id: 'youngVideo1', publishedAt: '2026-10-01T15:00:00Z' }], '2026-10-03')

  expect(detailPlaceholderOf('youngVideo1')).toMatch(
    /class="placeholder placeholder-since-publish-table" style="--rows:3"/,
  )
})

// The answer draws a revenue card, or a message card for a revenue refusal, only when it carries
// revenue, which the API leaves out for a video with no publish day and for a window with no day of
// the video's. Where cards sit two to a row, a third card's place takes a second row that two cards
// do not fill, so the row would shrink when the answer lands (creator-analytics#439).
describe("the video detail placeholder's cards (creator-analytics#439)", () => {
  /** The card places the detail placeholder holds for `video` on `route`. */
  function cardPlacesOf(video: string, route: Route = defaultRoute): number {
    return detailPlaceholderOf(video, route).match(/placeholder-card\b/g)?.length ?? 0
  }

  test('it holds two card places for a video the page knows has no publish day, as its answer carries no revenue', () => {
    rememberSincePublishOf([{ id: 'noPublishDay1', publishedAt: null }], '2026-10-03')
    rememberAwaitingProcessingOf([{ id: 'noPublishDay1', awaitingProcessing: false }])

    expect(cardPlacesOf('noPublishDay1')).toBe(2)
  })

  test("it holds two card places for a custom range that ends before the video's publish day, as the range has no day of the video's", () => {
    rememberSincePublishOf(
      [{ id: 'publishedLater1', publishedAt: '2026-09-10T15:00:00Z' }],
      '2026-10-03',
    )
    rememberAwaitingProcessingOf([{ id: 'publishedLater1', awaitingProcessing: false }])
    const route: Route = {
      ...defaultRoute,
      window: 'custom',
      range: { from: '2026-08-01', to: '2026-09-09' },
    }

    expect(cardPlacesOf('publishedLater1', route)).toBe(2)
  })

  test('it holds three card places for a published video in the default window, and for a video the page knows nothing of', () => {
    rememberSincePublishOf(
      [{ id: 'publishedVideo1', publishedAt: '2026-09-10T15:00:00Z' }],
      '2026-10-03',
    )
    rememberAwaitingProcessingOf([{ id: 'publishedVideo1', awaitingProcessing: false }])

    expect(cardPlacesOf('publishedVideo1')).toBe(3)
    expect(cardPlacesOf('unknownVideo2')).toBe(3)
  })
})

test("the video detail placeholder holds traffic sources and the subscriber split in the breakdowns grid, in that order, with retention's place outside it and no countries (creator-analytics#192)", () => {
  const markup = detailPlaceholderOf('dQw4w9WgXcQ')
  const gridStart = markup.indexOf('<div class="video-detail-breakdowns">')
  const grid = markup.slice(gridStart)
  // The grid ends where the placeholders do, so each part after a section's tag is that section.
  const sections = grid.split('<div class="video-detail-section">').slice(1)

  expect(gridStart).toBeGreaterThan(-1)
  // Retention's place: its two charts, before the grid.
  expect(markup.lastIndexOf('placeholder-chart')).toBeLessThan(gridStart)
  expect(sections).toHaveLength(2)
  expect(sections.map((inner) => inner.match(/placeholder-bar-row/g)?.length ?? 0)).toEqual([3, 0])
  expect(grid).not.toContain('placeholder-note')
})

// "Subscribers and non-subscribers (engaged views)" wraps to two lines in a breakdowns column
// narrower than 372.91px, measured in Chrome by the repro script; "Traffic sources (engaged views)"
// and every other section heading on the page take one line from 320px to 2560px, so they keep the
// one-line heading's place (creator-analytics#512).
test("the video detail placeholder holds the subscriber split's heading place in a shape of its own, first in its breakdowns column, and every other section heading's place as one line (creator-analytics#512)", () => {
  const markup = detailPlaceholderOf('dQw4w9WgXcQ')
  const gridStart = markup.indexOf('<div class="video-detail-breakdowns">')
  const columns = markup.slice(gridStart).split('<div class="video-detail-section">').slice(1)
  const firstPlace = (inner: string) => /class="placeholder ([^"\s]+)"/.exec(inner)?.[1]
  // Every heading's place before the grid, the head's title's among them, which holds the h1's
  // lines through its own rule.
  const before = [...markup.slice(0, gridStart).matchAll(/placeholder-[a-z-]*heading\b/g)]

  expect(columns.map(firstPlace)).toEqual([
    'placeholder-heading',
    'placeholder-video-subscribers-heading',
  ])
  expect(before.length).toBeGreaterThan(0)
  expect(new Set(before.map(([shape]) => shape))).toEqual(new Set(['placeholder-heading']))
  expect(markup).not.toContain('placeholder-traffic-sources-heading')
  expect(markup).not.toMatch(/placeholder-subscribers-heading/)
})

/**
 * The places the Audience screen's placeholder holds while the answer for `format` of `channelId`,
 * by default one no test remembers an answer of, is read, one list
 * per section in the screen's order, each place named by its shape's class. A bar row's place is one
 * entry, since its line and bar are its own. The placeholder is one busy container packed into
 * the landed screen's columns (creator-analytics#350, #711), and each section's place sits in a
 * card of its own, as each section does; a card's own classes are its look, not a place, so they
 * stay out of the list. With `summaryRhythm`, the screen as `release_summary_rhythm` draws it.
 */
function audiencePlacesOn(
  format: Route['format'],
  channelId = 'c-1',
  summaryRhythm = false,
): string[][] {
  const markup = renderToStaticMarkup(
    createElement(Audience, {
      channelId,
      route: audienceRouteOf(format),
      navigate: () => {},
      bounds: null,
      onBounds: () => {},
      summaryRhythm,
    }),
  )
  // Before any layout the cards render in one column in DOM order (Audience.tsx), as SSR markup
  // has none.
  const busy = '<div class="audience-grid" aria-busy="true"><div class="audience-column">'
  const busyStart = markup.indexOf(busy)
  expect(busyStart).toBeGreaterThan(-1)
  // The placeholder ends the screen's markup, so each part after a card's tag is that card, and
  // the column holds nothing but the cards.
  const [beforeCards, ...cards] = markup
    .slice(busyStart + busy.length)
    .split('<div data-slot="card"')
  expect(beforeCards).toBe('')
  return cards
    .map((card) => {
      const section = '<div class="video-detail-section">'
      const inner = card.replace(/^[^>]*>/, '')
      expect(inner.startsWith(section)).toBe(true)
      return inner.slice(section.length)
    })
    .map((section) =>
      [
        ...section
          .replaceAll(
            /<div class="placeholder-bar-row">(?:<div[^>]*><\/div>)*<\/div>/g,
            '<div class="placeholder-bar-row"></div>',
          )
          .matchAll(/class="([^"]+)"/g),
      ].map(([, classes]) => classes?.split(' ').at(-1) ?? ''),
    )
}

/** The Audience route of `format`, in the last 28 days. */
function audienceRouteOf(format: Route['format']): Route {
  return { ...defaultRoute, audience: true, format }
}

/** `count` bar rows' places, as `audiencePlacesOn` names them. */
const barRows = (count: number) => Array<string>(count).fill('placeholder-bar-row')

test("the Audience screen's placeholder, while its answer is read, holds every section's place in the screen's order, each in that section's shape and in a card of its own in the screen's columns", () => {
  // On a first read each section holds the most bars it draws (creator-analytics#510).
  expect(audiencePlacesOn('all')).toEqual([
    ['placeholder-countries-heading', ...barRows(11), 'placeholder-countries-note'],
    ['placeholder-us-states-heading', ...barRows(11), 'placeholder-us-states-note'],
    ['placeholder-cities-heading', ...barRows(11), 'placeholder-cities-note'],
    ['placeholder-age-heading', ...barRows(7)],
    ['placeholder-gender-heading', ...barRows(3), 'placeholder-gender-note'],
    ['placeholder-devices-heading', ...barRows(8)],
    ['placeholder-operating-systems-heading', ...barRows(11)],
    [
      'placeholder-subscribers-heading',
      'figures',
      'placeholder-figure',
      'placeholder-figure',
      'placeholder-bar',
    ],
  ])
})

test("the Audience screen's placeholder holds the US states' and the cities' every format note places, after their own notes, only when the route chooses a format", () => {
  for (const format of ['short', 'video', 'live'] as const) {
    const [, usStates, cities, ...rest] = audiencePlacesOn(format)
    expect(usStates?.slice(-2)).toEqual([
      'placeholder-us-states-note',
      'placeholder-every-format-note',
    ])
    expect(cities?.slice(-2)).toEqual(['placeholder-cities-note', 'placeholder-every-format-note'])
    expect(rest.flat()).not.toContain('placeholder-every-format-note')
  }
  expect(audiencePlacesOn('all').flat()).not.toContain('placeholder-every-format-note')
})

// stillstats#482: with release_summary_rhythm on, the US states' and the cities' notes are in their
// headings' toggletips, so their places hold no note, under every format or a chosen one, and the
// countries' and the gender notes keep theirs.
test("with the summary rhythm on, the Audience screen's placeholder holds no note place for the US states or the cities", () => {
  for (const format of ['all', 'short'] as const) {
    expect(audiencePlacesOn(format, 'c-1', true).slice(0, 5)).toEqual([
      ['placeholder-countries-heading', ...barRows(11), 'placeholder-countries-note'],
      ['placeholder-us-states-heading', ...barRows(11)],
      ['placeholder-cities-heading', ...barRows(11)],
      ['placeholder-age-heading', ...barRows(7)],
      ['placeholder-gender-heading', ...barRows(3), 'placeholder-gender-note'],
    ])
  }
})

describe("the Audience screen's placeholder after the same read answered (creator-analytics#510)", () => {
  const answered = {
    ...fullAudienceRows,
    countries: 4,
    usStates: 2,
    ageGroups: 6,
    genders: 0,
    devices: 1,
  }
  /** Remembers `answered` for the read of `format` of `channelId`, as the screen does. */
  function remember(channelId: string, format: Route['format']) {
    const query = audienceQueryOf(audienceRequestOf(audienceRouteOf(format))).toString()
    rememberAudienceRowsOf(channelId, query, answered)
  }

  test("holds the bars each section answered, and for an empty section the heading's and the empty text's places alone", () => {
    remember('aud-same', 'short')
    expect(audiencePlacesOn('short', 'aud-same').slice(0, 7)).toEqual([
      ['placeholder-countries-heading', ...barRows(4), 'placeholder-countries-note'],
      [
        'placeholder-us-states-heading',
        ...barRows(2),
        'placeholder-us-states-note',
        'placeholder-every-format-note',
      ],
      [
        'placeholder-cities-heading',
        ...barRows(11),
        'placeholder-cities-note',
        'placeholder-every-format-note',
      ],
      ['placeholder-age-heading', ...barRows(6)],
      ['placeholder-gender-heading', 'placeholder-audience-empty-text'],
      ['placeholder-devices-heading', ...barRows(1)],
      ['placeholder-operating-systems-heading', ...barRows(11)],
    ])
  })

  test("an answer for another read, or another channel's, leaves the full sizes", () => {
    remember('aud-other', 'short')
    const full = audiencePlacesOn('all', 'c-1')
    expect(audiencePlacesOn('all', 'aud-other')).toEqual(full)
    expect(
      audiencePlacesOn('short', 'aud-unread').map(
        (places) => places.filter((place) => place === 'placeholder-bar-row').length,
      ),
    ).toEqual([11, 11, 11, 7, 3, 8, 11, 0])
  })
})

/** The places of the sections a processed video's answer fills, which an awaiting one does not. */
const sectionPlaces = [
  'placeholder-card',
  'placeholder-figure',
  'placeholder-chart',
  'placeholder-axis',
  'placeholder-since-publish-table',
  'video-detail-breakdowns',
]

test("the video detail placeholder for a video the page knows Google has not processed holds only the awaiting answer's paragraph and note, under the head's place", () => {
  rememberAwaitingProcessingOf([{ id: 'awaitingVideo1', awaitingProcessing: true }])
  const markup = detailPlaceholderOf('awaitingVideo1')

  expect(markup).toContain('<div class="placeholders" aria-busy="true">')
  expect(markup.match(/placeholder-not-processed\b/g)).toHaveLength(1)
  expect(markup.match(/placeholder-note\b/g)).toHaveLength(1)
  expect(markup.indexOf('placeholder-not-processed')).toBeLessThan(
    markup.indexOf('placeholder-note'),
  )
  // The head's place, since no list row heads the screen.
  expect(markup).toContain('placeholder-thumbnail')
  for (const place of sectionPlaces) expect(markup).not.toContain(place)
})

test('the video detail placeholder holds every section for a video the page knows nothing of, or knows Google has processed', () => {
  rememberAwaitingProcessingOf([{ id: 'processedVideo1', awaitingProcessing: false }])

  for (const video of ['unknownVideo1', 'processedVideo1']) {
    const markup = detailPlaceholderOf(video)
    expect(markup).not.toContain('placeholder-not-processed')
    for (const place of sectionPlaces) expect(markup).toContain(place)
  }
})

/**
 * The lines `notProcessedText` wraps to in the signed-in screen `width` px wide, the container
 * app.css's rules for its place query. Measured in headless Chrome with Switzer and the built
 * stylesheet on 2026-11-06, with no scrollbar taking width, at every window width from 320px to
 * 2560px beside the open sidebar, the collapsed one and none, a screen from 280px to 2432px wide
 * (docs/reviews/creator-analytics-268/repro/collapsed-sidebar-placeholders.sh). From the 44rem
 * reading width the paragraph stops widening, so it keeps two lines (creator-analytics issues 166,
 * 326 and 477).
 */
function notProcessedLinesAt(width: number): number {
  if (width >= 413) return 2
  if (width >= 283) return 3
  return 4
}

const appCss = readFileSync(new URL('./app.css', import.meta.url), 'utf8')

/** The lines app.css gives the paragraph's place in a screen `width` px wide, its rules in order. */
function notProcessedPlaceLinesAt(width: number): number {
  const base = appCss.match(/^\.placeholder-not-processed \{\s*--lines: (\d+);/m)
  let lines = Number(base?.[1])
  const queries =
    /@container signed-in-screen \(min-width: ([\d.]+)rem\) \{\s*\.placeholder-not-processed \{\s*--lines: (\d+);/g
  for (const [, rem, count] of appCss.matchAll(queries)) {
    if (Number(rem) * 16 <= width) lines = Number(count)
  }
  return lines
}

// Limits: this reads app.css's rules for the place against widths measured once in Chrome. It runs
// no browser, so a change to the text, the font or the reading width needs the widths measured
// again with the repro script, and Nick's walk on a just-uploaded video at /app checks the page
// keeps still.
test("the place of the awaiting answer's paragraph holds as many lines as the paragraph wraps to, at every width the screen takes from a 320px window to a 2560px one", () => {
  const widths = Array.from({ length: 2432 - 280 + 1 }, (_, i) => 280 + i)
  const mismatched = widths.filter((w) => notProcessedPlaceLinesAt(w) !== notProcessedLinesAt(w))
  expect(mismatched).toEqual([])
})

/**
 * The lines an empty section's text wraps to in the box `width` px wide that its place's rules
 * query: "YouTube has no numbers for this window." in an Audience card's content box, and "YouTube
 * has not processed a publish day for any video yet." in the signed-in screen. Measured in headless
 * Chrome with Switzer and the built stylesheet on 2026-11-08, with no scrollbar taking width, at
 * every window width from 320px to 2560px beside the open sidebar and the collapsed one, a card's
 * content box from 238px to 549.56px and a screen from 280px to 2432px
 * (docs/reviews/creator-analytics-268/repro/collapsed-sidebar-placeholders.sh). The Audience text
 * takes 2 lines up to 315.5px and 1 from 315.63px, the publish day text 2 up to 447px and 1 from
 * 448px (creator-analytics#510).
 */
const emptyTexts = [
  {
    shape: 'audience-empty-text',
    container: 'audience-card',
    from: 238,
    to: 550,
    oneLineFrom: 315.63,
  },
  {
    shape: 'publish-day-empty-text',
    container: 'signed-in-screen',
    from: 280,
    to: 2432,
    oneLineFrom: 448,
  },
]

/** The lines app.css gives `shape`'s place in a `container` `width` px wide, its rules in order. */
function placeLinesAt(shape: string, container: string, width: number): number {
  const base = appCss.match(new RegExp(`^\\.placeholder-${shape} \\{\\s*--lines: (\\d+);`, 'm'))
  let lines = Number(base?.[1])
  const queries = new RegExp(
    `@container ${container} \\(min-width: ([\\d.]+)rem\\) \\{\\s*\\.placeholder-${shape} \\{\\s*--lines: (\\d+);`,
    'g',
  )
  for (const [, rem, count] of appCss.matchAll(queries)) {
    if (Number(rem) * 16 <= width) lines = Number(count)
  }
  return lines
}

// Limits: as the awaiting paragraph's test above, this reads app.css's rules against widths
// measured once in Chrome; a change to either text or the font needs them measured again.
test.each(emptyTexts)(
  "the place of an empty section's text, $shape, holds as many lines as the text wraps to at every width its box takes",
  ({ shape, container, from, to, oneLineFrom }) => {
    const widths = Array.from({ length: (to - from) * 4 + 1 }, (_, i) => from + i / 4)
    const mismatched = widths.filter(
      (w) => placeLinesAt(shape, container, w) !== (w >= oneLineFrom ? 1 : 2),
    )
    expect(mismatched).toEqual([])
  },
)
