import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Release } from '@creator-analytics/releases'
import { footerLinkDirective, releasesFooterLinkOf } from './release-pages.ts'

const root = fileURLToPath(new URL('.', import.meta.url))

const includeDirective = /<!-- include (\S+) -->/g

/**
 * Replaces each include directive with the named file under the site's folder, itself expanded.
 * The site's pages and the web app's signed-out screen both get their header and footer this way,
 * so the partials are the one copy of each (stillstats#240).
 */
export function expandIncludes(html: string): string {
  return html.replace(includeDirective, (_, path: string) =>
    // Whitespace between an included file's tags would read as a space in the page's text, so an
    // icon inside a link would open a gap before the punctuation after it.
    expandIncludes(
      readFileSync(root + path, 'utf8')
        .trim()
        .replace(/>\s+</g, '><'),
    ),
  )
}

/** The site's header and footer, as every site page carries them. */
export interface SiteShell {
  header: string
  footer: string
}

/**
 * The header and footer partials expanded as a site page's build expands them, the footer's
 * Releases link filled from `releases`, for a page the site's build does not make: the web app's
 * signed-out screen (stillstats#240).
 */
export function siteShell(releases: readonly Release[]): SiteShell {
  const partial = (name: string) =>
    expandIncludes(`<!-- include partials/${name}.html -->`).replaceAll(
      footerLinkDirective,
      releasesFooterLinkOf(releases),
    )
  return { header: partial('header'), footer: partial('footer') }
}

/**
 * Every file the header and footer are expanded from, the partials and the icons they include, so
 * a dev server outside the site can watch them and serve a changed partial without a restart.
 */
export function siteShellSources(): string[] {
  return ['partials/', 'icons/'].flatMap((folder) =>
    readdirSync(root + folder)
      .filter((file) => file.endsWith('.html') || file.endsWith('.svg'))
      .map((file) => root + folder + file),
  )
}
