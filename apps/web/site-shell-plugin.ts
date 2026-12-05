import { readReleaseContent } from '@creator-analytics/releases'
import { siteShell, siteShellSources } from '@creator-analytics/site/shell'
import type { Plugin } from 'vite'

const moduleId = 'virtual:site-shell'
const resolvedId = `\0${moduleId}`

/**
 * Serves `virtual:site-shell`, whose default export is the site's header and footer as the site's
 * own pages carry them, expanded from the site's partials at build time with the footer's Releases
 * link filled from the release content at `root` (stillstats#240). The signed-out screen shows
 * them, so the site and the app keep one copy of each.
 */
export function buildSiteShell(root: string): Plugin {
  return {
    name: 'build-site-shell',
    resolveId(id) {
      return id === moduleId ? resolvedId : undefined
    },
    load(id) {
      if (id !== resolvedId) return undefined
      // The partials sit outside the web app's folder, so `vite dev` watches them only when told.
      for (const source of siteShellSources()) this.addWatchFile(source)
      return `export default ${JSON.stringify(siteShell(readReleaseContent(root).releases))}`
    },
  }
}
