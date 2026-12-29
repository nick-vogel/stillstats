// YouTube's markup for the home feed, search results and the watch page's sidebar, as the fixtures
// of 2026-11-06 show it (test/fixtures/youtube/home-feed.html, search.html and watch.html), for a
// playlist page and a hashtag page, as those of 2026-12-26 do (playlist.html and hashtag.html), and
// for the subscriptions feed, the history page, the home feed's Shorts shelf and a playlist page in a
// signed-in browser, as those of 2026-12-29 do (subscriptions.html, history.html,
// home-feed-shorts.html and playlist-signed-in.html). Each surface keeps its page's selectors in its
// own file. The video tiles of every page but search, a hashtag's and the signed-in playlist's are
// lockups, in lockup.ts, and a shelf's Shorts are the Shorts tab's tiles, in shorts.ts. YouTube keeps
// the pages it showed before in the document, so each container is the one of the page the URL shows.
// YouTube repeats ids such as `metadata-line` in every tile, so they are matched as `[id="…"]`: jsdom
// resolves `#id` to the first element in the document.

/** The home feed's grid of tiles, in the home page on screen; YouTube keeps others hidden. */
export function homeFeedIn(document: Document): Element | null {
  return document.querySelector(
    'ytd-browse[page-subtype="home"]:not([hidden]) ytd-rich-grid-renderer',
  )
}

/** The subscriptions feed's grid of tiles, in the page on screen; YouTube keeps others hidden. */
export function subscriptionsFeedIn(document: Document): Element | null {
  return document.querySelector(
    'ytd-browse[page-subtype="subscriptions"]:not([hidden]) ytd-rich-grid-renderer',
  )
}

/** The history page's list, a section for each day, in the page on screen; YouTube keeps others hidden. */
export function historyListIn(document: Document): Element | null {
  return document.querySelector(
    'ytd-browse[page-subtype="history"]:not([hidden]) ytd-section-list-renderer',
  )
}

/** The list of search results, in the search page on screen; YouTube keeps others hidden. */
export function searchResultsIn(document: Document): Element | null {
  return document.querySelector('ytd-search:not([hidden]) ytd-section-list-renderer')
}

/**
 * The watch page's sidebar of related videos. The saves put it under the app's `#secondary`, outside
 * `ytd-watch-flexy`, and keep it in the document on every page, so only the URL says it is shown.
 */
export function watchSidebarIn(document: Document): Element | null {
  return document.querySelector('ytd-watch-next-secondary-results-renderer')
}

/**
 * The list of a playlist's videos, in the playlist page on screen; YouTube keeps others hidden. It
 * draws the page in one of two layouts, of lockups in the signed-out save and of rows
 * (`playlistRowsIn`) in the signed-in one, so the page says which it is.
 */
export function playlistVideosIn(document: Document): Element | null {
  return document.querySelector(
    'ytd-browse[page-subtype="playlist"]:not([hidden]) :is(yt-section-list-renderer, ytd-playlist-video-list-renderer)',
  )
}

/** The video rows under `root`, in a playlist page's layout of rows. */
export function playlistRowsIn(root: ParentNode): Element[] {
  return [...root.querySelectorAll('ytd-playlist-video-renderer')]
}

/**
 * YouTube's view count in a playlist's row: the first of the three spans of its info line, before the
 * dot and the date. Found by structure, never by its words, which YouTube translates; a line of any
 * other shape does not say which of its spans is a view count, so it has none.
 */
export function playlistRowViewCountIn(tile: Element): Element | null {
  return tile.querySelector('[id="video-info"] > span:first-of-type:nth-last-of-type(3)')
}

/** The grid of a hashtag's videos, in the hashtag page on screen; YouTube keeps others hidden. */
export function hashtagGridIn(document: Document): Element | null {
  return document.querySelector(
    'ytd-browse[page-subtype="hashtag-landing-page"]:not([hidden]) ytd-rich-grid-renderer',
  )
}

/**
 * The video tiles of a hashtag page's grid, whose link and metadata line are a search result's.
 * YouTube draws a playlist's thumbnail in every one and hides it in a video's, so a tile that shows
 * it is a playlist, whose link plays its first video, and is left out.
 */
export function hashtagTilesIn(root: ParentNode): Element[] {
  return [
    ...root.querySelectorAll('ytd-rich-grid-media:not(:has(ytd-playlist-thumbnail:not([hidden])))'),
  ]
}

/**
 * The video results under `root`: each `ytd-video-renderer`, and each `ytd-grid-video-renderer` of a
 * shelf such as "Watch again". Neither a Shorts shelf's tiles, nor a playlist, which search draws as
 * a lockup, is one.
 */
export function searchTilesIn(root: ParentNode): Element[] {
  return [...root.querySelectorAll('ytd-video-renderer, ytd-grid-video-renderer')]
}

/**
 * The href of a search result's link to its video, `/watch?v=<id>`, which may carry `&pp=` or
 * `&t=`: the first one, the thumbnail's. Every other link in the result plays the same video.
 */
export function searchVideoHrefIn(tile: Element): string | null {
  return tile.querySelector('a[href^="/watch?v="]')?.getAttribute('href') ?? null
}

/**
 * YouTube's view count in a search result: the first item of its metadata line, before the date.
 * Found by structure, never by its words, which YouTube translates.
 */
export function searchViewCountIn(tile: Element): Element | null {
  return tile.querySelector('[id="metadata-line"] > span')
}
