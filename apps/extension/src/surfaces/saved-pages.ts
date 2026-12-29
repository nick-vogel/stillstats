// The saved youtube.com and Studio pages under test/fixtures, kept apart from testing.ts so a test
// that loads none of them imports no saved page (lint/test-limits.mjs follows relative imports, and
// finds a saved page by the folder names written out below).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The saved youtube.com pages in `test/fixtures/youtube`, by file name without `.html`. */
export type YouTubePage =
  | 'channel-videos'
  | 'channel-home'
  | 'channel-shorts'
  | 'channel-streams'
  | 'watch'
  | 'home-feed'
  | 'search'
  | 'shorts-player'
  | 'playlist'
  | 'playlist-signed-in'
  | 'hashtag'
  | 'subscriptions'
  | 'history'
  | 'home-feed-shorts'

/** The saved Studio pages in `test/fixtures/studio`, by file name without `.html`. */
export type StudioPage =
  | 'content-list'
  | 'content-list-videos'
  | 'content-list-shorts'
  | 'content-list-live'
  | 'dashboard'
  | 'video-analytics'
  | 'video-analytics-hub-7-days'
  | 'video-analytics-hub-28-days'
  | 'video-analytics-hub-90-days'
  | 'video-analytics-hub-first-24-hours'
  | 'video-analytics-hub-since-published'

interface ParsedFixture {
  readonly html: string
  readonly url: string
  readonly root: HTMLElement
}

const parsedCache = new Map<string, ParsedFixture>()

function parsedFixture(path: string): ParsedFixture {
  let cached = parsedCache.get(path)
  if (!cached) {
    const html = readFileSync(join(import.meta.dirname, path), 'utf8')
    const page = new DOMParser().parseFromString(html, 'text/html')
    cached = {
      html,
      url: /^<!-- (\S+) /.exec(html)?.[1] ?? '',
      root: page.documentElement,
    }
    parsedCache.set(path, cached)
  }
  return cached
}

const youTubeFixture = (name: YouTubePage) =>
  parsedFixture(`../../test/fixtures/youtube/${name}.html`)
const studioFixture = (name: StudioPage) => parsedFixture(`../../test/fixtures/studio/${name}.html`)

function load({ url, root }: ParsedFixture): string {
  document.replaceChild(document.importNode(root, true), document.documentElement)
  return url
}

/**
 * Puts the saved youtube.com page in the jsdom document, as Chrome drew it, and answers the URL it
 * was saved from, which the first line of each fixture records.
 */
export const loadYouTubePage = (name: YouTubePage): string => load(youTubeFixture(name))

/** `loadYouTubePage` for a saved Studio page. */
export const loadStudioPage = (name: StudioPage): string => load(studioFixture(name))

/** The URL a saved Studio page was saved from. */
export const studioPageUrl = (name: StudioPage): string => studioFixture(name).url

function savedElement({ url, root }: ParsedFixture, selector: string): Element {
  const element = root.querySelector(selector)
  if (!element) throw new Error(`No ${selector} in the page saved from ${url}`)
  return document.importNode(element, true)
}

/** Returns a fresh clone of the first element matching `selector` in a saved youtube.com page. */
export const savedYouTubeElement = (name: YouTubePage, selector: string): Element =>
  savedElement(youTubeFixture(name), selector)

/** `savedYouTubeElement` for a saved Studio page. */
export const savedStudioElement = (name: StudioPage, selector: string): Element =>
  savedElement(studioFixture(name), selector)

/** The ids of every video and Short a saved youtube.com page links, each once, in page order. */
export function savedVideoIds(name: YouTubePage): string[] {
  const { html } = youTubeFixture(name)
  const ids = [...html.matchAll(/href="\/(?:watch\?v=|shorts\/)([\w-]{11})/g)].map(
    ([, id]) => id as string,
  )
  return [...new Set(ids)]
}
