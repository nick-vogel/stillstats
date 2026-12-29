import { readReleaseContent, releasePagePath } from '@creator-analytics/releases'
import type { Plugin } from 'vite'
import type { BuiltHighlight, NewestHighlight } from './src/whats-new.ts'

const highlightsId = 'virtual:highlights'
const newestId = 'virtual:newest-highlight'
const resolved = new Map([highlightsId, newestId].map((id) => [`\0${id}`, id]))

/** Every highlight in the release content at `root`, newest release first, as the build hands it over. */
function highlightsAt(root: string): BuiltHighlight[] {
  const { releases, highlights } = readReleaseContent(root)
  // Each highlight's release is one of the releases read, so every lookup finds its day.
  const dayOf = new Map(releases.map(({ version, date }) => [version, date]))
  return highlights.map(({ name, title, html, release, screen }) => ({
    name,
    title,
    html,
    release,
    releaseDate: dayOf.get(release) as string,
    releasePath: releasePagePath(release),
    ...(screen === undefined ? {} : { screen }),
  }))
}

/**
 * Serves two modules from the release content at `root`, read at build time, on the build's own
 * machine, so no markdown code reaches the browser, and a note or highlight that breaks a rule
 * throws here, which fails the build:
 *
 * - `virtual:highlights`, whose default export is every highlight, newest release first, as data:
 *   each one's title, its description as the HTML the release content package wrote, its release,
 *   that release's day and page, and its screen when it has one. Only the lazy "What's new" screen
 *   imports it, so the titles and descriptions stay out of the web app's initial JavaScript, which
 *   every release's highlights would otherwise grow.
 * - `virtual:newest-highlight`, whose default export is the newest highlight's release and that
 *   release's day, or null with no highlight: all the banner and the saved marker read.
 */
export function buildHighlights(root: string): Plugin {
  return {
    name: 'build-highlights',
    resolveId(id) {
      return resolved.has(`\0${id}`) ? `\0${id}` : undefined
    },
    load(id) {
      const module = resolved.get(id)
      if (module === undefined) return undefined
      const highlights = highlightsAt(root)
      if (module === highlightsId) return `export default ${JSON.stringify(highlights)}`
      const [newest] = highlights
      const data: NewestHighlight | null =
        newest === undefined ? null : { release: newest.release, releaseDate: newest.releaseDate }
      return `export default ${JSON.stringify(data)}`
    },
  }
}
