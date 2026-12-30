import type { VideoWindow } from '@creator-analytics/api-types'
import {
  dashboardHrefIn,
  hubCardsIn,
  hubPeriodIn,
  hubSectionIn,
  hubViewsNumberRowIn,
  keyMetricCardOf,
  keyMetricHeaderIn,
  viewsNumberRowIn,
} from '../selectors/analytics.ts'
import { viewsChartLine } from './chart-line.ts'
import { withAsciiDigits } from './chart-scale.ts'
import { sendWebAppOpened } from './line-clicks.ts'
import { redrawnFrom, type Surface, type SurfaceOptions } from './page-watcher.ts'
import { type OpenedLink, removeSurface, renderVideoAnalytics } from './render.ts'
import {
  analyticsPeriodOf,
  channelIdOf,
  isVideoAnalytics,
  isVideoAnalyticsHub,
  videoIdOf,
} from './studio-url.ts'
import { surfaceText } from './text.ts'
import { type PlacedHost, videoRowPlacer } from './video-row.ts'

/**
 * The older page's periods by their URL names, as the period menu's test-ids name them, and the
 * API's window for each.
 */
const windows: Record<string, VideoWindow> = {
  week: 'last7',
  '4_weeks': 'last28',
  quarter: 'last90',
  year: 'last365',
  lifetime: 'lifetime',
}

/** The new page's periods by the number of days in their words, and the API's window for each. */
const windowsByDays: Record<string, VideoWindow> = {
  '7': 'last7',
  '28': 'last28',
  '90': 'last90',
  '365': 'last365',
}

/**
 * The API's window for the new page's selected period, or undefined for one it has none for. The
 * page names a period only in Studio's language, so it is known by the one number in its words. The
 * More menu also lists months, which some languages write as a number up to 12 ("7月" is July), so
 * a number that small counts only on a tab.
 */
function hubWindowOf({
  words,
  fromMenu,
}: {
  words: string
  fromMenu: boolean
}): VideoWindow | undefined {
  const [days, ...others] = withAsciiDigits(words).match(/\d+/g) ?? []
  if (days === undefined || others.length > 0 || (fromMenu && Number(days) <= 12)) return undefined
  return windowsByDays[days]
}

/**
 * Whether the selected period is "Since published": the one tab, as against a period from the More
 * menu, with no number in its words. Its chart is a running total, which the days the API answers
 * for a lifetime add up to.
 */
const isSincePublish = ({ words, fromMenu }: { words: string; fromMenu: boolean }): boolean =>
  !fromMenu && !/\p{Nd}/u.test(words)

/** The older page's window, from its URL. */
function windowOfUrl(url: string): VideoWindow | undefined {
  const name = analyticsPeriodOf(url)
  return name !== undefined && Object.hasOwn(windows, name) ? windows[name] : undefined
}

/**
 * The window the figure covers when Studio's period is `window`, and the period said under the
 * figure when it is not Studio's: none for one of Studio's periods the API serves, and "Lifetime"
 * for any other period, or none in the older page's URL, which shows lifetime engaged views.
 */
function periodOf(window: VideoWindow | undefined): {
  window: VideoWindow
  label: string | undefined
} {
  return window ? { window, label: undefined } : { window: 'lifetime', label: surfaceText.lifetime }
}

/**
 * The video's detail screen in the web app, for the Stillstats channel the read matched, in the
 * page's window.
 */
function detailHrefOf({
  origin,
  videoId,
  channelId,
  window,
}: {
  origin: string
  videoId: string
  channelId: string
  window: VideoWindow
}): string {
  const query = new URLSearchParams({ channel: channelId, window })
  return `${origin}/app/videos/${encodeURIComponent(videoId)}?${query}`
}

/**
 * The new page's cards, Views number and selected period, once Studio draws the cards and marks a
 * period.
 */
function hubMetricsIn(document: Document, videoId: string) {
  const section = hubSectionIn(document, videoId)
  const cards = section && hubCardsIn(section)
  const selected = section && hubPeriodIn(section)
  return cards && selected
    ? {
        header: cards,
        card: cards,
        viewsNumberRow: hubViewsNumberRowIn(section),
        period: periodOf(hubWindowOf(selected)),
        /** The section whose chart gets a line, for a period the API has the days of. */
        charted: hubWindowOf(selected) || isSincePublish(selected) ? section : undefined,
      }
    : undefined
}

/** The older page's key metric header and card, Views number and period, once Studio draws them. */
function cardMetricsIn(document: Document, url: string) {
  const header = keyMetricHeaderIn(document)
  const card = header && keyMetricCardOf(header)
  return card
    ? {
        header,
        card,
        viewsNumberRow: viewsNumberRowIn(document),
        period: periodOf(windowOfUrl(url)),
        charted: undefined,
      }
    : undefined
}

/**
 * The page's video, channel and period, and the Studio elements the surface goes by, once Studio
 * draws them: `header`, which holds the placement, `card`, which the line goes before, and the row
 * with Studio's Views number, which the figure goes after.
 */
function keyMetricsIn(document: Document, url: string) {
  const videoId = videoIdOf(url)
  const dashboardHref = dashboardHrefIn(document)
  const youtubeChannelId = dashboardHref ? channelIdOf(new URL(dashboardHref, url).href) : undefined
  if (!videoId || !youtubeChannelId) return undefined
  const metrics = isVideoAnalyticsHub(url)
    ? hubMetricsIn(document, videoId)
    : cardMetricsIn(document, url)
  return metrics && { videoId, youtubeChannelId, ...metrics }
}

/**
 * A video's analytics page, Overview tab, new or older: the video's engaged views over Studio's
 * selected period, in an element of the extension's own inside Studio's Views tile, under Studio's
 * number, and a line of its own directly before Studio's key metric card (the new page's cards),
 * above its tiles and chart, with the day
 * the figure runs through and the link to the video in the web app. The line, a line state's
 * (signed out, not connected, a refusal) as much as a shown answer's, needs only the key metric
 * header and card; the figure needs Studio's Views number too, comes on the pass that finds it,
 * and comes down on the pass that finds it gone, while the line waits for the next read. A pass
 * that misses the header or the card takes both down. A shown answer whose figure has
 * no Views number to go under is not yet found, so a page whose figure never places is reported
 * missing. Studio's card stays as it is.
 */
export function videoAnalyticsPage(options: SurfaceOptions): Surface {
  const { ask, origin } = options
  const placeRow = videoRowPlacer('analytics', options)
  const chartLine = viewsChartLine(options)
  /** The figure last drawn, which the chart's line is keyed beside. */
  let figureHost: HTMLElement | undefined

  return {
    name: 'analytics',
    isOn: isVideoAnalytics,
    watchesText: true,
    found: (document, url) => keyMetricsIn(document, url) !== undefined,
    // The line stands on Studio's chart as it was drawn. A pass may be awaiting a read while the
    // creator picks another period, so the line comes down outside the pass lock.
    sweep: chartLine.sweep,
    async place({ document, url, navigation, current, passAgain }) {
      const found = keyMetricsIn(document, url)
      if (!found) {
        chartLine.takeDown()
        removeSurface(document, 'analytics')
        return 'not-found'
      }
      const { videoId, youtubeChannelId, header, card, viewsNumberRow, period, charted } = found
      if (!charted) chartLine.leavePeriod()
      const { window, label } = period
      // The new page changes period with no navigation, so a read may land after the creator picked
      // another one, or while Studio marks none. A detached header is Studio's redraw, which the
      // placer tells apart itself.
      const stillOnPeriod = () => {
        const now = keyMetricsIn(document, url)?.period
        return now ? now.window === window && now.label === label : !header.isConnected
      }
      const placement = await placeRow({
        document,
        navigation,
        current: () => current() && stillOnPeriod(),
        after: header,
        // A shown answer placed with no Views number is placed again once Studio draws one, so its
        // figure comes; one placed under a number Studio redraws is placed again under the new one;
        // one whose number Studio takes away takes its figure down before it is read again.
        ...(viewsNumberRow ? { standsOn: viewsNumberRow } : {}),
        root: document,
        youtubeChannelId,
        videoId,
        window,
        ...(label === undefined ? {} : { periodLabel: label }),
        render(shown): PlacedHost[] {
          const { figure, line } = renderVideoAnalytics({
            ...shown,
            hub: isVideoAnalyticsHub(url),
          })
          figureHost = figure
          return [
            ...(figure && viewsNumberRow ? [{ host: figure, after: viewsNumberRow }] : []),
            ...(line ? [{ host: line, before: card }] : []),
          ]
        },
        linkOf: (read): OpenedLink | undefined =>
          read.state === 'read'
            ? {
                text: surfaceText.viewInStillstats,
                href: detailHrefOf({ origin, videoId, channelId: read.channelId, window }),
                opened: () => sendWebAppOpened(ask, 'analytics'),
              }
            : undefined,
      })
      const isShown = typeof placement !== 'string' && placement.placement === 'shown'
      if (isShown && charted && figureHost?.isConnected && stillOnPeriod())
        chartLine.draw({
          document,
          section: charted,
          figure: figureHost,
          youtubeChannelId,
          videoId,
          window,
          navigation,
          passAgain,
        })
      else chartLine.takeDown()
      // The figure is the surface's point: a shown answer counts as found only once it is up.
      return isShown && !viewsNumberRow ? redrawnFrom(placement.fromCache, 'not-found') : placement
    },
  }
}
