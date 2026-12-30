import type { VideoWindow } from '@creator-analytics/api-types'
import { signedInReadKeptMs } from '../kept.ts'
import type { VideoDaysRead } from '../product-api.ts'
import { hubPeriodIn, hubViewsChartIn } from '../selectors/analytics.ts'
import {
  type ChartPoint,
  type DayPoint,
  lastDayOn,
  linePoints,
  runningPoints,
  scaleTopOf,
  spanSincePublish,
} from './chart-scale.ts'
import { keepHoverRow } from './hover-card.ts'
import { releaseOf } from './more-page-pills.ts'
import type { SurfaceOptions } from './page-watcher.ts'
import { type ChartBox, keyChartLine, renderChartLine } from './render.ts'

/** The days Studio's chart shows in each period of days. */
const lengthOf: Partial<Record<VideoWindow, number>> = {
  last7: 7,
  last28: 28,
  last90: 90,
  last365: 365,
}

type ViewsChart = NonNullable<ReturnType<typeof hubViewsChartIn>>

/** The chart's plot from the grid line at the top of its scale to the one at 0, in the page. */
function boxOf({ plot, top, bottom }: ViewsChart): ChartBox {
  const { left, width } = plot.getBoundingClientRect()
  const [from, to] = [top, bottom].map((line) => {
    const box = line.getBoundingClientRect()
    return (box.top + box.bottom) / 2
  }) as [number, number]
  return { left, width, top: from, height: to - from }
}

/** A line of days, which has a day's engaged views at each point, or one since publish. */
type Line = { points: DayPoint[]; length: number } | { points: ChartPoint[]; length?: undefined }

/**
 * The engaged views line on Studio's Views chart (stillstats#866), one for the tab, behind
 * `release_studio_chart_line`: drawn in an element of the extension's own over the chart, on the
 * chart's own days and scale, with a key beside the figure's words "engaged views". On a period of
 * days, the card Studio opens on a hovered day gets that day's engaged views too. It is an extra to
 * the figure: it never holds the figure up, and anything about the chart that is not as expected, or
 * a read that failed, gives no line and says nothing.
 */
export function viewsChartLine({ ask, locale }: Pick<SurfaceOptions, 'ask' | 'locale'>) {
  const release = releaseOf(() => ask({ type: 'studio-chart-line' }))
  /** The days last asked for: kept while the page stays on them, a failed read for a line's time. */
  let read: { key: string; at: number; answer?: VideoDaysRead } | undefined
  /** The line last worked out, and the labels and days it came from. */
  let worked: { from: string; answer: VideoDaysRead; line: Line | undefined } | undefined
  let up:
    | {
        host: HTMLElement
        figure: Element
        section: Element
        words: string
        drawnFor: string
        stopHoverRow: (() => void) | undefined
      }
    | undefined
  let resized: ResizeObserver | undefined

  function takeDown(): void {
    if (!up) return
    up.host.remove()
    up.stopHoverRow?.()
    keyChartLine(up.figure, false)
    resized?.disconnect()
    up = undefined
  }

  /** The days of the page's video in `window`, asked for when they are not here. */
  function daysOf(
    query: { youtubeChannelId: string; videoId: string; window: VideoWindow; navigation: number },
    passAgain: () => void,
  ): VideoDaysRead | undefined {
    const key = JSON.stringify(query)
    const stale = read?.answer?.state === 'failed' && Date.now() - read.at >= signedInReadKeptMs
    if (read?.key === key && !stale) return read.answer
    const { navigation, ...asked } = query
    const reading: typeof read = { key, at: Date.now() }
    read = reading
    void Promise.resolve()
      .then(() => ask({ type: 'read-video-days', ...asked }))
      .catch((): VideoDaysRead => ({ state: 'failed' }))
      .then((answer) => {
        reading.answer = answer
        reading.at = Date.now()
        if (read === reading) passAgain()
      })
    return undefined
  }

  function lineFor(
    { scaleLabels, dateLabels }: ViewsChart,
    answer: VideoDaysRead,
    { window, language }: { window: VideoWindow; language: string },
  ): Line | undefined {
    const from = JSON.stringify([scaleLabels, dateLabels, window, language])
    if (worked?.from === from && worked.answer === answer) return worked.line
    const line = ((): Line | undefined => {
      const top = scaleTopOf(scaleLabels, language)
      if (answer.state !== 'read' || top === undefined) return undefined
      const now = Date.now()
      const { days, publishedAt } = answer
      const length = lengthOf[window]
      if (length === undefined) {
        const span = spanSincePublish({ labels: dateLabels, publishedAt, now, language })
        const points = span && runningPoints({ days, ...span, top })
        return points && { points }
      }
      const lastDay = lastDayOn({ labels: dateLabels, length, now, language })
      const points = lastDay === undefined ? undefined : linePoints({ days, lastDay, length, top })
      return points && { points, length }
    })()
    worked = { from, answer, line }
    return line
  }

  return {
    takeDown,

    leavePeriod(): void {
      read = undefined
      worked = undefined
      takeDown()
    },

    /** Takes the line down once Studio shows another period or draws the section anew. */
    sweep(): void {
      if (!up) return
      const stands = up.section.isConnected && hubPeriodIn(up.section)?.words === up.words
      if (!stands) takeDown()
    },

    /**
     * Draws the line on the chart of `section`, whose period reads `window`, or keeps the one that
     * stands. `figure` is the shown figure, which gets the line's key. A lifetime `window` is the
     * page's period since publish.
     */
    draw({
      document,
      section,
      figure,
      window,
      passAgain,
      ...video
    }: {
      document: Document
      section: Element
      figure: Element
      youtubeChannelId: string
      videoId: string
      window: VideoWindow
      navigation: number
      passAgain: () => void
    }): void {
      // The flag comes first: while it is off, the chart's labels are not read at all.
      const chart = release.ask(passAgain) === 'off' ? null : hubViewsChartIn(section)
      const words = hubPeriodIn(section)?.words
      if (!chart || words === undefined) {
        takeDown()
        return
      }
      const answer = daysOf({ ...video, window }, passAgain)
      const line =
        answer && lineFor(chart, answer, { window, language: document.documentElement.lang })
      const { width, height } = boxOf(chart)
      if (!line || !(width > 0 && height > 0)) {
        takeDown()
        return
      }
      const { points } = line
      // The key can wrap the words it sits beside and move the chart, so it is up before a measure.
      keyChartLine(figure, true)
      const box = boxOf(chart)
      const drawnFrom = (host: HTMLElement) => {
        const origin = host.getBoundingClientRect()
        const place = [box.left - origin.left, box.top - origin.top, box.width, box.height]
        return JSON.stringify([points, words, ...place.map(Math.round)])
      }
      if (up?.host.isConnected && up.figure === figure && up.drawnFor === drawnFrom(up.host)) return
      takeDown()
      keyChartLine(figure, true)
      const host = renderChartLine({
        document,
        surface: 'analytics',
        holder: chart.holder,
        box,
        points,
      })
      const stopHoverRow =
        line.length === undefined
          ? undefined
          : keepHoverRow({ document, section, chart, locale, line: host, ...line })
      up = { host, figure, section, words, drawnFor: drawnFrom(host), stopHoverRow }
      if (typeof ResizeObserver !== 'undefined') {
        // Studio may move its chart with no change to the page's elements, as a window resize does.
        resized = new ResizeObserver(() => passAgain())
        resized.observe(chart.holder)
      }
    },
  }
}
