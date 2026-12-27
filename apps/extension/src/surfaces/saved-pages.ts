// The saved youtube.com pages under test/fixtures/youtube, kept apart from testing.ts so a test
// that loads none of them imports no saved page (lint/test-limits.mjs follows relative imports).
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
  | 'hashtag'

interface ParsedFixture {
  readonly html: string
  readonly url: string
  readonly root: HTMLElement
}

const parsedCache = new Map<YouTubePage, ParsedFixture>()

function parsedFixture(name: YouTubePage): ParsedFixture {
  let cached = parsedCache.get(name)
  if (!cached) {
    const html = readFileSync(
      join(import.meta.dirname, `../../test/fixtures/youtube/${name}.html`),
      'utf8',
    )
    const page = new DOMParser().parseFromString(html, 'text/html')
    cached = {
      html,
      url: /^<!-- (\S+) /.exec(html)?.[1] ?? '',
      root: page.documentElement,
    }
    parsedCache.set(name, cached)
  }
  return cached
}

/**
 * Puts the saved youtube.com page in the jsdom document, as Chrome drew it, and answers the URL it
 * was saved from, which the first line of each fixture records.
 */
export function loadYouTubePage(name: YouTubePage): string {
  const { url, root } = parsedFixture(name)
  document.replaceChild(document.importNode(root, true), document.documentElement)
  return url
}

/** Returns a fresh clone of the first element matching `selector` in a saved youtube.com page. */
export function savedYouTubeElement(name: YouTubePage, selector: string): Element {
  const element = parsedFixture(name).root.querySelector(selector)
  if (!element) throw new Error(`No ${selector} in saved youtube.com page ${name}`)
  return document.importNode(element, true)
}

/** The ids of every video and Short a saved youtube.com page links, each once, in page order. */
export function savedVideoIds(name: YouTubePage): string[] {
  const fixture = readFileSync(
    join(import.meta.dirname, `../../test/fixtures/youtube/${name}.html`),
    'utf8',
  )
  const ids = [...fixture.matchAll(/href="\/(?:watch\?v=|shorts\/)([\w-]{11})/g)].map(
    ([, id]) => id as string,
  )
  return [...new Set(ids)]
}
