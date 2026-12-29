// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://www.youtube.com/"}
// Limits: jsdom lays nothing out and the fixtures carry none of YouTube's stylesheets, so these
// tests see which tiles get the engaged views pill, what it says and is named, and that it is the
// view count element's next sibling in YouTube's markup, or in the watch sidebar the next sibling
// of the view count's metadata row, that it opens with its own hidden "•" on a search result and
// its own hidden space on a home feed lockup, as YouTube's lockup delimiter does, and none in the
// sidebar, and that its shadow stylesheet declares no capsule (background, border or padding), and
// in the sidebar a block host and a pill that does not wrap. They do not see where it lands in the
// tile, how the dot or the space reads beside YouTube's, that the sidebar's row fits a narrow tile,
// that it takes YouTube's type and colour, or that it reads in YouTube's light and dark themes:
// creator-analytics#627's hand check, and creator-analytics#143's walk of the public page surfaces
// in Chrome and Firefox. The fixtures are one save of each page (2026-11-06; the playlist and
// hashtag pages 2026-12-26, signed out; the subscriptions feed, the history page, a home feed with
// a Shorts shelf and a playlist in a signed-in browser 2026-12-29), so a YouTube redesign after
// that day is not seen here. Those last four hold only the few tiles these tests use, with none of
// the headings, chips and day titles around them. A feed YouTube grows as the creator scrolls is
// modelled by cloning its tiles with other ids, and a page YouTube keeps drawn beside another by
// importing it from that page's save. Which tiles are the creator's is modelled by the uploads the
// fake background answers: the home feed save holds none of Nick's videos, so a test answers some
// of its ids as the creator's. The tiles' ids are matched in the browser against those uploads and
// never sent: every test checks `videoIdsSentIn`, and test/page-boundary.test.ts holds the
// selectors and surfaces to reading hrefs and the URL only.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { signedInReadKeptMs } from '../kept.ts'
import type { AskBackground, BackgroundRequest } from '../messages.ts'
import { feed } from './feed.ts'
import { lineClicks } from './line-clicks.ts'
import { giveUpAfterMs, passEveryMs, reportThrough, watchPage } from './page-watcher.ts'
import {
  loadYouTubePage,
  savedVideoIds,
  savedYouTubeElement,
  type YouTubePage,
} from './saved-pages.ts'
import {
  capsuleOf,
  changedDuringFirstRead,
  declaredFor,
  eventsIn,
  failingAcrossTheKeep,
  fakeYouTubeBackground,
  nick,
  otherId,
  separatorBefore,
  shownOn,
  someoneElse,
  studioChanges,
  theirId,
  type UploadsAnswer,
  type UploadsOfChannel,
  uploadsAnsweredAfter,
  uploadsAskedIn,
  uploadsOf,
  videoIdsSentIn,
} from './testing.ts'
import { surfaceText } from './text.ts'

const channelId = 'UCsampleOwnChannel00001x'

/** Two of `@samplechannel03`'s videos in the home feed save, answered as the creator's. */
const homeMine = ['homefeed003', 'homefeed004']
/** The live tile in the home feed save, "57 watching": no view count. */
const liveId = 'homefeed016'
/** The search save's results from `/@sample_creator`. */
const searchMine = [
  'ownvideo002',
  'own-vid-079',
  'ownvideo006',
  'ownvideo080',
  'ownvideo003',
  'ownvideo004',
  'ownvideo081',
]
/** The creator's Shorts in the search save's Shorts shelves: those the saved Shorts tab holds too. */
const onShortsTab = new Set(savedVideoIds('channel-shorts'))
const shelfMine = savedVideoIds('search').filter((id) => onShortsTab.has(id))
/** The creator's videos among the watch page save's sidebar, none of which carries a channel link. */
const sidebarMine = ['ownvideo006', 'ownvideo004', 'ownvideo005']

const isPlaylist = (tile: Element) =>
  tile.querySelector('yt-collection-thumbnail-view-model, yt-collections-stack') !== null

const homeGrid = () =>
  document.querySelector('ytd-browse[page-subtype="home"]:not([hidden]) ytd-rich-grid-renderer')
const searchList = () =>
  document.querySelector('ytd-search:not([hidden]) ytd-section-list-renderer')
const sidebar = () => document.querySelector('ytd-watch-next-secondary-results-renderer')

const lockupsIn = (root: Element | null) => [
  ...(root?.querySelectorAll('yt-lockup-view-model') ?? []),
]
const homeTiles = () => lockupsIn(homeGrid()).filter((tile) => !isPlaylist(tile))
const homePlaylists = () => lockupsIn(homeGrid()).filter(isPlaylist)
const searchResults = () => [...(searchList()?.querySelectorAll('ytd-video-renderer') ?? [])]
const watchAgainTiles = () => [...(searchList()?.querySelectorAll('ytd-grid-video-renderer') ?? [])]
const searchLockups = () => lockupsIn(searchList())
const shortsTiles = () => [
  ...(searchList()?.querySelectorAll(
    'ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2',
  ) ?? []),
]
const sidebarTiles = () => lockupsIn(sidebar())

/** The video a tile links, as YouTube wrote it in the page. */
function tileId(tile: Element): string {
  const href = tile.querySelector('a[href^="/watch?v="]')?.getAttribute('href') ?? ''
  return new URL(href, location.href).searchParams.get('v') ?? ''
}

/** A Shorts tile's Short, as YouTube wrote it in the page. */
const shortId = (tile: Element) =>
  /^\/shorts\/([\w-]{11})/.exec(
    tile.querySelector('a[href^="/shorts/"]')?.getAttribute('href') ?? '',
  )?.[1]

/**
 * YouTube's view count in a tile: in a lockup, the metadata text after the row's play icon; in a
 * row of a signed-in playlist, the first item of its info line; in a search result, the first item
 * of its metadata line.
 */
const viewCountOf = (tile: Element) =>
  tile.localName === 'yt-lockup-view-model'
    ? tile.querySelector(
        '.ytContentMetadataViewModelLeadingIcon + .ytContentMetadataViewModelMetadataText',
      )
    : tile.querySelector(
        tile.localName === 'ytd-playlist-video-renderer'
          ? '[id="video-info"] > span'
          : '[id="metadata-line"] > span',
      )

/** The Shorts tiles of the shelves under `root`, YouTube's inner element, not the one that wraps it. */
const shelfTilesIn = (root: Element | null) => [
  ...(root?.querySelectorAll('ytm-shorts-lockup-view-model') ?? []),
]
const shortsCountOf = (tile: Element) =>
  tile.querySelector('.shortsLockupViewModelHostOutsideMetadataSubhead')

const hosts = () => [...document.querySelectorAll('[data-stillstats-surface]')]
const pillHostsIn = (tile: Element) => [
  ...tile.querySelectorAll('[data-stillstats-surface="feed"]'),
]

/** The Shorts of those of `tiles` that hold a feed pill. */
const pilledShortsOf = (tiles: Element[]) =>
  tiles.filter((tile) => pillHostsIn(tile).length > 0).map(shortId)

/** The metadata row of a lockup that holds YouTube's view count. */
const viewCountRowOf = (tile: Element) =>
  viewCountOf(tile)?.closest('.ytContentMetadataViewModelMetadataRow') ?? null

/**
 * What the tile's pill follows: in the watch page's sidebar, whose tiles are narrow, the view
 * count's metadata row, so the pill is a row of its own under it; everywhere else, the view count.
 */
const pillPlaceOf = (tile: Element) =>
  tile.closest('ytd-watch-next-secondary-results-renderer')
    ? viewCountRowOf(tile)
    : viewCountOf(tile)

/** The tile's pill, if it is the next sibling of what it follows (`pillPlaceOf`). */
function pillBeside(tile: Element) {
  const next = pillPlaceOf(tile)?.nextElementSibling
  if (!next?.matches('[data-stillstats-surface="feed"]')) return undefined
  const pill = next.shadowRoot?.querySelector('.pill')
  return {
    text: pill?.textContent?.replace(/\s+/g, ' ').trim(),
    title: pill?.getAttribute('title'),
    name: pill?.getAttribute('aria-label'),
    role: pill?.getAttribute('role'),
    opensWithIcon: pill?.firstElementChild?.localName === 'svg',
    links: next.shadowRoot?.querySelectorAll('a').length,
  }
}

/** The tile's pill host, if it is the next sibling of what it follows (`pillPlaceOf`). */
const hostBeside = (tile: Element) => {
  const next = pillPlaceOf(tile)?.nextElementSibling
  return next?.matches('[data-stillstats-surface="feed"]') ? next : undefined
}

/** What the tile's pill host draws before the pill, as the creator sees and a screen reader hears it. */
function separatorOf(tile: Element) {
  const separator = separatorBefore(hostBeside(tile))
  return separator && { text: separator.textContent, hidden: separator.getAttribute('aria-hidden') }
}

const thePill = {
  text: '334K engaged views',
  title: 'Stillstats: 334,212 engaged views. Through Oct 7',
  name: 'Stillstats: 334,212 engaged views. Through Oct 7',
  role: 'img',
  opensWithIcon: true,
  links: 0,
}

const moreMine = Array.from({ length: 100 }, (_, index) => otherId(index))

/** YouTube points the tile at another video: its links' hrefs change. */
function pointTileAt(tile: Element, id: string): void {
  for (const link of tile.querySelectorAll('a[href^="/watch?v="]'))
    link.setAttribute('href', `/watch?v=${id}`)
}

/** YouTube draws `count` more tiles after `first`, copies of it linking `idOf` videos. */
function addTiles(first: Element, count: number, idOf = otherId): Element[] {
  return Array.from({ length: count }, (_, index) => {
    const copy = first.cloneNode(true) as Element
    for (const host of pillHostsIn(copy)) host.remove()
    pointTileAt(copy, idOf(index))
    first.parentElement?.append(copy)
    return copy
  })
}

let asked: BackgroundRequest[] | undefined
let navigated: (to: string) => void
let stop: () => void = () => {}

/**
 * Runs the content script's watch with the feed past the give-up time, the background holding
 * `channels` and answering each held channel's uploads read from `uploads`, each request passing
 * `through` on its way to it.
 */
async function showPage({
  channels = [nick],
  uploads,
  answer,
  morePagePills,
  through = (request) => Promise.resolve(request),
}: {
  channels?: Parameters<typeof fakeYouTubeBackground>[0]['channels']
  uploads: Record<string, UploadsOfChannel>
  answer?: UploadsAnswer
  morePagePills?: Parameters<typeof fakeYouTubeBackground>[0]['morePagePills']
  through?: (request: BackgroundRequest) => Promise<unknown>
}): Promise<void> {
  const background = fakeYouTubeBackground({ channels, uploads, answer, morePagePills })
  asked = background.asked
  const ask = (async (request: BackgroundRequest) => {
    await through(request)
    return background.ask(request)
  }) as AskBackground
  const watcher = watchPage({
    document,
    url: () => location.href,
    // en-US, whose compact form is the approved copy's example, "334K"; en-GB's is "334k".
    surfaces: [feed({ ask, origin: '', locale: 'en-US', lineClicks: lineClicks(ask) })],
    report: reportThrough(ask),
  })
  stop = watcher.stop
  navigated = watcher.navigated
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
}

/** The creator's uploads holding `ids`, for `showPage`. */
const mine = (ids: readonly string[]) => ({ [channelId]: ids })

/** An in-page move of the URL to `url`, as YouTube's router makes it and WXT reports it. */
function urlMovesTo(url: string): void {
  history.pushState(null, '', url)
  navigated(location.href)
}

/** An in-page move to `url` that then settles. */
async function moveTo(url: string): Promise<void> {
  urlMovesTo(url)
  await vi.advanceTimersByTimeAsync(giveUpAfterMs)
}

/** YouTube changes the page, and the pass it starts runs. */
async function youtubeChanges(): Promise<void> {
  studioChanges()
  await vi.advanceTimersByTimeAsync(1_000)
}

const sent = () => videoIdsSentIn(asked ?? [])
const uploadsReads = () => uploadsAskedIn(asked ?? [])
const flagAsks = () => (asked ?? []).filter(({ type }) => type === 'more-page-pills')
const events = () => eventsIn(asked ?? [])
const pilledIds = (tiles: Element[]) =>
  tiles.filter((tile) => pillBeside(tile) !== undefined).map(tileId)

/** Loads a saved page and puts the jsdom page on `url`, by default the URL it was saved from. */
function load(name: YouTubePage, url?: string): void {
  const savedAt = loadYouTubePage(name)
  history.replaceState(null, '', url ?? savedAt)
}

/** Draws the element `selector` finds in another page's save into this page, as YouTube keeps it. */
function drawFrom(name: YouTubePage, selector: string): void {
  document.body.append(savedYouTubeElement(name, selector))
}

/** Holds every uploads read out until the test releases it. */
function holdUploads() {
  let releases: (() => void)[] = []
  let holding = false
  return {
    through: async (request: BackgroundRequest) => {
      if (request.type !== 'read-uploads' || !holding) return
      await new Promise<void>((resolve) => {
        releases.push(resolve)
      })
    },
    /** How many uploads reads are held out. */
    out: () => releases.length,
    hold() {
      holding = true
    },
    release() {
      holding = false
      for (const release of releases) release()
      releases = []
    },
  }
}

/** Answers the flag on, then holds each later ask until the test answers it. */
function heldRefresh() {
  let asks = 0
  let answer: ((on: boolean | Error) => void) | undefined
  return {
    morePagePills: () => {
      asks += 1
      if (asks === 1) return true
      return new Promise<boolean>((resolve, reject) => {
        answer = (on) => (on instanceof Error ? reject(on) : resolve(on))
      })
    },
    /** Answers the ask that is out, with no change of YouTube's after it. */
    async answered(on: boolean | Error) {
      if (!answer) throw new Error('No ask for the flag is out')
      answer(on)
      answer = undefined
      await vi.advanceTimersByTimeAsync(passEveryMs)
    },
  }
}

/**
 * Every feed pill the extension draws under `root` from now on, though a later pass takes it down:
 * a pill drawn for a moment is one the creator sees.
 */
function pillsDrawnIn(root: Element): () => Element[] {
  const drawn: Element[] = []
  const observer = new MutationObserver((records) => {
    for (const { addedNodes } of records)
      for (const node of addedNodes)
        if (node instanceof Element && node.matches('[data-stillstats-surface="feed"]'))
          drawn.push(node)
  })
  observer.observe(root, { childList: true, subtree: true })
  return () => {
    for (const record of observer.takeRecords())
      for (const node of record.addedNodes)
        if (node instanceof Element && node.matches('[data-stillstats-surface="feed"]'))
          drawn.push(node)
    return drawn
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  asked = undefined
  load('home-feed')
})

afterEach(() => {
  // Whatever a test did, the page sent no video id and asked for no read of videos (ADR 0016,
  // creator-analytics#520).
  expect(sent()).toEqual([])
  expect((asked ?? []).filter(({ type }) => type === 'read-videos')).toEqual([])
  stop()
  vi.useRealTimers()
})

describe('the home feed', () => {
  test("each of the creator's tiles shows the pill next to YouTube's view count, with the compact figure, and the full figure and its day in its hover and accessible name; no other tile shows one", async () => {
    await showPage({ uploads: mine([...homeMine, liveId]) })

    expect(homeTiles()).toHaveLength(20)
    for (const tile of homeTiles()) {
      if (homeMine.includes(tileId(tile))) {
        expect(pillHostsIn(tile)).toHaveLength(1)
        expect(pillBeside(tile)).toEqual(thePill)
      } else expect(pillHostsIn(tile)).toEqual([])
    }
    expect(homePlaylists()).toHaveLength(1)
    expect(pillHostsIn(homePlaylists()[0] as Element)).toEqual([])
    expect(hosts()).toHaveLength(2)
  })

  test("a lockup's pill follows YouTube's lockup spacing, the one space its delimiter puts between the count and the date, with no dot, and stays the view count's next sibling", async () => {
    await showPage({ uploads: mine(homeMine) })

    const pilled = homeTiles().filter((tile) => homeMine.includes(tileId(tile)))
    expect(pilled).toHaveLength(2)
    for (const tile of pilled) {
      expect(pillBeside(tile)).toEqual(thePill)
      expect(separatorOf(tile)).toEqual({ text: '\u00a0', hidden: 'true' })
      expect(declaredFor(hostBeside(tile), ':host')?.getPropertyValue('display')).toBe(
        'inline-block',
      )
    }
  })

  test('a live tile, which shows no view count, shows no pill though it is among the uploads', async () => {
    await showPage({ uploads: mine([liveId]) })

    const live = homeTiles().find((tile) => tileId(tile) === liveId) as Element
    expect(viewCountOf(live)).toBeNull()
    expect(hosts()).toEqual([])
  })
})

describe('search results', () => {
  beforeEach(() => load('search'))

  test("each of the creator's results shows the pill beside the first item of its metadata line, and no other result, playlist or Short does", async () => {
    const shorts = savedVideoIds('channel-shorts')

    await showPage({ uploads: mine([...searchMine, ...shorts]) })

    expect(searchResults()).toHaveLength(12)
    for (const tile of searchResults()) {
      if (searchMine.includes(tileId(tile))) expect(pillBeside(tile)).toEqual(thePill)
      else expect(pillHostsIn(tile)).toEqual([])
    }
    expect(searchLockups()).toHaveLength(1)
    expect(pillHostsIn(searchLockups()[0] as Element)).toEqual([])
    // The creator's own Shorts are among the uploads, and still the feed leaves Shorts tiles alone.
    expect(shortsTiles().filter((tile) => shorts.includes(shortId(tile) ?? ''))).not.toEqual([])
    for (const tile of shortsTiles()) expect(pillHostsIn(tile)).toEqual([])
    expect(hosts()).toHaveLength(7)
  })

  test("a result's pill follows YouTube's dot, as the date after it does, and stays the view count's next sibling", async () => {
    await showPage({ uploads: mine(searchMine) })

    const pilled = searchResults().filter((tile) => searchMine.includes(tileId(tile)))
    expect(pilled).toHaveLength(7)
    for (const tile of pilled) {
      expect(pillBeside(tile)).toEqual(thePill)
      expect(separatorOf(tile)).toEqual({ text: '•', hidden: 'true' })
    }
  })

  test('a "Watch again" tile whose video is among the uploads shows the pill beside its view count', async () => {
    const [first, ...others] = watchAgainTiles()
    const id = tileId(first as Element)

    await showPage({ uploads: mine([id]) })

    expect(pillBeside(first as Element)).toEqual(thePill)
    for (const tile of others) expect(pillHostsIn(tile)).toEqual([])
  })

  test("a result whose channel link is the creator's but whose video is not among the uploads shows no pill, and one whose link names another channel but whose video is among them shows it", async () => {
    const [left, ...rest] = searchMine
    const theirs = 'searchvd016'

    await showPage({ uploads: mine([...rest, theirs]) })

    expect(pilledIds(searchResults()).sort()).toEqual([...rest, theirs].sort())
    const leftTile = searchResults().find((tile) => tileId(tile) === left) as Element
    expect(leftTile.querySelector('a[href="/@sample_creator"]')).not.toBeNull()
    expect(pillHostsIn(leftTile)).toEqual([])
  })
})

describe('the Shorts shelves of search results', () => {
  beforeEach(() => load('search'))

  const shelfTiles = () => shelfTilesIn(searchList())
  const shelfTile = (id: string) => shelfTiles().find((tile) => shortId(tile) === id) as Element
  const pilledShorts = () => pilledShortsOf(shelfTiles())

  test("released, each of the creator's Shorts shows one pill directly after YouTube's view count, with no separator, and no other channel's Short shows one", async () => {
    await showPage({ uploads: mine([...searchMine, ...shelfMine]), morePagePills: true })

    expect(shelfTiles()).toHaveLength(15)
    expect(shelfMine).toHaveLength(2)
    expect(pilledShorts()).toEqual(shelfMine)
    for (const id of shelfMine) {
      const tile = shelfTile(id)
      const host = shortsCountOf(tile)?.nextElementSibling
      expect(pillHostsIn(tile)).toEqual([host])
      expect(host?.shadowRoot?.querySelector('.pill')?.getAttribute('aria-label')).toBe(
        thePill.name,
      )
      expect(separatorBefore(host)).toBeUndefined()
    }
    // The results keep theirs, and the whole page is matched on the one read.
    expect(pilledIds(searchResults())).toHaveLength(7)
    expect(hosts()).toHaveLength(9)
    expect(uploadsReads()).toEqual([channelId])
    expect(events()).toEqual([shownOn('feed', { fromCache: false })])
  })

  test("released, a page whose only match is one of the creator's Shorts shows its pill", async () => {
    const only = shelfMine.slice(1)
    await showPage({ uploads: mine(only), morePagePills: true })

    expect(only).toHaveLength(1)
    expect(pilledShorts()).toEqual(only)
    expect(hosts()).toHaveLength(1)
    expect(events()).toEqual([shownOn('feed', { fromCache: false })])
  })

  test.each([
    ['is off', () => false],
    ['is not read', () => Promise.reject(new Error('Extension context invalidated.'))],
    ['is never answered', () => new Promise<boolean>(() => {})],
  ])(
    "when the flag %s, the page is the one it is with none of the creator's Shorts among the uploads",
    async (_, morePagePills) => {
      await showPage({ uploads: mine(searchMine), morePagePills: true })
      const [page, sentEvents] = [document.documentElement.outerHTML, events()]
      stop()

      load('search')
      await showPage({ uploads: mine([...searchMine, ...shelfMine]), morePagePills })

      expect(flagAsks()).toHaveLength(1)
      expect(pilledShorts()).toEqual([])
      expect(document.documentElement.outerHTML).toBe(page)
      expect(events()).toEqual(sentEvents)
      expect(uploadsReads()).toEqual([channelId])
    },
  )

  test('with the flag off, results with nothing to match but Shorts read no uploads', async () => {
    for (const tile of [...searchResults(), ...watchAgainTiles()]) tile.remove()

    await showPage({ uploads: mine(shelfMine) })

    expect(flagAsks()).toHaveLength(1)
    expect(uploadsReads()).toEqual([])
    expect(hosts()).toEqual([])
  })

  test("the results' pills do not wait for the flag: they stand while it is out, and the Shorts' follow once it is answered on, with no change of YouTube's", async () => {
    let release: (on: boolean) => void = () => {}
    await showPage({
      uploads: mine([...searchMine, ...shelfMine]),
      morePagePills: () =>
        new Promise((resolve) => {
          release = resolve
        }),
    })
    expect(pilledIds(searchResults())).toHaveLength(7)
    expect(pilledShorts()).toEqual([])

    release(true)
    await vi.advanceTimersByTimeAsync(passEveryMs)

    expect(pilledShorts()).toEqual(shelfMine)
    expect(uploadsReads()).toEqual([channelId])
  })

  test('a flag answered on after the script stopped draws nothing', async () => {
    let release: (on: boolean) => void = () => {}
    await showPage({
      uploads: mine([...searchMine, ...shelfMine]),
      morePagePills: () =>
        new Promise((resolve) => {
          release = resolve
        }),
    })
    expect(flagAsks()).toHaveLength(1)
    stop()

    release(true)
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(hosts()).toEqual([])
  })

  test("the flag is asked once while its answer stands, and an answer turned off takes the Shorts' pills down and leaves the results'", async () => {
    let on = true
    await showPage({
      uploads: mine([...searchMine, ...shelfMine]),
      morePagePills: () => on,
    })
    on = false
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs - giveUpAfterMs - passEveryMs)
    await youtubeChanges()
    expect(flagAsks()).toHaveLength(1)
    expect(pilledShorts()).toEqual(shelfMine)

    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
    await youtubeChanges()

    expect(flagAsks()).toHaveLength(2)
    expect(pilledShorts()).toEqual([])
    expect(pilledIds(searchResults())).toHaveLength(7)
  })

  describe('once the last answer is too old to draw on', () => {
    const newSearch = '/results?search_query=payload+cms'

    test.each([
      ['off', false],
      ['with no answer', new Error('Extension context invalidated.')],
    ])(
      "a new search shows none of the Shorts' pills, those the last one left included, and its refresh coming back %s reports none shown",
      async (_, refreshed) => {
        const flag = heldRefresh()
        await showPage({ uploads: mine(shelfMine), morePagePills: flag.morePagePills })
        expect(pilledShorts()).toEqual(shelfMine)
        await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

        urlMovesTo(newSearch)
        await vi.advanceTimersByTimeAsync(passEveryMs)
        expect(flagAsks()).toHaveLength(2)
        expect(pilledShorts()).toEqual([])

        await flag.answered(refreshed)
        await vi.advanceTimersByTimeAsync(giveUpAfterMs)
        expect(pilledShorts()).toEqual([])
        expect(events()).toEqual([shownOn('feed', { fromCache: false })])
      },
    )

    test("a new search shows the Shorts' pills once its refresh comes back on again, with no change of YouTube's", async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine(shelfMine), morePagePills: flag.morePagePills })
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      urlMovesTo(newSearch)
      await vi.advanceTimersByTimeAsync(giveUpAfterMs)
      expect(pilledShorts()).toEqual([])

      await flag.answered(true)
      expect(pilledShorts()).toEqual(shelfMine)
      expect(events()).toHaveLength(2)
    })

    test("on the page they were drawn on, the Shorts' pills stand while the refresh is out, and a Short added meanwhile gets its pill only once it comes back on", async () => {
      const flag = heldRefresh()
      await showPage({
        uploads: mine([...shelfMine, otherId(1)]),
        morePagePills: flag.morePagePills,
      })
      const drawn = hosts()
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      const added = shelfTiles()[0]?.cloneNode(true) as Element
      for (const link of added.querySelectorAll('a[href^="/shorts/"]'))
        link.setAttribute('href', `/shorts/${otherId(1)}`)
      shelfTiles()[0]?.parentElement?.append(added)
      await youtubeChanges()
      expect(flagAsks()).toHaveLength(2)
      expect(hosts()).toEqual(drawn)

      await flag.answered(true)
      expect(pillHostsIn(added)).toHaveLength(1)
      expect(hosts()).toHaveLength(3)
      expect(hosts()).toEqual(expect.arrayContaining(drawn))
      expect(events()).toHaveLength(1)
    })

    // WXT's 1 s poll, where a browser has no Navigation API, reports no URL the page left between two
    // polls, and a pass on that URL places for a navigation that never comes.
    describe('after a detour to another search that WXT never reported', () => {
      async function detour() {
        const from = location.href
        history.pushState(null, '', '/results?search_query=detour')
        await youtubeChanges()
        expect(pilledShorts()).toEqual(shelfMine)
        history.replaceState(null, '', from)
      }
      async function detoured() {
        const flag = heldRefresh()
        await showPage({ uploads: mine(shelfMine), morePagePills: flag.morePagePills })
        await detour()
        return flag
      }

      test("a new search still shows none of the last one's pills, and reports none shown when its refresh comes back off", async () => {
        const flag = await detoured()
        await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

        urlMovesTo(newSearch)
        await vi.advanceTimersByTimeAsync(passEveryMs)
        expect(pilledShorts()).toEqual([])
        await flag.answered(false)
        await vi.advanceTimersByTimeAsync(giveUpAfterMs)

        expect(events()).toEqual([shownOn('feed', { fromCache: false })])
      })

      test("the search the creator came back to keeps its pills while its refresh is out, and a later move to the detour's URL shows none", async () => {
        await detoured()
        await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

        await youtubeChanges()
        expect(flagAsks()).toHaveLength(2)
        expect(pilledShorts()).toEqual(shelfMine)

        urlMovesTo('/results?search_query=detour')
        await vi.advanceTimersByTimeAsync(passEveryMs)
        expect(pilledShorts()).toEqual([])
      })

      test('a search drawn ahead of the report of its move keeps its pills while its refresh is out, and so it does after a detour', async () => {
        const flag = heldRefresh()
        await showPage({ uploads: mine(shelfMine), morePagePills: flag.morePagePills })
        history.pushState(null, '', newSearch)
        await youtubeChanges()
        await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

        navigated(location.href)
        await vi.advanceTimersByTimeAsync(passEveryMs)
        expect(flagAsks()).toHaveLength(2)
        expect(pilledShorts()).toEqual(shelfMine)

        await flag.answered(true)
        await vi.advanceTimersByTimeAsync(giveUpAfterMs)
        await detour()
        await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
        await youtubeChanges()
        expect(flagAsks()).toHaveLength(3)
        expect(pilledShorts()).toEqual(shelfMine)
      })
    })

    test("a refresh that lands off while the page's uploads read is out draws none of the Shorts' pills, not even for a moment", async () => {
      const flag = heldRefresh()
      const held = holdUploads()
      await showPage({
        uploads: mine([...searchMine, ...shelfMine]),
        morePagePills: flag.morePagePills,
        through: held.through,
      })
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      held.hold()
      load('search', newSearch)
      navigated(location.href)
      await vi.advanceTimersByTimeAsync(passEveryMs)
      expect(held.out()).toBe(1)
      await flag.answered(false)
      const drawn = shelfMine.map((id) => pillsDrawnIn(shelfTile(id)))
      held.release()
      await vi.advanceTimersByTimeAsync(passEveryMs)

      expect(drawn.flatMap((onTile) => onTile())).toEqual([])
      expect(pilledIds(searchResults())).toHaveLength(7)
    })
  })

  test('the flag is asked only where a Shorts shelf stands in the results: not on them without one', async () => {
    const shelfOf = shelfTile(shelfMine[0] as string).parentElement as Element
    const short = shelfTile(shelfMine[0] as string)
    for (const tile of shelfTiles()) tile.remove()
    await showPage({ uploads: mine([...searchMine, ...shelfMine]), morePagePills: true })
    expect(hosts()).toHaveLength(7)
    expect(flagAsks()).toEqual([])
    // The same page asks once YouTube draws one of the shelf's Shorts.
    shelfOf.append(short)
    await youtubeChanges()
    expect(flagAsks()).toHaveLength(1)
    expect(pillHostsIn(short)).toHaveLength(1)
  })

  test("a Short YouTube points at another channel's loses its pill at the next tick, while the next read is out", async () => {
    const held = holdUploads()
    await showPage({
      uploads: mine([...searchMine, ...shelfMine]),
      morePagePills: true,
      through: held.through,
    })
    const [first, second] = shelfMine.map(shelfTile) as [Element, Element]

    held.hold()
    urlMovesTo('/results?search_query=payload+cms')
    await vi.advanceTimersByTimeAsync(passEveryMs)
    for (const link of first.querySelectorAll('a[href^="/shorts/"]'))
      link.setAttribute('href', `/shorts/${theirId(1)}`)
    await vi.advanceTimersByTimeAsync(passEveryMs * 4)

    expect(held.out()).toBe(1)
    expect(pillHostsIn(first)).toEqual([])
    expect(pillHostsIn(second)).toHaveLength(1)
  })

  test("a Short YouTube adds to a shelf gets its pill when it is the creator's, and none when it is not", async () => {
    await showPage({
      uploads: mine([...searchMine, ...shelfMine, otherId(1)]),
      morePagePills: true,
    })
    const added = [otherId(1), theirId(1)].map((id) => {
      const copy = shelfTiles()[0]?.cloneNode(true) as Element
      for (const link of copy.querySelectorAll('a[href^="/shorts/"]'))
        link.setAttribute('href', `/shorts/${id}`)
      shelfTiles()[0]?.parentElement?.append(copy)
      return copy
    })
    await youtubeChanges()

    expect(added.map((tile) => pillHostsIn(tile).length)).toEqual([1, 0])
    expect(uploadsReads()).toEqual([channelId])
  })
})

describe('the Shorts shelf of the home feed', () => {
  /** Two of the save's three Shorts and one of its videos, answered as the creator's. */
  const shelfMine = ['homeshrt002', 'homeshrt004']
  const videoMine = 'homeshrt005'

  beforeEach(() => load('home-feed-shorts'))

  const shelfTiles = () => shelfTilesIn(homeGrid())
  const pilledShorts = () => pilledShortsOf(shelfTiles())

  test("released, each of the creator's Shorts shows one pill directly after YouTube's view count, with no separator, and no other channel's Short shows one", async () => {
    await showPage({ uploads: mine([...shelfMine, videoMine]), morePagePills: true })

    expect(shelfTiles()).toHaveLength(3)
    expect(pilledShorts()).toEqual(shelfMine)
    for (const tile of shelfTiles().filter((one) => pillHostsIn(one).length > 0)) {
      const host = shortsCountOf(tile)?.nextElementSibling
      expect(pillHostsIn(tile)).toEqual([host])
      expect(host?.shadowRoot?.querySelector('.pill')?.getAttribute('aria-label')).toBe(
        thePill.name,
      )
      expect(separatorBefore(host)).toBeUndefined()
    }
    // The feed's videos keep theirs, and the whole page is matched on the one read.
    expect(pilledIds(homeTiles())).toEqual([videoMine])
    expect(hosts()).toHaveLength(3)
    expect(uploadsReads()).toEqual([channelId])
    expect(events()).toEqual([shownOn('feed', { fromCache: false })])
  })

  test.each([
    ['is off', () => false],
    ['is not read', () => Promise.reject(new Error('Extension context invalidated.'))],
    ['is never answered', () => new Promise<boolean>(() => {})],
  ])(
    "when the flag %s, the feed's videos keep their pills and the page is the one it is with none of the creator's Shorts among the uploads",
    async (_, morePagePills) => {
      await showPage({ uploads: mine([videoMine]), morePagePills: true })
      const [page, sentEvents] = [document.documentElement.outerHTML, events()]
      stop()

      load('home-feed-shorts')
      await showPage({ uploads: mine([...shelfMine, videoMine]), morePagePills })

      expect(flagAsks()).toHaveLength(1)
      expect(pilledIds(homeTiles())).toEqual([videoMine])
      expect(document.documentElement.outerHTML).toBe(page)
      expect(events()).toEqual(sentEvents)
      expect(uploadsReads()).toEqual([channelId])
    },
  )

  test("a flag turned off takes the Shorts' pills down at the next change of the page once the last answer is too old, and leaves the videos'", async () => {
    let on = true
    await showPage({ uploads: mine([...shelfMine, videoMine]), morePagePills: () => on })
    expect(pilledShorts()).toEqual(shelfMine)

    on = false
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
    await youtubeChanges()

    expect(flagAsks()).toHaveLength(2)
    expect(pilledShorts()).toEqual([])
    expect(pilledIds(homeTiles())).toEqual([videoMine])
  })
})

describe.each([
  {
    page: 'a playlist page',
    name: 'playlist',
    grid: 'ytd-browse[page-subtype="playlist"] yt-section-list-renderer',
    tag: 'yt-lockup-view-model',
    count: 29,
    ids: ['playlist001', 'playlist010', 'playlist029'],
    separator: '\u00a0',
  },
  {
    page: "a playlist page in a signed-in browser's layout",
    name: 'playlist-signed-in',
    grid: 'ytd-browse[page-subtype="playlist"] ytd-playlist-video-list-renderer',
    tag: 'ytd-playlist-video-renderer',
    count: 5,
    ids: ['ownplayl001', 'ownplayl003', 'ownplayl005'],
    separator: '•',
  },
  {
    page: 'a hashtag page',
    name: 'hashtag',
    grid: 'ytd-browse[page-subtype="hashtag-landing-page"] ytd-rich-grid-renderer',
    tag: 'ytd-rich-grid-media',
    count: 29,
    ids: ['hashtagv002', 'hashtagv011', 'hashtagv029'],
    separator: '•',
  },
  {
    page: 'the subscriptions feed',
    name: 'subscriptions',
    grid: 'ytd-browse[page-subtype="subscriptions"] ytd-rich-grid-renderer',
    tag: 'yt-lockup-view-model',
    count: 5,
    ids: ['subsfeed001', 'subsfeed003', 'subsfeed006'],
    separator: '\u00a0',
  },
  {
    page: 'the history page',
    name: 'history',
    grid: 'ytd-browse[page-subtype="history"] ytd-section-list-renderer',
    tag: 'yt-lockup-view-model',
    count: 4,
    ids: ['historyv001', 'historyv003', 'historyv006'],
    separator: '\u00a0',
  },
] as const)('$page', ({ name, grid, tag, count, ids, separator }) => {
  beforeEach(() => load(name))

  const tiles = () => [...(document.querySelector(grid)?.querySelectorAll(tag) ?? [])]
  const pilled = () => tiles().filter((tile) => pillHostsIn(tile).length > 0)

  test("released, each of the creator's tiles shows one pill directly after YouTube's view count, and no other tile shows one", async () => {
    await showPage({ uploads: mine(ids), morePagePills: true })

    expect(tiles()).toHaveLength(count)
    expect(pilled().map(tileId)).toEqual(ids)
    for (const tile of pilled()) {
      expect(pillBeside(tile)).toEqual(thePill)
      expect(separatorOf(tile)).toEqual({ text: separator, hidden: 'true' })
    }
    expect(hosts()).toHaveLength(ids.length)
    expect(uploadsReads()).toEqual([channelId])
    expect(events()).toEqual([shownOn('feed', { fromCache: false })])
  })

  test("released, with none of the creator's videos on it, it shows no pill and sends no event", async () => {
    await showPage({ uploads: mine(searchMine), morePagePills: true })

    expect(uploadsReads()).toEqual([channelId])
    expect(hosts()).toEqual([])
    expect(events()).toEqual([])
  })

  test('released, with its tiles gone from where the extension looks, it sends one missing event', async () => {
    document.querySelector(grid)?.remove()

    await showPage({ uploads: mine(ids), morePagePills: true })

    expect(events()).toEqual([{ name: 'extension_surface_missing', surface: 'feed' }])
  })

  test.each([
    ['is off', () => false],
    ['is not read', () => Promise.reject(new Error('Extension context invalidated.'))],
    ['is never answered', () => new Promise<boolean>(() => {})],
  ])(
    'when the flag %s, the page is as YouTube drew it, no uploads are read and no event is sent',
    async (_, morePagePills) => {
      const drawn = document.documentElement.outerHTML

      await showPage({ uploads: mine(ids), morePagePills })

      expect(document.documentElement.outerHTML).toBe(drawn)
      expect(asked).toEqual([{ type: 'more-page-pills' }])
    },
  )

  test('a flag turned off takes the pills down at the next change of the page once the last answer is too old', async () => {
    let on = true
    await showPage({ uploads: mine(ids), morePagePills: () => on })
    expect(pilled()).toHaveLength(ids.length)

    on = false
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
    await youtubeChanges()

    expect(hosts()).toEqual([])
    expect(flagAsks()).toHaveLength(2)
  })

  describe('once the last answer is too old to draw on', () => {
    /** The page as YouTube draws it at another URL of the same kind. */
    async function moveToAnother(redraw = () => {}) {
      load(name, `${location.pathname}?list=PLsample00000000000000000000000002`)
      redraw()
      navigated(location.href)
      await vi.advanceTimersByTimeAsync(passEveryMs)
    }

    test.each([
      ['off', false],
      ['with no answer', new Error('Extension context invalidated.')],
    ])(
      'a page the creator moves to stays as YouTube drew it when its refresh comes back %s',
      async (_, refreshed) => {
        const flag = heldRefresh()
        await showPage({ uploads: mine(ids), morePagePills: flag.morePagePills })
        expect(pilled()).toHaveLength(ids.length)
        await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

        await moveToAnother()
        expect(flagAsks()).toHaveLength(2)
        expect(hosts()).toEqual([])
        await flag.answered(refreshed)
        await vi.advanceTimersByTimeAsync(giveUpAfterMs)

        expect(hosts()).toEqual([])
        expect(uploadsReads()).toEqual([channelId])
        expect(events()).toEqual([shownOn('feed', { fromCache: false })])
      },
    )

    test('a page the creator moves to sends no missing event while the refresh is out, though its tiles are gone from where the extension looks', async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine(ids), morePagePills: flag.morePagePills })
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      await moveToAnother(() => document.querySelector(grid)?.remove())
      await vi.advanceTimersByTimeAsync(giveUpAfterMs)
      await flag.answered(false)

      expect(flagAsks()).toHaveLength(2)
      expect(events()).toEqual([shownOn('feed', { fromCache: false })])
    })

    test('a page the creator left and came back to waits for the refresh as a new one does: it keeps no pill and sends no missing event, though its tiles are gone from where the extension looks', async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine(ids), morePagePills: flag.morePagePills })
      const from = location.href
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      // Back before a pass ran on the page between, so the pills are still in the document.
      urlMovesTo('/feed/you')
      urlMovesTo(from)
      expect(pilled()).toHaveLength(ids.length)
      await vi.advanceTimersByTimeAsync(passEveryMs)
      expect(flagAsks()).toHaveLength(2)
      expect(hosts()).toEqual([])

      await moveTo('/feed/you')
      document.querySelector(grid)?.remove()
      await moveTo(from)
      await flag.answered(false)
      expect(events()).toEqual([shownOn('feed', { fromCache: false })])
    })

    test("a page the creator moves to shows its pills once its refresh comes back on again, with no change of YouTube's", async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine(ids), morePagePills: flag.morePagePills })
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
      await moveToAnother()
      expect(hosts()).toEqual([])

      await flag.answered(true)

      expect(pilled()).toHaveLength(ids.length)
      expect(events()).toHaveLength(2)
    })

    test('on the page they were drawn on, the pills stand while the refresh is out, and a tile added meanwhile gets its pill only once it comes back on', async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine([...ids, otherId(0)]), morePagePills: flag.morePagePills })
      const drawn = hosts()
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      const [added] = addTiles(tiles()[1] as Element, 1)
      await youtubeChanges()
      expect(flagAsks()).toHaveLength(2)
      expect(hosts()).toEqual(drawn)

      await flag.answered(true)
      expect(pillBeside(added as Element)).toEqual(thePill)
      expect(events()).toHaveLength(1)
    })

    test('a detour in the first seconds of a page, with nothing changed on it since, leaves a later move to the same URL with no pill', async () => {
      const flag = heldRefresh()
      const uploads = mine(ids)
      const detour = `${location.pathname}?list=PLsample00000000000000000000000003`
      await showPage({ uploads, morePagePills: flag.morePagePills })
      const from = `${location.pathname}?list=PLsample00000000000000000000000004`
      urlMovesTo(from)
      await vi.advanceTimersByTimeAsync(1_000)
      history.pushState(null, '', detour)
      await youtubeChanges()
      history.replaceState(null, '', from)
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs + giveUpAfterMs)

      urlMovesTo(detour)
      await vi.advanceTimersByTimeAsync(passEveryMs)

      expect(flagAsks()).toHaveLength(2)
      expect(hosts()).toEqual([])
    })

    test('a page drawn ahead of the report of its move keeps its pills once it is reported, while the refresh is out', async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine(ids), morePagePills: flag.morePagePills })
      history.pushState(null, '', `${location.pathname}?list=PLsample00000000000000000000000003`)
      await youtubeChanges()
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      navigated(location.href)
      await vi.advanceTimersByTimeAsync(passEveryMs)

      expect(flagAsks()).toHaveLength(2)
      expect(pilled()).toHaveLength(ids.length)
    })

    test('a page the creator came back to from a detour WXT never reported keeps its pills while the refresh is out, and a page moved to after it shows none', async () => {
      const flag = heldRefresh()
      await showPage({ uploads: mine(ids), morePagePills: flag.morePagePills })
      const from = location.href
      history.pushState(null, '', `${location.pathname}?list=PLsample00000000000000000000000003`)
      await youtubeChanges()
      expect(pilled()).toHaveLength(ids.length)
      history.replaceState(null, '', from)
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

      await youtubeChanges()
      expect(flagAsks()).toHaveLength(2)
      expect(pilled()).toHaveLength(ids.length)

      await moveToAnother()
      expect(hosts()).toEqual([])
    })

    test("a refresh asked for while the page's uploads read is out, and landing off first, draws no pill, not even for a moment", async () => {
      const flag = heldRefresh()
      const held = holdUploads()
      held.hold()
      await showPage({
        uploads: mine(ids),
        morePagePills: flag.morePagePills,
        through: held.through,
      })
      expect(held.out()).toBe(1)
      await vi.advanceTimersByTimeAsync(signedInReadKeptMs)
      await youtubeChanges()
      expect(flagAsks()).toHaveLength(2)
      const drawn = pillsDrawnIn(document.querySelector(grid) as Element)
      await flag.answered(false)
      held.release()
      await vi.advanceTimersByTimeAsync(giveUpAfterMs)

      expect(drawn()).toEqual([])
      expect(events()).toEqual([])
    })
  })

  test("a tile YouTube adds as the creator scrolls gets its pill when it is the creator's, and none when it is not", async () => {
    await showPage({ uploads: mine([...ids, otherId(0)]), morePagePills: true })
    const [own] = addTiles(tiles()[1] as Element, 1)
    const [theirs] = addTiles(tiles()[1] as Element, 1, theirId)
    await youtubeChanges()

    expect(pillBeside(own as Element)).toEqual(thePill)
    expect(pillHostsIn(theirs as Element)).toEqual([])
    expect(uploadsReads()).toEqual([channelId])
  })

  test('a move to the home feed takes the pills down, though YouTube keeps the page in the document', async () => {
    await showPage({ uploads: mine([...ids, ...homeMine]), morePagePills: true })
    expect(pilled()).toHaveLength(ids.length)
    document.querySelector('ytd-browse')?.setAttribute('hidden', '')
    drawFrom('home-feed', 'ytd-browse[page-subtype="home"]:not([hidden])')

    await moveTo('/')

    expect(pilled()).toEqual([])
    expect(pilledIds(homeTiles())).toHaveLength(2)
  })
})

describe("a playlist page in a signed-in browser's layout, as YouTube changes it", () => {
  const ids = ['ownplayl001', 'ownplayl003', 'ownplayl005']

  beforeEach(() => load('playlist-signed-in'))

  const rows = () => [...document.querySelectorAll('ytd-playlist-video-renderer')]
  const rowOf = (id: string) => rows().find((row) => tileId(row) === id) as Element
  const pilled = () => rows().filter((row) => pillHostsIn(row).length > 0)
  const infoOf = (row: Element) => row.querySelector('[id="video-info"]') as Element

  test("a pill stands between YouTube's view count and its dot, before the date", async () => {
    await showPage({ uploads: mine(ids), morePagePills: true })

    for (const id of ids)
      expect([...infoOf(rowOf(id)).children].map(({ localName }) => localName)).toEqual([
        'span',
        'div',
        'span',
        'span',
      ])
  })

  test("another channel's video in the creator's own playlist shows no pill, though its row stands among theirs", async () => {
    const theirs = rowOf('ownplayl002')
    pointTileAt(theirs, theirId(1))
    theirs.querySelector('a[href^="/@"]')?.setAttribute('href', '/@sample_channel_2')

    await showPage({ uploads: mine(ids), morePagePills: true })

    expect(pillHostsIn(theirs)).toEqual([])
    expect(pilled().map(tileId)).toEqual(ids)
  })

  test("the creator moving a row leaves one pill on each of their videos, in the list's new order", async () => {
    await showPage({ uploads: mine(ids), morePagePills: true })

    const first = rows()[0] as Element
    first.parentElement?.append(first)
    await youtubeChanges()

    expect(rows().map(tileId).at(-1)).toBe('ownplayl001')
    expect(pilled().map(tileId)).toEqual(['ownplayl003', 'ownplayl005', 'ownplayl001'])
    expect(hosts()).toHaveLength(ids.length)
    for (const row of pilled()) expect(pillBeside(row)).toEqual(thePill)
  })

  // YouTube may keep the rows and draw other videos in them, with the info line drawn anew or kept.
  test.each([
    ['with their info lines drawn anew', true],
    ['with their info lines kept', false],
  ])(
    'rows YouTube reuses for a new order, %s, each show the pill of the video they now show',
    async (_, anew) => {
      await showPage({ uploads: mine(ids), morePagePills: true })
      const order = ['ownplayl004', 'ownplayl005', 'ownplayl002', 'ownplayl003', 'ownplayl001']

      rows().forEach((row, place) => {
        pointTileAt(row, order[place] as string)
        const line = infoOf(row)
        if (anew) line.replaceChildren(...line.querySelectorAll('span'))
      })
      await youtubeChanges()

      expect(pilled().map(tileId)).toEqual(['ownplayl005', 'ownplayl003', 'ownplayl001'])
      for (const row of pilled()) expect(pillBeside(row)).toEqual(thePill)
      expect(hosts()).toHaveLength(ids.length)
    },
  )

  test('a row whose info line is not a view count, a dot and a date shows no pill', async () => {
    for (const span of [...infoOf(rowOf('ownplayl003')).children].slice(1)) span.remove()
    infoOf(rowOf('ownplayl005')).lastElementChild?.remove()

    await showPage({ uploads: mine(ids), morePagePills: true })

    expect(pilled().map(tileId)).toEqual(['ownplayl001'])
  })
})

test("the flag is not asked for on a home feed with no Shorts shelf, the watch page, the subscriptions feed's Shorts page or a hashtag's Shorts tab, and is once the creator moves to the hashtag's videos", async () => {
  for (const [name, url] of [
    ['home-feed', '/'],
    ['watch', undefined],
    ['subscriptions', '/feed/subscriptions/shorts'],
    ['hashtag', '/hashtag/sample/shorts'],
  ] as const) {
    load(name, url)
    await showPage({ uploads: mine([...homeMine, ...sidebarMine]), morePagePills: true })
    expect(flagAsks()).toEqual([])
    if (name !== 'hashtag') stop()
  }
  // The hashtag's tab of videos, a move away from its Shorts tab, is one that asks.
  await moveTo('/hashtag/sample')
  expect(flagAsks()).toHaveLength(1)
})

test.each([
  ['the subscriptions feed', 'subscriptions', 5],
  ['the history page', 'history', 4],
] as const)(
  "a Short of the creator's on %s shows no pill, and their videos do",
  async (_, name, videos) => {
    load(name)
    await showPage({ uploads: mine(savedVideoIds(name)), morePagePills: true })

    const shorts = [...document.querySelectorAll('a[href^="/shorts/"]')]
    expect(shorts.length).toBeGreaterThan(0)
    expect(hosts()).toHaveLength(videos)
    expect(lockupsIn(document.body).filter((tile) => pillBeside(tile))).toHaveLength(videos)
  },
)

test("a playlist among a hashtag page's tiles shows no pill, though its first video is the creator's", async () => {
  load('hashtag')
  const [tile] = document.querySelectorAll('ytd-rich-grid-media')
  // The save holds none. YouTube draws the playlist's own thumbnail hidden in every video's tile.
  tile?.querySelector('ytd-playlist-thumbnail')?.removeAttribute('hidden')

  await showPage({ uploads: mine(['hashtagv001', 'hashtagv002']), morePagePills: true })

  expect(hosts()).toHaveLength(1)
  expect(pillHostsIn(tile as Element)).toEqual([])
})

describe("the watch page's sidebar", () => {
  beforeEach(() => load('watch'))

  test("each of the creator's tiles shows the pill though no tile carries a channel link, and no other tile shows one", async () => {
    await showPage({ uploads: mine(sidebarMine) })

    expect(sidebarTiles()).toHaveLength(20)
    for (const tile of sidebarTiles())
      expect(tile.querySelector('a[href^="/@"], a[href^="/channel/"]')).toBeNull()
    expect(pilledIds(sidebarTiles()).sort()).toEqual([...sidebarMine].sort())
    for (const tile of sidebarTiles())
      if (sidebarMine.includes(tileId(tile))) expect(pillBeside(tile)).toEqual(thePill)
    expect(hosts()).toHaveLength(3)
  })

  test("a sidebar tile's pill is a row of its own directly under the view count's metadata row, not inside it and not the view count's sibling, as one more of YouTube's rows, so a narrow tile does not break it", async () => {
    await showPage({ uploads: mine(sidebarMine) })

    const pilled = sidebarTiles().filter((tile) => sidebarMine.includes(tileId(tile)))
    expect(pilled).toHaveLength(3)
    for (const tile of pilled) {
      const row = viewCountRowOf(tile) as Element
      expect(row).not.toBeNull()
      const host = row.nextElementSibling
      expect(host?.matches('[data-stillstats-surface="feed"]')).toBe(true)
      expect(pillHostsIn(tile)).toEqual([host])
      expect(row.querySelector('[data-stillstats-surface]')).toBeNull()
      expect(viewCountOf(tile)?.nextElementSibling).not.toBe(host)
      expect(pillBeside(tile)).toEqual(thePill)
    }
  })

  test("a sidebar tile's pill row is a block, has no separator before it and no capsule around it, and its pill does not wrap", async () => {
    await showPage({ uploads: mine(sidebarMine) })

    const pilled = sidebarTiles().filter((tile) => sidebarMine.includes(tileId(tile)))
    expect(pilled).toHaveLength(3)
    for (const tile of pilled) {
      const host = hostBeside(tile)
      expect(host).toBeDefined()
      expect(declaredFor(host, ':host')?.getPropertyValue('display')).toBe('block')
      expect(separatorOf(tile)).toBeUndefined()
      expect(host?.shadowRoot?.querySelector('.separator')).toBeNull()
      expect(declaredFor(host, '.pill')?.getPropertyValue('white-space')).toBe('nowrap')
      expect(capsuleOf(host)).toEqual([])
    }
  })
})

describe('what the feed asks', () => {
  test("each held channel's uploads are read once under its own channel id, and each tile shows its own channel's figure", async () => {
    const [mineId, theirsId] = homeMine as [string, string]

    await showPage({
      channels: [nick, someoneElse],
      uploads: {
        [channelId]: uploadsOf([mineId], { engagedViews: () => 334_212 }),
        [someoneElse.youtubeChannelId]: uploadsOf([theirsId], { engagedViews: () => 12_000 }),
      },
    })

    const tileOf = (id: string) => homeTiles().find((tile) => tileId(tile) === id) as Element
    expect(pillBeside(tileOf(mineId))?.text).toBe('334K engaged views')
    expect(pillBeside(tileOf(theirsId))?.text).toBe('12K engaged views')
    expect(uploadsReads()).toEqual([channelId, someoneElse.youtubeChannelId])
  })

  test('a feed with no tile to match reads nothing', async () => {
    for (const tile of homeTiles()) tile.remove()

    await showPage({ uploads: mine(homeMine) })

    expect(asked?.filter(({ type }) => type !== 'usage-event')).toEqual([])
  })
})

describe('the feed as the creator scrolls', () => {
  test('tiles YouTube appends get their pill with no new request, and one not among the uploads none', async () => {
    await showPage({ uploads: mine([...homeMine, ...moreMine]) })
    const before = asked?.length

    const added = addTiles(homeTiles()[0] as Element, 4)
    const [notMine] = addTiles(homeTiles()[0] as Element, 1, theirId)
    await youtubeChanges()
    await youtubeChanges()

    for (const tile of added) expect(pillBeside(tile)).toEqual(thePill)
    expect(pillHostsIn(notMine as Element)).toEqual([])
    expect(asked?.length).toBe(before)
    expect(uploadsReads()).toEqual([channelId])
  })

  test('a tile whose view count YouTube takes away, as it does for a video gone live, loses its pill', async () => {
    await showPage({ uploads: mine(homeMine) })
    const [first, second] = homeTiles().filter((tile) => homeMine.includes(tileId(tile)))

    viewCountOf(first as Element)?.remove()
    expect(pillHostsIn(first as Element)).toHaveLength(1)
    await youtubeChanges()

    expect(pillHostsIn(first as Element)).toEqual([])
    expect(pillBeside(second as Element)).toEqual(thePill)
  })

  test("a tile YouTube points at another video loses its pill, and shows the new one's when that is the creator's", async () => {
    await showPage({
      uploads: mine([...homeMine, otherId(0)]),
      answer: { engagedViews: (id) => (id === otherId(0) ? 12_000 : 334_212) },
    })
    const [first, second] = homeTiles().filter((tile) => homeMine.includes(tileId(tile)))

    pointTileAt(first as Element, otherId(0))
    pointTileAt(second as Element, theirId(0))
    await youtubeChanges()

    expect(pillHostsIn(first as Element)).toHaveLength(1)
    expect(pillBeside(first as Element)?.text).toBe('12K engaged views')
    expect(pillHostsIn(second as Element)).toEqual([])
  })

  test("a tile YouTube points at another channel's video while the uploads read is out shows no pill", async () => {
    const held = holdUploads()
    held.hold()
    await showPage({ uploads: mine(homeMine), through: held.through })
    const [first, second] = homeTiles().filter((tile) => homeMine.includes(tileId(tile)))
    expect(hosts()).toEqual([])

    pointTileAt(first as Element, theirId(0))
    const drawn = pillsDrawnIn(first as Element)
    held.release()
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(drawn()).toEqual([])
    expect(pillBeside(second as Element)).toEqual(thePill)
  })

  test('a read that lands after the creator left the feed draws no pill, even for a moment', async () => {
    const held = holdUploads()
    held.hold()
    await showPage({ uploads: mine(homeMine), through: held.through })
    const drawn = pillsDrawnIn(homeGrid() as Element)

    urlMovesTo(`/channel/${channelId}/videos`)
    held.release()
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(drawn()).toEqual([])
    expect(hosts()).toEqual([])
  })

  test("a move from the home feed to search reads the uploads again and shows search's pills, taking the home feed's down", async () => {
    drawFrom('search', 'ytd-search')
    await showPage({ uploads: mine([...homeMine, ...searchMine]) })
    expect(pilledIds(homeTiles())).toHaveLength(2)

    await moveTo('/results?search_query=payload')

    expect(uploadsReads()).toEqual([channelId, channelId])
    expect(pilledIds(searchResults())).toHaveLength(7)
    expect(pilledIds(homeTiles())).toEqual([])
    expect(homeTiles()).toHaveLength(20)
  })
})

describe('events', () => {
  const shown = shownOn('feed', { fromCache: false })
  const missing = { name: 'extension_surface_missing', surface: 'feed' }

  test.each([true, false])(
    'a pill the background answers 1,200 ms after the pass found the results asks for extension_surface_shown with ms 1200 and fromCache %s, once, and no ID',
    async (fromCache) => {
      load('search')
      await showPage({
        uploads: mine(searchMine),
        answer: { fromCache },
        through: uploadsAnsweredAfter(1_200),
      })
      await youtubeChanges()

      expect(events()).toEqual([
        { name: 'extension_surface_shown', surface: 'feed', ms: 1_200, fromCache },
      ])
    },
  )

  test('one extension_surface_shown per navigation, however many passes and scrolls, and one again after a move', async () => {
    load('search')
    await showPage({ uploads: mine([...searchMine, ...moreMine]) })
    addTiles(searchResults()[0] as Element, 3)
    await youtubeChanges()
    await youtubeChanges()

    expect(events()).toEqual([shown])

    await moveTo('/results?search_query=payload+cms')

    expect(events()).toEqual([shown, shown])
  })

  test("the home feed as saved, which holds none of the creator's videos, sends no event and shows no pill", async () => {
    await showPage({ uploads: mine(savedVideoIds('channel-videos')) })

    expect(uploadsReads()).toEqual([channelId])
    expect(hosts()).toEqual([])
    expect(events()).toEqual([])
  })

  test.each([
    ['a channels read that finds the creator signed out', { channels: { state: 'signed-out' } }],
    ['a failed uploads read', { uploads: { [channelId]: { state: 'failed' } } }],
    [
      'a refused uploads read',
      { uploads: { [channelId]: { state: 'refused', refusal: 'quota_reserved' } } },
    ],
    [
      'an answer whose matches all await processing',
      { uploads: mine(homeMine), answer: { awaiting: homeMine } },
    ],
  ] satisfies [string, Partial<Parameters<typeof showPage>[0]>][])(
    '%s shows no pill and sends no event: the feed is there, so it is placed',
    async (_, options) => {
      await showPage({ uploads: mine(homeMine), ...options })

      expect(hosts()).toEqual([])
      expect(events()).toEqual([])
    },
  )

  test.each([
    ['the home feed', 'home-feed', 'ytd-rich-grid-renderer'],
    ['search results', 'search', 'ytd-section-list-renderer'],
    ['the watch page', 'watch', 'ytd-watch-next-secondary-results-renderer'],
  ] as const)(
    '%s whose tile container is not there sends one extension_surface_missing',
    async (_, name, container) => {
      load(name)
      for (const element of document.querySelectorAll(container)) element.remove()

      await showPage({ uploads: mine([...homeMine, ...searchMine, ...sidebarMine]) })
      await youtubeChanges()

      expect(events()).toEqual([missing])
      expect(uploadsReads()).toEqual([])
    },
  )
})

/** Every line the Studio surfaces show, none of which a public page shows. */
const lineTexts = [
  surfaceText.signIn,
  surfaceText.channelNotInStillstats,
  surfaceText.connect,
  surfaceText.reconnect,
  surfaceText.allowAccess,
  surfaceText.tryAgain,
  surfaceText.notProcessed,
]

describe('no pill', () => {
  test('a video the answer leaves out and one awaiting processing show no pill while the others do, and no line shows', async () => {
    load('search')
    const [left, awaiting, ...rest] = searchMine as [string, string, ...string[]]

    await showPage({
      uploads: mine([awaiting, ...rest]),
      answer: { awaiting: [awaiting] },
    })

    expect(pilledIds(searchResults()).sort()).toEqual([...rest].sort())
    for (const id of [left, awaiting]) {
      const tile = searchResults().find((result) => tileId(result) === id) as Element
      expect(pillHostsIn(tile)).toEqual([])
    }
    const text = hosts()
      .map((host) => host.shadowRoot?.textContent ?? '')
      .join(' ')
    for (const line of lineTexts) expect(text).not.toContain(line)
  })
})

describe('leaving and moving', () => {
  test.each([`/channel/${channelId}/videos`, '/shorts/ownshort001', '/feed/you'])(
    'a move from the home feed to %s takes the pills down, the feed being off there',
    async (path) => {
      await showPage({ uploads: mine(homeMine) })
      expect(hosts()).toHaveLength(2)

      await moveTo(path)

      expect(hosts()).toEqual([])
      expect(events()).toEqual([shownOn('feed', { fromCache: false })])
    },
  )

  test("a move from the watch page to the home feed takes the sidebar's pills down at once, while the next read is out, though YouTube keeps the sidebar in the document", async () => {
    load('watch')
    drawFrom('home-feed', 'ytd-browse[page-subtype="home"]:not([hidden])')
    const held = holdUploads()
    await showPage({ uploads: mine([...sidebarMine, ...homeMine]), through: held.through })
    expect(pilledIds(sidebarTiles())).toHaveLength(3)

    held.hold()
    urlMovesTo('/')
    await vi.advanceTimersByTimeAsync(passEveryMs)

    expect(held.out()).toBe(1)
    expect(hosts()).toEqual([])
    expect(sidebarTiles()).toHaveLength(20)

    held.release()
    await vi.advanceTimersByTimeAsync(giveUpAfterMs)

    expect(uploadsReads()).toEqual([channelId, channelId])
    expect(pilledIds(homeTiles())).toHaveLength(2)
    expect(pilledIds(sidebarTiles())).toEqual([])
  })

  test.each([
    [
      'watch page to the next, in the sidebar',
      'watch',
      '/watch?v=abcdefghijk',
      sidebarMine,
      sidebarTiles,
    ],
    [
      'search to the next, in the results',
      'search',
      '/results?search_query=payload+cms',
      searchMine,
      searchResults,
    ],
  ] as const)(
    "a move from one %s, takes the creator's pills off the tiles YouTube points at other channels' videos while the next read is out, and keeps the pill of a tile still linking the creator's video",
    async (_, name, to, ids, tilesOn) => {
      load(name)
      const held = holdUploads()
      await showPage({ uploads: mine(ids), through: held.through })
      const [kept, ...repointed] = tilesOn().filter((tile) => ids.includes(tileId(tile)))
      expect(pilledIds(tilesOn())).toHaveLength(ids.length)

      held.hold()
      urlMovesTo(to)
      await vi.advanceTimersByTimeAsync(passEveryMs)
      for (const [index, tile] of repointed.entries()) pointTileAt(tile, theirId(index))
      await vi.advanceTimersByTimeAsync(passEveryMs * 4)

      expect(held.out()).toBe(1)
      expect(
        tilesOn()
          .filter((tile) => pillHostsIn(tile).length > 0)
          .map(tileId),
      ).toEqual([tileId(kept as Element)])
    },
  )
})
describe('a pill drawn after YouTube redraws the results during the uploads read', () => {
  const others = Array.from({ length: 50 }, (_, index) => otherId(index))
  const pointEveryResultElsewhere = () => {
    for (const [index, tile] of [
      ...searchResults(),
      ...watchAgainTiles(),
      ...searchLockups(),
    ].entries())
      pointTileAt(tile, otherId(index))
  }

  test("YouTube pointing every result at another of the creator's videos reports the time from the pass that found the results", async () => {
    load('search')
    await showPage({
      uploads: mine([...searchMine, ...others]),
      through: changedDuringFirstRead(pointEveryResultElsewhere),
    })

    expect(pilledIds(searchResults()).length).toBeGreaterThan(0)
    expect(events()).toEqual([
      shownOn('feed', { ms: expect.toSatisfy((ms: number) => ms >= 1_200), fromCache: false }),
    ])
  })

  test("YouTube pointing one result at the creator's video, beside results of another channel's videos, is timed from the pass that draws it", async () => {
    load('search')
    await showPage({
      uploads: mine([otherId(0)]),
      through: changedDuringFirstRead(() => pointTileAt(searchResults()[0] as Element, otherId(0))),
    })

    expect(pilledIds(searchResults())).toEqual([otherId(0)])
    expect(events()).toEqual([
      shownOn('feed', { ms: expect.toSatisfy((ms: number) => ms < 1_200), fromCache: false }),
    ])
  })

  test("with a second held channel's read failing a failed read's keep after the first's, a redraw during the reads is not the figure's start", async () => {
    load('search')
    const { uploads, shownMs } = failingAcrossTheKeep(
      [channelId, someoneElse.youtubeChannelId],
      pointEveryResultElsewhere,
      [...searchMine, ...others],
    )
    await showPage({ channels: [nick, someoneElse], uploads })
    await vi.advanceTimersByTimeAsync(signedInReadKeptMs)

    expect(pilledIds(searchResults()).length).toBeGreaterThan(0)
    expect(events().filter(({ name }) => name === 'extension_surface_shown')).toEqual([
      shownOn('feed', { ms: shownMs, fromCache: false }),
    ])
  })
})
