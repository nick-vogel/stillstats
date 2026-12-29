import {
  hashtagGridIn,
  hashtagTilesIn,
  historyListIn,
  homeFeedIn,
  playlistRowsIn,
  playlistRowViewCountIn,
  playlistVideosIn,
  searchResultsIn,
  searchTilesIn,
  searchVideoHrefIn,
  searchViewCountIn,
  subscriptionsFeedIn,
  watchSidebarIn,
} from '../selectors/feed.ts'
import { metadataRowOf, videoHrefIn, videoTilesIn, viewCountIn } from '../selectors/lockup.ts'
import { shortsHrefIn, shortsTilesIn, shortsViewCountIn } from '../selectors/shorts.ts'
import { type MorePagePills, morePagePills } from './more-page-pills.ts'
import {
  cutFrom,
  redrawnFrom,
  type Surface,
  type SurfaceOptions,
  shownFrom,
} from './page-watcher.ts'
import { noPills, type PublicPageReads, pillPlacer, publicPageReads } from './public-pages.ts'
import type { PillLayout, PillSeparator } from './render.ts'
import { videoIdOfLink } from './youtube-url.ts'

/**
 * The feed's pages: the home feed, search results, the watch page, for its sidebar, a playlist page,
 * a hashtag page, the subscriptions feed and the history page.
 */
type FeedPage =
  | '/'
  | '/results'
  | '/watch'
  | '/playlist'
  | '/hashtag'
  | '/feed/subscriptions'
  | '/feed/history'

/** A hashtag page on its tab of videos. Its Shorts tab, `/hashtag/<tag>/shorts`, is not one. */
const hashtagPath = /^\/hashtag\/[^/]+\/?$/

/** The feed's page `url` shows, or undefined for any other page on www.youtube.com and off it. */
function feedPageOf(url: string): FeedPage | undefined {
  const page = new URL(url)
  if (page.origin !== 'https://www.youtube.com') return undefined
  const { pathname } = page
  if (hashtagPath.test(pathname)) return '/hashtag'
  return pathname === '/' ||
    pathname === '/results' ||
    pathname === '/watch' ||
    pathname === '/playlist' ||
    pathname === '/feed/subscriptions' ||
    pathname === '/feed/history'
    ? pathname
    : undefined
}

/**
 * How the feed reads one kind of tile: the tiles, and each one's video link and view count; what of
 * a tile its pills follow, given the view count; the separator they open with, which YouTube's line
 * there takes before its next item; and how their host sits there. `unreleased` tiles show a pill
 * only while `morePagePills` says so.
 */
interface FeedTiles {
  tilesIn(container: Element): Element[]
  hrefIn(tile: Element): string | null
  viewCountIn(tile: Element): Element | null
  pillAfter(viewCount: Element): Element | null
  separator: PillSeparator
  layout: PillLayout
  unreleased?: true
}

/** One page of the feed: where its tiles are, and each kind of them there. */
interface FeedPageTiles {
  container(document: Document): Element | null
  kinds: readonly FeedTiles[]
}

/** Whether every tile of `page` is unreleased: the feed is off there but while they are released. */
const isUnreleased = (page: FeedPageTiles) => page.kinds.every(({ unreleased }) => unreleased)

const lockups: FeedTiles = {
  tilesIn: videoTilesIn,
  hrefIn: videoHrefIn,
  viewCountIn,
  pillAfter: (viewCount) => viewCount,
  separator: 'space',
  layout: 'inline',
}

/** A search result, and a hashtag page's tile, which has the same link and metadata line. */
const searchResults: FeedTiles = {
  tilesIn: searchTilesIn,
  hrefIn: searchVideoHrefIn,
  viewCountIn: searchViewCountIn,
  pillAfter: (viewCount) => viewCount,
  separator: 'dot',
  layout: 'inline',
}

/** A row of a playlist page, in the layout YouTube drew in a signed-in browser. */
const playlistRows: FeedTiles = {
  tilesIn: playlistRowsIn,
  hrefIn: searchVideoHrefIn,
  viewCountIn: playlistRowViewCountIn,
  pillAfter: (viewCount) => viewCount,
  separator: 'dot',
  layout: 'inline',
  unreleased: true,
}

/**
 * The Shorts of a Shorts shelf, drawn as a channel's Shorts tab draws them, with the view count on a
 * line of its own. They name no channel.
 */
const shelfShorts: FeedTiles = {
  tilesIn: shortsTilesIn,
  hrefIn: shortsHrefIn,
  viewCountIn: shortsViewCountIn,
  pillAfter: (viewCount) => viewCount,
  separator: 'none',
  layout: 'inline',
  unreleased: true,
}

const tilesOf: Record<FeedPage, FeedPageTiles> = {
  '/': { container: homeFeedIn, kinds: [lockups, shelfShorts] },
  // The sidebar's tiles are narrow, and a pill inline after the view count broke onto two lines
  // there and cut the date off, so the pill is a row of its own under the view count's row, as one
  // more of YouTube's rows, with no separator (creator-analytics#627's hand check).
  '/watch': {
    container: watchSidebarIn,
    kinds: [{ ...lockups, pillAfter: metadataRowOf, separator: 'none', layout: 'row' }],
  },
  '/results': {
    container: searchResultsIn,
    kinds: [searchResults, shelfShorts],
  },
  '/playlist': {
    container: playlistVideosIn,
    kinds: [{ ...lockups, unreleased: true }, playlistRows],
  },
  // The Shorts of these two pages are left out: stillstats#761 is their videos.
  '/feed/subscriptions': {
    container: subscriptionsFeedIn,
    kinds: [{ ...lockups, unreleased: true }],
  },
  '/feed/history': { container: historyListIn, kinds: [{ ...lockups, unreleased: true }] },
  '/hashtag': {
    container: hashtagGridIn,
    kinds: [{ ...searchResults, tilesIn: hashtagTilesIn, unreleased: true }],
  },
}

/** A page the feed drew, by its URL and the navigation the pass placed for. */
interface DrawnPage {
  url: string
  navigation: number
}

/** A tile a pass can match, as it read it. */
interface Matched {
  kind: FeedTiles
  tile: Element
  videoId: string
  viewCount: Element
  after: Element
}

const videoIdIn = (kind: FeedTiles, tile: Element): string | undefined => {
  const href = kind.hrefIn(tile)
  return href ? videoIdOfLink(href) : undefined
}

/** The feed's pills anywhere in `document`. */
const feedPillsIn = (document: Document) => [
  ...document.querySelectorAll('[data-stillstats-surface="feed"]'),
]

/**
 * The home feed, search results, a playlist's and a hashtag's page, the subscriptions feed, the
 * history page and the watch page's sidebar on youtube.com: the engaged views pill after YouTube's
 * view count, in the sidebar on a row of its own under the view count's row, on each tile whose
 * video is among the creator's uploads (`publicPageReads`). No tile id leaves the browser (ADR
 * 0016), and no channel link decides anything, so a sidebar tile, which carries none, gets its pill
 * too. A Short in a Shorts shelf of the home feed or the search results gets one while the pill's
 * new places are released (`morePagePills`); a playlist's and a hashtag's page, the subscriptions
 * feed and the history page have the feed at all only while they are. The other tiles never wait
 * for that answer, and a page's figure that did is timed from the pass that had it. While an old
 * answer is asked for again, the pills it drew on this page stand and no new one is drawn on it.
 * Tiles YouTube adds as the creator scrolls are matched against the same read. A feed with none of
 * the creator's videos is `placed`, so `extension_surface_missing` keeps meaning its container is
 * not there. YouTube keeps the pages it showed before in the document, the sidebar among them, so
 * the feed's pills stand only in the container of the page the URL shows. The feed never shows a
 * line.
 */
export function feed(
  options: SurfaceOptions,
  reads: PublicPageReads = publicPageReads(options),
  released: MorePagePills = morePagePills(options),
): Surface {
  const placer = pillPlacer('feed')
  /** The last page whose unreleased tiles a pass placed on an answer that stood. */
  let drawnOn: DrawnPage | undefined
  /**
   * The same for a pass ahead of WXT's report, held until the URL leaves the page: that navigation
   * may never be reported, and the next one reported then takes its number.
   */
  let drawnAhead: DrawnPage | undefined

  /**
   * The feed's page `url` shows, or undefined off them and on one not released. While an old answer
   * is asked for again, a page it opened stays on, and one the creator moves to waits.
   */
  const pageOf = (url: string): FeedPageTiles | undefined => {
    const name = feedPageOf(url)
    const page = name && tilesOf[name]
    if (!page || !isUnreleased(page)) return page
    const release = released.state()
    const opened = drawnOn?.url === url || drawnAhead?.url === url
    return release === 'on' || (release === 'refreshing' && opened) ? page : undefined
  }

  /** Takes every feed pill down that is not on one of `kept`. */
  const takeDownAllBut = (document: Document, kept: ReadonlySet<Element>): void => {
    for (const host of feedPillsIn(document)) {
      let on = host.parentElement
      while (on && !kept.has(on)) on = on.parentElement
      if (!on) host.remove()
    }
  }

  return {
    name: 'feed',
    isOn: (url) => pageOf(url) !== undefined,
    found: (document, url) => !!pageOf(url)?.container(document),
    // A move among the feed's pages leaves the feed on: the last page's pills go at once, before the
    // next page's read lands.
    sweep(document, passAgain) {
      const url = document.URL
      if (drawnAhead?.url !== url) drawnAhead = undefined
      // The feed is off on a page not released, so no pass asks for it there.
      const name = feedPageOf(url)
      if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)
      const page = pageOf(url)
      const container = page?.container(document)
      for (const host of feedPillsIn(document)) if (!container?.contains(host)) host.remove()
      if (!page || !container) return
      for (const kind of page.kinds)
        placer.takeDownRepointed(kind.tilesIn(container), (tile) => videoIdIn(kind, tile))
    },
    async place({ document, url, navigation, ahead, current, passAgain }) {
      const isThis = (drawn: DrawnPage | undefined) =>
        drawn?.url === url && drawn.navigation === navigation
      // An earlier visit's record opens nothing for this one. A pass ahead of WXT's report leaves the
      // reported page's, which the creator may come back to with no new navigation.
      if (!isThis(drawnAhead)) drawnAhead = undefined
      if (!ahead && !isThis(drawnOn)) drawnOn = undefined
      const page = pageOf(url)
      if (!page) {
        takeDownAllBut(document, new Set())
        return 'not-found'
      }
      /** Asks for the release, and notes the page as one it opens while its answer stands. */
      const askHere = (): void => {
        if (released.ask(passAgain) !== 'on') return
        if (ahead) drawnAhead = { url, navigation }
        else drawnOn = { url, navigation }
      }
      /**
       * Whether this pass may draw `tile`. An answer being replaced draws no new pill, and leaves up
       * those this page already shows.
       */
      const mayDraw = ({ kind, tile, videoId }: Matched): boolean => {
        const release = kind.unreleased ? released.state() : 'on'
        const shownHere = isThis(drawnOn) || isThis(drawnAhead)
        return (
          release === 'on' || (release === 'refreshing' && shownHere && placer.holds(tile, videoId))
        )
      }
      if (isUnreleased(page)) askHere()
      const container = page.container(document)
      if (!container) return 'not-found'
      const tiles = page.kinds.flatMap((kind) => {
        const matchable = kind.tilesIn(container).flatMap((tile) => {
          const videoId = videoIdIn(kind, tile)
          const viewCount = kind.viewCountIn(tile)
          const after = viewCount && kind.pillAfter(viewCount)
          return videoId && viewCount && after ? [{ kind, tile, videoId, viewCount, after }] : []
        })
        // The release is asked only where the page has a tile it decides.
        if (kind.unreleased && matchable.length > 0) askHere()
        return matchable.filter(mayDraw)
      })
      // A feed with no id to match reads nothing.
      const { pills, fromCache, answered } =
        tiles.length > 0 ? await reads.pillsOn(navigation) : noPills
      if (!current()) return cutFrom(fromCache)
      let repointed = 0
      const placed = new Set<Element>()
      for (const matched of tiles) {
        // A sweep may have asked for the release again during the read.
        if (!mayDraw(matched)) continue
        const { kind, tile, videoId, viewCount, after } = matched
        // A tile YouTube pointed at another video during the read is placed on the next pass.
        if (
          videoIdIn(kind, tile) !== videoId ||
          kind.viewCountIn(tile) !== viewCount ||
          kind.pillAfter(viewCount) !== after
        ) {
          repointed += 1
          continue
        }
        const view = pills.get(videoId)
        const { separator, layout } = kind
        placer.place({ document, tile, after, videoId, view, separator, layout })
        if (view) placed.add(tile)
      }
      // Every other tile, one YouTube redrew during the read, and any page the URL no longer shows
      // keep no pill.
      takeDownAllBut(document, placed)
      if (placed.size > 0) return shownFrom(fromCache)
      return answered && tiles.length > 0 && repointed === tiles.length
        ? redrawnFrom(fromCache, 'placed')
        : 'placed'
    },
  }
}
