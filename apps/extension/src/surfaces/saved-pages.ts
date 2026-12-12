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

/**
 * Puts the saved youtube.com page in the jsdom document, as Chrome drew it, and answers the URL it
 * was saved from, which the first line of each fixture records.
 */
export function loadYouTubePage(name: YouTubePage): string {
  const fixture = readFileSync(
    join(import.meta.dirname, `../../test/fixtures/youtube/${name}.html`),
    'utf8',
  )
  const page = new DOMParser().parseFromString(fixture, 'text/html')
  document.replaceChild(document.importNode(page.documentElement, true), document.documentElement)
  return /^<!-- (\S+) /.exec(fixture)?.[1] ?? ''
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
