// Limits: these tests read the HTML and CSS the build writes, and run no script. They cannot prove
// that the homepage's and the tool page's sign-in buttons reach Google, that OpenPanel receives the
// page views and `sign_in_clicked` with its `source`, or the web app's agreement notice, which
// React renders and no tool here can render. Nick checks all three on the deployed product. No tool
// here evaluates a media query either, so no test covers the light and dark modes: Nick checks both
// in a real browser.
// The dev-server test proves that the font URLs the dev server's stylesheet names answer as fonts,
// not what the browser draws with them.
// The structured data tests read the homepage's and the tool page's graphs' shape and values, not
// whether Google accepts them. Nick runs the deployed homepage and tool page through Google's Rich
// Results Test and the Schema Markup Validator, and expects no rich result for the homepage, since
// its graph states no rating (creator-analytics#253).
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { maxComparedCurves, productOrigin } from '@creator-analytics/api-types'
import { listedChannel } from '@creator-analytics/api-types/testing'
import { test } from '@creator-analytics/database/testing'
import { purgeDateOf, slotsPerBlock } from '@creator-analytics/entitlements'
import { readReleaseContent } from '@creator-analytics/releases'
import { fixtureContentRoot, markdownParserMarkers } from '@creator-analytics/releases/testing'
import { fontsDirectory as thumbnailPreviewFonts } from '@creator-analytics/thumbnail-preview/fonts'
import { ALLOWED_COPY_NUMBERS } from '@creator-analytics/thumbnail-preview/sizes'
import {
  avoidedColoursNear,
  coloursIn,
  declarationsIn,
  fontLicenceFiles,
  fontUrlsIn,
  responsesTo,
  withoutImports,
} from '@creator-analytics/visual-system/testing'
import { build, createServer } from 'vite'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test as testWithoutDatabase,
  vi,
} from 'vitest'
import { startApi } from '../../api/test/start-api.ts'
import { apiOriginOf, hostOriginsOf, manifestOf } from '../../extension/src/manifest.ts'
import { type PopupLink, type PopupRead, popupViewOf } from '../../extension/src/popup.ts'
import { settingsName } from '../../web/src/settings-name.ts'
import { themeCopyKey } from '../../web/src/theme.ts'
import { siteShell } from '../shell.ts'

const notFoundPath = '/no-such-page'

const siteDirectory = fileURLToPath(new URL('..', import.meta.url))

let siteRoot = ''
let cachedBuiltPages: { path: string; html: string }[] = []
const tempDirs: string[] = []

/**
 * Every page a site build holds but the not-found page, in any folder, by the clean path the API
 * serves it at: a folder's index.html at the folder, any other page at its path without `.html`.
 */
async function pagesAtCleanPaths(root = siteRoot): Promise<{ path: string; file: string }[]> {
  const files = (await readdir(root, { recursive: true }))
    .filter((file) => file.endsWith('.html') && file !== '404.html')
    .sort()
  return files.map((file) => {
    const page = file.slice(0, -'.html'.length)
    return { path: `/${page === 'index' ? '' : page.replace(/\/index$/, '/')}`, file }
  })
}

/** Every page a site build holds, the not-found page included, read directly from `root`. */
async function builtPagesIn(root = siteRoot): Promise<{ path: string; html: string }[]> {
  const entries = [...(await pagesAtCleanPaths(root)), { path: notFoundPath, file: '404.html' }]
  return Promise.all(
    entries.map(async ({ path, file }) => ({
      path,
      html: await readFile(join(root, file), 'utf8'),
    })),
  )
}

/** The site built into a new temporary folder, from the release notes under `contentRoot`. */
async function builtSite(contentRoot: string): Promise<string> {
  const outDir = await mkdtemp(join(tmpdir(), 'site-build-'))
  tempDirs.push(outDir)
  vi.stubEnv('RELEASE_CONTENT_ROOT', contentRoot)
  try {
    await build({ root: siteDirectory, logLevel: 'silent', build: { outDir, emptyOutDir: true } })
  } finally {
    vi.stubEnv('RELEASE_CONTENT_ROOT', fixtureContentRoot)
  }
  return outDir
}

function hrefsOf(html: string, rel: string): string[] {
  return [...html.matchAll(/<link\b[^>]*>/g)]
    .filter(([link]) => link.includes(`rel="${rel}"`))
    .map(([link]) => /\bhref="([^"]+)"/.exec(link)?.[1] ?? '')
}

/** Every local file the built pages link with `rel`, joined into one text. */
async function builtLinks(
  pages: { html: string }[],
  rel: string,
  root = siteRoot,
): Promise<string> {
  const hrefs = new Set(pages.flatMap(({ html }) => hrefsOf(html, rel)))
  const files = [...hrefs].map((href) => readFile(join(root, href.replace(/^\//, '')), 'utf8'))
  return (await Promise.all(files)).join('\n')
}

async function siteOwnSheet(): Promise<string> {
  const sheets = ['../src/shell.css', '../src/styles.css']
  const read = await Promise.all(
    sheets.map((sheet) => readFile(new URL(sheet, import.meta.url), 'utf8')),
  )
  return withoutImports(read.join('\n'))
}

function elementOf(html: string, tag: string, id?: string): string {
  const opening = id === undefined ? `<${tag}\\b` : `<${tag}\\b[^>]*\\bid="${id}"`
  return new RegExp(`${opening}[\\s\\S]*?</${tag}>`).exec(html)?.[0] ?? ''
}

function homepageOf(pages = cachedBuiltPages): string {
  return pages.find(({ path }) => path === '/')?.html ?? ''
}

/** A PNG's width and height, which its IHDR chunk holds as big-endian numbers at bytes 16 and 20. */
function pngSizeOf(file: DataView): { width: number; height: number } {
  return { width: file.getUint32(16), height: file.getUint32(20) }
}

/** An attribute value with its HTML character references decoded, as a browser reads it. */
function decodedOf(value: string): string {
  return value.replace(
    /&(?:#(\d+)|#x([\da-f]+)|(amp|quot|apos|lt|gt));/gi,
    (_, decimal, hex, name) => {
      if (decimal !== undefined) return String.fromCodePoint(Number(decimal))
      if (hex !== undefined) return String.fromCodePoint(Number.parseInt(hex, 16))
      return (
        { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[(name as string).toLowerCase()] ?? ''
      )
    },
  )
}

function metasOf(html: string): Record<string, string>[] {
  return [...html.matchAll(/<meta\b[^>]*>/g)].map(([meta]) =>
    Object.fromEntries(
      [...meta.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name = '', value = '']) => [
        name,
        decodedOf(value),
      ]),
    ),
  )
}

function metaContentsOf(html: string, key: string): string[] {
  return metasOf(html)
    .filter((meta) => meta.name === key || meta.property === key)
    .map((meta) => meta.content ?? '')
}

function titleOf(html: string): string {
  return decodedOf(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '')
}

function attributeOf(attrs: string, name: string): string | null {
  const value = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1]
  return value === undefined ? null : decodedOf(value)
}

function siteNavOf(html: string): { wide: string; panel: string } {
  const nav = elementOf(elementOf(html, 'header'), 'nav')
  const menuButton = [...nav.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].find(
    ([, , inner = '']) => textOf(inner) === 'Menu',
  )
  const panelId = attributeOf(menuButton?.[1] ?? '', 'aria-controls') ?? ''
  const panel = elementOf(nav, 'div', panelId)
  return { wide: panel ? nav.replace(panel, '') : nav, panel }
}

function navLinksOf(html: string) {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attrs = '', inner = '']) => ({
    text: textOf(inner),
    href: attributeOf(attrs, 'href'),
    target: attributeOf(attrs, 'target'),
    rel: attributeOf(attrs, 'rel'),
    label: attributeOf(attrs, 'aria-label'),
    externalLinkIcon: /<svg class="icon" aria-hidden="true"[^>]*>[\s\S]*?d="M15 3h6v6"/.test(inner),
  }))
}

function textOf(html: string): string {
  let out = ''
  let inTag = false
  for (let i = 0; i < html.length; i += 1) {
    const ch = html[i]
    if (ch === '<') {
      inTag = true
    } else if (ch === '>') {
      inTag = false
    } else if (!inTag) {
      out += ch
    }
  }
  return out.replace(/\s+/g, ' ').trim()
}

function jsonLdBlocksOf(html: string): string[] {
  return [
    ...html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ].map(([, json = '']) => json)
}

function locsOf(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc = '']) => decodedOf(loc))
}

const clientIdInTheEnv = 'a-client-id-left-in-the-build-env'

beforeAll(async () => {
  vi.stubEnv('VITE_OPENPANEL_API_URL', 'https://openpanel.invalid')
  vi.stubEnv('VITE_OPENPANEL_CLIENT_ID', clientIdInTheEnv)
  vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public-key@glitchtip.invalid/1')
  siteRoot = await builtSite(fixtureContentRoot)
  cachedBuiltPages = await builtPagesIn(siteRoot)
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('seam 1: the API serves the site', () => {
  test('every site page answers at its clean path', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })

    for (const { path, file } of await pagesAtCleanPaths()) {
      const response = await fetch(`${origin}${path}`)

      expect({ path, status: response.status }).toEqual({ path, status: 200 })
      expect(await response.text()).toBe(await readFile(join(siteRoot, file), 'utf8'))
    }
  })

  test('a GET for a path with no page, outside /app, answers 404 with the not-found page', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })

    for (const path of [
      notFoundPath,
      '/channels/connect',
      '/application',
      '/404',
      '/index',
      '/index.html',
      '/404.html',
    ]) {
      const response = await fetch(`${origin}${path}`)

      expect({ path, status: response.status }).toEqual({ path, status: 404 })
      expect(await response.text()).toBe(await readFile(join(siteRoot, '404.html'), 'utf8'))
    }
  })

  testWithoutDatabase('no site page carries a robots meta tag', () => {
    for (const { path, html } of cachedBuiltPages) {
      expect({ path, robots: html.includes('<meta name="robots"') }).toEqual({
        path,
        robots: false,
      })
    }
  })

  // Cloudflare's Email Address Obfuscation rewrites a bare address and injects its own decode script
  // (which violates our strict CSP script-src 'self').
  testWithoutDatabase(
    "every email address on a site page sits inside Cloudflare's email_off markers",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const outside = html.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, '')

        expect({
          path,
          addresses: outside.match(
            /[\w.+-]+@(?!\d+(?:\.\d+)?x\.)(?:[a-z\d][\w-]*\.)+[a-z]{2,}\b/gi,
          ),
        }).toEqual({
          path,
          addresses: null,
        })
      }
    },
  )

  test('no response the site serves carries X-Robots-Tag', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })
    const requests: [string, RequestInit][] = [
      ...(await pagesAtCleanPaths()).map(({ path }): [string, RequestInit] => [path, {}]),
      [notFoundPath, {}],
      [notFoundPath, { method: 'POST' }],
      ['/og-image.png', {}],
      ['/favicon.svg', {}],
      ['/robots.txt', {}],
      ['/sitemap.xml', {}],
      ['/application', {}],
      ['/apiary', {}],
    ]

    for (const [path, init] of requests) {
      const response = await fetch(`${origin}${path}`, init)

      expect({ path, robots: response.headers.get('x-robots-tag') }).toEqual({
        path,
        robots: null,
      })
    }
  })

  test('every response from the web app and the API carries X-Robots-Tag: noindex', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })
    const requests: [string, RequestInit][] = [
      ['/app', {}],
      ['/app/', {}],
      ['/app/channels', {}],
      ['/health', {}],
      ['/api/me', {}],
      ['/api/auth/callback/google?code=forged&state=forged', { redirect: 'manual' }],
      ['/api/no-such-route', {}],
    ]

    for (const [path, init] of requests) {
      const response = await fetch(`${origin}${path}`, init)

      expect({ path, robots: response.headers.get('x-robots-tag') }).toEqual({
        path,
        robots: 'noindex',
      })
    }
  })
})

describe('seam 1: the page shell', () => {
  testWithoutDatabase(
    'the footer on every site page links /principles, /privacy, /terms and both user data policies',
    () => {
      const required = [
        '/principles',
        '/privacy',
        '/terms',
        'https://developers.google.com/terms/api-services-user-data-policy',
        'https://developer.chrome.com/docs/webstore/program-policies/limited-use',
      ]

      for (const { path, html } of cachedBuiltPages) {
        const footer = elementOf(html, 'footer')
        const links = required.filter((href) => footer.includes(`href="${href}"`))

        expect({ path, links }).toEqual({ path, links: required })
      }
    },
  )

  testWithoutDatabase(
    'the footer on every site page links every tool page the site serves',
    async () => {
      const toolPaths = (await pagesAtCleanPaths())
        .map(({ path }) => path)
        .filter((path) => path.startsWith('/tools/'))

      expect(toolPaths.length).toBeGreaterThan(0)
      for (const { path, html } of cachedBuiltPages) {
        const footer = elementOf(html, 'footer')
        const links = toolPaths.filter((href) => footer.includes(`href="${href}"`))

        expect({ path, links }).toEqual({ path, links: toolPaths })
      }
    },
  )

  test('every site page links a favicon the API serves as SVG', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })
    const checked = new Set<string>()

    for (const { path, html } of cachedBuiltPages) {
      const icons = hrefsOf(html, 'icon')

      expect({ path, linksAnIcon: icons.length > 0 }).toEqual({ path, linksAnIcon: true })
      for (const href of icons) {
        if (checked.has(href)) continue
        checked.add(href)
        const icon = await fetch(new URL(href, origin))

        expect({ path, href, status: icon.status, type: icon.headers.get('content-type') }).toEqual(
          { path, href, status: 200, type: expect.stringContaining('image/svg+xml') },
        )
      }
    }
  })

  testWithoutDatabase(
    "every site page's header holds the wordmark, one navigation named Site, and one empty avatar place last",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const header = elementOf(html, 'header')
        const places = [...html.matchAll(/<[^>]*\bdata-avatar-place\b[^>]*>/g)]
        const navs = [...header.matchAll(/<nav\b([^>]*)>/g)].map(([, attrs = '']) =>
          attributeOf(attrs, 'aria-label'),
        )

        expect({ path, places: places.length, navs }).toEqual({ path, places: 1, navs: ['Site'] })
        expect({ path, header }).toEqual({
          path,
          header: expect.stringMatching(
            /^<header class="site-header">\s*<a class="wordmark"[^>]*>[^<]*<\/a>\s*<nav\b[\s\S]*<\/nav>\s*<([a-z]+)\b[^>]*\bdata-avatar-place\b[^>]*><\/\1>\s*<\/header>$/,
          ),
        })
      }
    },
  )

  const navLinks = [
    { text: 'Thumbnail preview', href: '/tools/thumbnail-preview', newTab: false },
    { text: 'Mid-Roll Manager', href: 'https://nlvogel.com/tools/mid-roll-manager', newTab: true },
    {
      text: 'Stillstats for Chrome',
      href: 'https://chromewebstore.google.com/detail/dmfiepibjgpmholeacigjgejjgohdnhm',
      newTab: true,
    },
    {
      text: 'Stillstats for Firefox',
      href: 'https://addons.mozilla.org/en-US/firefox/addon/stillstats/',
      newTab: true,
    },
  ].map(({ text, href, newTab }) => ({
    text,
    href,
    target: newTab ? '_blank' : null,
    rel: newTab ? 'noopener' : null,
    label: newTab ? `${text} (opens in a new tab)` : null,
    externalLinkIcon: newTab,
  }))

  testWithoutDatabase(
    "the header's navigation links each place by its href, and each new-tab link carries the web app's new-tab name and the external link icon, in the wide list and in the Menu panel alike",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const { wide, panel } = siteNavOf(html)

        expect({ path, wide: navLinksOf(wide) }).toEqual({ path, wide: navLinks })
        expect({ path, panel: navLinksOf(panel) }).toEqual({ path, panel: navLinks })
      }
    },
  )

  testWithoutDatabase(
    "the header's Extensions and Menu buttons start closed, each naming the hidden element it opens",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const nav = elementOf(elementOf(html, 'header'), 'nav')
        const buttons = [...nav.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(
          ([, attrs = '', inner = '']) => {
            const controls = attributeOf(attrs, 'aria-controls') ?? ''
            const controlled = new RegExp(`<[a-z]+\\b[^>]*\\bid="${controls}"[^>]*>`).exec(nav)?.[0]
            return {
              text: textOf(inner),
              type: attributeOf(attrs, 'type'),
              expanded: attributeOf(attrs, 'aria-expanded'),
              controlsHidden: controlled !== undefined && /\shidden[\s>=]/.test(controlled),
            }
          },
        )

        expect({ path, buttons }).toEqual({
          path,
          buttons: ['Extensions', 'Menu'].map((text) => ({
            text,
            type: 'button',
            expanded: 'false',
            controlsHidden: true,
          })),
        })
      }
    },
  )

  testWithoutDatabase(
    'the tool page marks its two header links to itself as the current page, and no other page and no footer link carries aria-current',
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const current = [...elementOf(html, 'header').matchAll(/<a\b([^>]*)>/g)]
          .filter(([, attrs = '']) => attributeOf(attrs, 'aria-current') !== null)
          .map(
            ([, attrs = '']) =>
              `${attributeOf(attrs, 'href')} ${attributeOf(attrs, 'aria-current')}`,
          )

        expect({ path, current }).toEqual({
          path,
          current:
            path === '/tools/thumbnail-preview'
              ? ['/tools/thumbnail-preview page', '/tools/thumbnail-preview page']
              : [],
        })
        expect({ path, footer: elementOf(html, 'footer').includes('aria-current') }).toEqual({
          path,
          footer: false,
        })
      }
    },
  )

  testWithoutDatabase(
    "siteShell's header and footer are the ones a built page carries, word for word (stillstats#240)",
    async () => {
      const shell = siteShell(readReleaseContent(fixtureContentRoot).releases)
      const page = await readFile(join(siteRoot, 'principles.html'), 'utf8')

      expect({
        header: page.includes(shell.header),
        footer: page.includes(shell.footer),
        releasesLink: shell.footer.includes('<a href="/releases/">Releases</a>'),
      }).toEqual({ header: true, footer: true, releasesLink: true })
    },
  )

  testWithoutDatabase('no site page contains an em-dash or "donat" (Stripe rule #338)', () => {
    for (const { path, html } of cachedBuiltPages) {
      expect({ path, emDash: html.includes('—'), donat: /donat/i.test(html) }).toEqual({
        path,
        emDash: false,
        donat: false,
      })
    }
  })

  testWithoutDatabase(
    'every sign-in button on a site page has the agreement notice beside it',
    () => {
      const buttonsOn = (html: string) =>
        [...html.matchAll(/<button\b[^>]*>\s*Sign in with Google\s*<\/button>/g)].length
      expect(buttonsOn(homepageOf())).toBeGreaterThan(0)
      for (const { path, html } of cachedBuiltPages) {
        const notices = [
          ...html.matchAll(
            /Sign in with Google\s*<\/button>\s*<p\b[^>]*class="notice"[^>]*>([\s\S]*?)<\/p>/g,
          ),
        ].map(([, notice = '']) => notice)

        expect({ path, notices: notices.length }).toEqual({ path, notices: buttonsOn(html) })
        for (const notice of notices) {
          expect(notice).toContain('<a href="/terms">Terms</a>')
          expect(notice).toContain('<a href="/privacy">Privacy Policy</a>')
        }
      }
    },
  )

  testWithoutDatabase(
    'no site page loads a script, stylesheet or font from another origin',
    async () => {
      const css = await builtLinks(cachedBuiltPages, 'stylesheet')
      const base = 'https://stillstats.invalid'

      for (const { path, html } of cachedBuiltPages) {
        const loads = [...html.matchAll(/<(?:script|link|img|iframe)\b[^>]*>/gi)]
          .filter(([tag]) => !tag.includes('rel="canonical"'))
          .flatMap(([tag]) => /\b(?:src|href)="([^"]+)"/i.exec(tag)?.[1] ?? [])
        const offOrigin = loads.filter((url) => new URL(url, base).origin !== base)

        expect({ path, offOrigin }).toEqual({ path, offOrigin: [] })
      }
      expect(css).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//)
      expect(css).not.toMatch(/@import/)
    },
  )
})

describe('seam 1: the content security policy', () => {
  function policiesOf(html: string): Record<string, string>[] {
    return metasOf(html)
      .filter((meta) => meta['http-equiv'] === 'Content-Security-Policy')
      .map(({ content = '' }) =>
        Object.fromEntries(
          content.split(';').map((directive) => {
            const [name = '', ...sources] = directive.trim().split(/\s+/)
            return [name, sources.join(' ')]
          }),
        ),
      )
  }

  const javaScriptType =
    /^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/i

  function inlineScriptsOf(html: string): string[] {
    return [...html.matchAll(/<script\b[^>]*>/gi)]
      .map(([tag]) => tag)
      .filter((tag) => !/\ssrc=/i.test(tag))
      .filter((tag) => {
        const type = /\stype="([^"]*)"/i.exec(tag)?.[1]?.trim()
        return !type || type === 'module' || javaScriptType.test(type)
      })
  }

  testWithoutDatabase(
    'every site page carries one policy, before any script and any stylesheet',
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const policyAt = html.indexOf('http-equiv="Content-Security-Policy"')
        const loadsAt = [...html.matchAll(/<script\b|<link\b[^>]*\brel="stylesheet"/gi)].map(
          ({ index }) => index,
        )

        expect({ path, policies: policiesOf(html).length }).toEqual({ path, policies: 1 })
        expect({ path, loadsBefore: loadsAt.filter((at) => at < policyAt) }).toEqual({
          path,
          loadsBefore: [],
        })
      }
    },
  )

  testWithoutDatabase(
    "every site page's policy allows only the site's own origin by default and for styles and fonts, scripts from the site's origin and YouTube's player API host, and no plugin",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const [policy = {}] = policiesOf(html)
        const { 'default-src': defaultSrc, 'script-src': scriptSrc } = policy
        const { 'style-src': styleSrc, 'font-src': fontSrc } = policy
        const { 'object-src': objectSrc, 'base-uri': baseUri } = policy

        expect({ path, defaultSrc, scriptSrc, styleSrc, fontSrc, objectSrc, baseUri }).toEqual({
          path,
          defaultSrc: "'self'",
          scriptSrc: "'self' https://www.youtube.com",
          styleSrc: "'self'",
          fontSrc: "'self'",
          objectSrc: "'none'",
          baseUri: "'self'",
        })
      }
    },
  )

  testWithoutDatabase(
    "every site page's policy connects only to the site and the OpenPanel and GlitchTip hosts the build names",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const connectSrc = policiesOf(html)[0]?.['connect-src']

        expect({ path, connectSrc }).toEqual({
          path,
          connectSrc: "'self' https://openpanel.invalid https://glitchtip.invalid",
        })
      }
    },
  )

  const toolPagePath = '/tools/thumbnail-preview'

  testWithoutDatabase(
    "the tool page's policy allows blob: images, and no other site page's policy, the 404's included, names blob:",
    () => {
      const toolPage = cachedBuiltPages.find(({ path }) => path === toolPagePath)?.html ?? ''
      const otherPages = cachedBuiltPages.filter(({ path }) => path !== toolPagePath)

      expect(policiesOf(toolPage)[0]?.['img-src']?.split(' ')).toContain('blob:')
      expect(otherPages.map(({ path }) => path)).toContain(notFoundPath)
      for (const { path, html } of otherPages) {
        const policy = JSON.stringify(policiesOf(html))

        expect({ path, policy: policy.length > 2, blob: policy.includes('blob:') }).toEqual({
          path,
          policy: true,
          blob: false,
        })
      }
    },
  )

  testWithoutDatabase(
    'every site page but the tool page carries one policy, the tool page that policy with blob: added to img-src and no other directive different, and neither names the OpenPanel client ID',
    () => {
      const [toolPagePolicy = {}] = policiesOf(
        cachedBuiltPages.find(({ path }) => path === toolPagePath)?.html ?? '',
      )
      const policies = cachedBuiltPages
        .filter(({ path }) => path !== toolPagePath)
        .map(({ html }) => policiesOf(html)[0])
      const [first = {}] = policies

      expect(policies.length).toBeGreaterThan(1)
      expect(policies.every((policy) => JSON.stringify(policy) === JSON.stringify(first))).toBe(
        true,
      )
      expect(toolPagePolicy).toEqual({ ...first, 'img-src': `${first['img-src']} blob:` })
      expect(JSON.stringify([first, toolPagePolicy])).not.toContain(clientIdInTheEnv)
    },
  )

  testWithoutDatabase(
    "no site page has an inline script or an inline style, which the policy's script-src and style-src 'self' would block",
    () => {
      for (const { path, html } of cachedBuiltPages) {
        const inlineStyles = [
          ...[...html.matchAll(/<[^>]*\sstyle\s*=[^>]*>/g)].map(([tag]) => tag),
          ...[...html.matchAll(/<style\b[^>]*>/g)].map(([tag]) => tag),
        ]

        expect({ path, inlineScripts: inlineScriptsOf(html), inlineStyles }).toEqual({
          path,
          inlineScripts: [],
          inlineStyles: [],
        })
      }
    },
  )
})

describe("the build's OpenPanel client (creator-analytics#575)", () => {
  testWithoutDatabase(
    'holds no client ID, which the API answers at load, so one build serves staging and production',
    async () => {
      const files = (await readdir(siteRoot, { recursive: true, withFileTypes: true })).filter(
        (entry) => entry.isFile(),
      )
      const holding = []
      for (const entry of files) {
        const path = join(entry.parentPath, entry.name)
        if ((await readFile(path)).includes(clientIdInTheEnv)) holding.push(path)
      }

      expect(files.length).toBeGreaterThan(0)
      expect(holding).toEqual([])
    },
  )
})

describe('seam 1: what a page tells a search engine and a link preview', () => {
  const previewPages = () => cachedBuiltPages.filter(({ path }) => path !== notFoundPath)

  testWithoutDatabase('every page but the 404 has exactly one non-empty meta description', () => {
    const pages = previewPages()

    expect(pages.length).toBeGreaterThan(0)
    for (const { path, html } of pages) {
      const descriptions = metaContentsOf(html, 'description')

      expect({ path, descriptions }).toEqual({ path, descriptions: [expect.stringMatching(/\S/)] })
    }
  })

  testWithoutDatabase(
    'every page but the 404 has one canonical URL, the product origin plus the clean path it is served at',
    () => {
      for (const { path, html } of previewPages()) {
        expect({ path, canonical: hrefsOf(html, 'canonical').map(decodedOf) }).toEqual({
          path,
          canonical: [`${productOrigin}${path}`],
        })
      }
    },
  )

  testWithoutDatabase(
    "og:url, og:title and og:description are the page's canonical URL, title and description",
    () => {
      for (const { path, html } of previewPages()) {
        expect({
          path,
          url: metaContentsOf(html, 'og:url'),
          title: metaContentsOf(html, 'og:title'),
          description: metaContentsOf(html, 'og:description'),
        }).toEqual({
          path,
          url: hrefsOf(html, 'canonical').map(decodedOf),
          title: [titleOf(html)],
          description: metaContentsOf(html, 'description'),
        })
      }
    },
  )

  testWithoutDatabase(
    'the preview image is absolute on the product origin with alt text, shown as a large card, and no twitter:site is named',
    () => {
      for (const { path, html } of previewPages()) {
        const images = metaContentsOf(html, 'og:image')
        const alts = metaContentsOf(html, 'og:image:alt')

        expect({ path, origins: images.map((image) => new URL(image).origin) }).toEqual({
          path,
          origins: [productOrigin],
        })
        expect({ path, alts }).toEqual({ path, alts: [expect.stringMatching(/\S/)] })
        expect({
          path,
          twitterAlts: metaContentsOf(html, 'twitter:image:alt'),
          card: metaContentsOf(html, 'twitter:card'),
          site: metaContentsOf(html, 'twitter:site'),
        }).toEqual({ path, twitterAlts: alts, card: ['summary_large_image'], site: [] })
      }
    },
  )

  test('the preview image the API serves is a PNG of the type, width and height every page declares, 1200 by 630', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })
    const fetched = new Map<
      string,
      { status: number; type: string | null; width: number; height: number }
    >()

    for (const { path, html } of previewPages()) {
      const [image = ''] = metaContentsOf(html, 'og:image')
      const pathname = new URL(image).pathname
      let info = fetched.get(pathname)
      if (!info) {
        const response = await fetch(new URL(pathname, origin))
        const { width, height } = pngSizeOf(new DataView(await response.arrayBuffer()))
        info = {
          status: response.status,
          type: response.headers.get('content-type'),
          width,
          height,
        }
        fetched.set(pathname, info)
      }
      const declared = {
        type: metaContentsOf(html, 'og:image:type'),
        width: metaContentsOf(html, 'og:image:width').map(Number),
        height: metaContentsOf(html, 'og:image:height').map(Number),
      }

      expect({ path, status: info.status, declared }).toEqual({
        path,
        status: 200,
        declared: {
          type: [info.type],
          width: [info.width],
          height: [info.height],
        },
      })
      expect({ path, width: info.width, height: info.height }).toEqual({
        path,
        width: 1200,
        height: 630,
      })
    }
  })

  testWithoutDatabase('the 404 page has no canonical URL and no og: or twitter: tags', () => {
    const notFound = cachedBuiltPages.find(({ path }) => path === notFoundPath)?.html ?? ''
    const previewKeys = metasOf(notFound)
      .flatMap((meta) => [meta.name ?? '', meta.property ?? ''])
      .filter((key) => /^(?:og|twitter):/.test(key))

    expect(notFound).toContain('<title>')
    expect({ canonical: hrefsOf(notFound, 'canonical'), previewKeys }).toEqual({
      canonical: [],
      previewKeys: [],
    })
  })
})

describe('seam 1: the homepage structured data', () => {
  function homepageStructuredData(): {
    html: string
    data: { '@graph'?: Record<string, unknown>[] }
  } {
    const html = homepageOf()
    const [block = '{}'] = jsonLdBlocksOf(html)
    return { html, data: JSON.parse(block) }
  }

  testWithoutDatabase('the homepage holds exactly one JSON-LD block, and it parses', () => {
    const blocks = jsonLdBlocksOf(homepageOf())

    expect(blocks).toHaveLength(1)
    expect(JSON.parse(blocks[0] ?? '')).toEqual(expect.any(Object))
  })

  testWithoutDatabase(
    'the homepage graph names Stillstats as a web application, the Studio extension in its two stores, its operator and its site, linked by @id',
    () => {
      const { data } = homepageStructuredData()
      const organization = { '@id': `${productOrigin}/#organization` }

      expect(data['@graph']).toHaveLength(4)
      expect(data).toMatchObject({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Organization',
            '@id': `${productOrigin}/#organization`,
            name: 'Stillstats',
            legalName: 'MIDLO WEB DESIGN, LLC',
            url: `${productOrigin}/`,
          },
          {
            '@type': 'WebSite',
            '@id': `${productOrigin}/#website`,
            name: 'Stillstats',
            url: `${productOrigin}/`,
            publisher: organization,
          },
          {
            '@type': 'WebApplication',
            '@id': `${productOrigin}/#application`,
            name: 'Stillstats',
            url: `${productOrigin}/`,
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web',
            image: `${productOrigin}/og-image.png`,
            screenshot: `${productOrigin}/app-screenshot.webp`,
            publisher: organization,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          },
          {
            '@type': 'SoftwareApplication',
            '@id': `${productOrigin}/#extension`,
            name: manifestOf({ browser: 'chrome', mode: 'production' }).name,
            url: `${productOrigin}/`,
            applicationCategory: 'BrowserApplication',
            operatingSystem: 'Chrome, Firefox',
            installUrl: [
              'https://chromewebstore.google.com/detail/dmfiepibjgpmholeacigjgejjgohdnhm',
              'https://addons.mozilla.org/en-US/firefox/addon/stillstats/',
            ],
            publisher: organization,
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          },
        ],
      })
    },
  )

  testWithoutDatabase(
    "the web application's description is the homepage's meta description",
    () => {
      const { html, data } = homepageStructuredData()
      const application = data['@graph']?.find((node) => node['@type'] === 'WebApplication')
      const descriptions = metaContentsOf(html, 'description')

      expect(descriptions).toHaveLength(1)
      expect(application?.description).toBe(descriptions[0])
    },
  )

  function entriesOf(value: unknown): [string, unknown][] {
    if (Array.isArray(value)) return value.flatMap(entriesOf)
    if (typeof value !== 'object' || value === null) return []
    return Object.entries(value).flatMap((entry) => [entry, ...entriesOf(entry[1])])
  }

  testWithoutDatabase('the structured data states no rating and no review', () => {
    const keys = entriesOf(homepageStructuredData().data).map(([key]) => key)

    expect(keys.length).toBeGreaterThan(0)
    expect(keys.filter((key) => key === 'aggregateRating' || key === 'review')).toEqual([])
  })

  testWithoutDatabase(
    'every URL in the homepage graph is absolute, on the product origin or its store, and unchanged by encoding it again',
    () => {
      const graph = homepageStructuredData().data['@graph']
      const urlsUnder = (keys: string[]): string[] =>
        entriesOf(graph)
          .filter(([key]) => keys.includes(key))
          .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
          .map(String)
      const productUrls = urlsUnder(['@id', 'url', 'image', 'screenshot'])
      const storeUrls = urlsUnder(['installUrl'])
      const storeOrigins = ['https://chromewebstore.google.com', 'https://addons.mozilla.org']

      expect(productUrls.length).toBeGreaterThan(0)
      for (const url of productUrls) {
        expect({ url, origin: new URL(url).origin, encoded: new URL(url).href }).toEqual({
          url,
          origin: productOrigin,
          encoded: url,
        })
      }
      expect(storeUrls.map((url) => new URL(url).origin)).toEqual(storeOrigins)
      for (const url of storeUrls) {
        expect({ url, protocol: new URL(url).protocol, encoded: new URL(url).href }).toEqual({
          url,
          protocol: 'https:',
          encoded: url,
        })
      }
    },
  )

  testWithoutDatabase('no page but the homepage and the tool page carries a JSON-LD block', () => {
    const withStructuredData = ['/', '/tools/thumbnail-preview']

    expect(cachedBuiltPages.length).toBeGreaterThan(withStructuredData.length)
    for (const { path, html } of cachedBuiltPages.filter(
      ({ path }) => !withStructuredData.includes(path),
    )) {
      expect({ path, blocks: jsonLdBlocksOf(html) }).toEqual({ path, blocks: [] })
    }
  })
})

describe('seam 1: what a crawler reads', () => {
  function robotsLinesOf(text: string): { field: string; value: string }[] {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.includes(':'))
      .map((line) => {
        const at = line.indexOf(':')
        return { field: line.slice(0, at).trim(), value: line.slice(at + 1).trim() }
      })
  }

  test('/robots.txt answers as plain text, allows / for every user agent, and names the sitemap', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })
    const response = await fetch(`${origin}/robots.txt`)
    const lines = robotsLinesOf(await response.text())
    const everyAgent = lines.findIndex(
      ({ field, value }) => field.toLowerCase() === 'user-agent' && value === '*',
    )
    const groupEnd = lines.findIndex(
      ({ field }, index) => index > everyAgent && field.toLowerCase() === 'user-agent',
    )
    const everyAgentRules = lines.slice(everyAgent + 1, groupEnd === -1 ? undefined : groupEnd)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/plain')
    expect(everyAgent).toBeGreaterThanOrEqual(0)
    expect(everyAgentRules).toContainEqual({ field: 'Allow', value: '/' })
    expect(everyAgentRules.filter(({ field }) => field.toLowerCase() === 'disallow')).toEqual([])
    expect(lines.filter(({ field }) => field.toLowerCase() === 'sitemap')).toEqual([
      { field: 'Sitemap', value: `${productOrigin}/sitemap.xml` },
    ])
  })

  test('/sitemap.xml answers as XML listing exactly the canonical URL of every page but the 404, with no lastmod', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })
    const response = await fetch(`${origin}/sitemap.xml`)
    const xml = await response.text()
    const canonicalUrls = (await pagesAtCleanPaths())
      .map(({ path }) => path)
      .sort()
      .map((path) => `${productOrigin}${path}`)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('xml')
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(locsOf(xml)).toEqual(canonicalUrls)
    expect(xml).not.toMatch(/<(?:lastmod|changefreq|priority)\b/)
  })
})

describe('seam 1: the visual system', () => {
  test('every font the stylesheet names answers as a font', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })
    const fonts = fontUrlsIn(await builtLinks(cachedBuiltPages, 'stylesheet'))

    expect(fonts.length).toBeGreaterThan(0)
    expect(await responsesTo(origin, fonts)).toEqual(
      fonts.map((url) => ({ url, status: 200, type: 'font/woff2' })),
    )
  })

  test('every font licence answers at /fonts/ with its text', async ({ web }) => {
    const { origin } = await startApi(web, { siteRoot })
    const licences = [
      ...(await fontLicenceFiles()),
      ...(await fontLicenceFiles(thumbnailPreviewFonts)),
    ]

    expect(licences.map(({ name }) => name)).toContain('LICENSE-roboto-OFL.txt')
    for (const { name, text } of licences) {
      const response = await fetch(`${origin}/fonts/${name}`)

      expect({ name, status: response.status, text: await response.text() }).toEqual({
        name,
        status: 200,
        text,
      })
    }
  })

  testWithoutDatabase(
    'every colour the favicon writes sits a clear distance from anthropic.com and Plausible colours',
    async () => {
      const colours = coloursIn(await builtLinks(cachedBuiltPages, 'icon'))

      expect(colours.length).toBeGreaterThan(0)
      for (const { written, oklab } of colours) {
        expect({ written, tooClose: avoidedColoursNear(oklab) }).toEqual({ written, tooClose: [] })
      }
    },
  )

  testWithoutDatabase(
    "the site's own sheet writes no colour: every colour comes from a visual system token",
    async () => {
      const css = await siteOwnSheet()

      expect(declarationsIn(css).length).toBeGreaterThan(0)
      expect(coloursIn(css).map(({ written }) => written)).toEqual([])
    },
  )
})

describe('the dev server', () => {
  testWithoutDatabase('every font the stylesheet names answers as a font', async () => {
    const server = await createServer({
      root: siteDirectory,
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    })
    onTestFinished(() => server.close())
    await server.listen()
    const [origin = ''] = server.resolvedUrls?.local ?? []
    const fonts = fontUrlsIn(await (await fetch(new URL('/src/styles.css?direct', origin))).text())

    expect(fonts.length).toBeGreaterThan(0)
    expect(await responsesTo(origin, fonts)).toEqual(
      fonts.map((url) => ({ url, status: 200, type: 'font/woff2' })),
    )
  })
})

describe('seam 1: the tool page', () => {
  const toolPagePath = '/tools/thumbnail-preview'
  const builtToolHtml = () => cachedBuiltPages.find(({ path }) => path === toolPagePath)?.html ?? ''

  testWithoutDatabase(
    'the tool page carries its canonical URL, its sitemap entry and its link preview tags',
    async () => {
      const html = builtToolHtml()
      const canonical = `${productOrigin}${toolPagePath}`
      const sitemap = await readFile(join(siteRoot, 'sitemap.xml'), 'utf8')

      expect(hrefsOf(html, 'canonical').map(decodedOf)).toEqual([canonical])
      expect(locsOf(sitemap)).toContain(canonical)
      expect(titleOf(html)).toMatch(/\S/)
      expect(metaContentsOf(html, 'description')).toEqual([expect.stringMatching(/\S/)])
      expect({
        url: metaContentsOf(html, 'og:url'),
        title: metaContentsOf(html, 'og:title'),
        description: metaContentsOf(html, 'og:description'),
        card: metaContentsOf(html, 'twitter:card'),
      }).toEqual({
        url: [canonical],
        title: [titleOf(html)],
        description: metaContentsOf(html, 'description'),
        card: ['summary_large_image'],
      })
    },
  )

  testWithoutDatabase(
    "the tool page's graph names the tool as a free web application at the page's URL, with the page's description, published by the homepage's Stillstats Organization",
    () => {
      const html = builtToolHtml()
      const homepage = homepageOf()
      const blocks = jsonLdBlocksOf(html)
      const graphOf = (page: string): Record<string, unknown>[] =>
        JSON.parse(jsonLdBlocksOf(page)[0] ?? '{}')['@graph'] ?? []
      const organizationOf = (page: string) =>
        graphOf(page).find((node) => node['@type'] === 'Organization')
      const graph = graphOf(html)
      const organization = `${productOrigin}/#organization`

      expect(blocks).toHaveLength(1)
      expect(organizationOf(homepage)?.['@id']).toBe(organization)
      expect(graph).toHaveLength(2)
      expect(organizationOf(html)).toEqual(organizationOf(homepage))
      expect(graph.find((node) => node['@type'] === 'SoftwareApplication')).toEqual({
        '@type': 'SoftwareApplication',
        '@id': expect.any(String),
        name: 'Thumbnail preview',
        url: hrefsOf(html, 'canonical').map(decodedOf)[0],
        description: metaContentsOf(html, 'description')[0],
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Web',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@id': organization },
      })
    },
  )

  testWithoutDatabase(
    'the built tool page carries data-back-link to /, and no other page holds a back link',
    () => {
      const html = builtToolHtml()
      const [, back = ''] = /<main\b[^>]*>\s*(<p class="tool-back">[\s\S]*?<\/p>)/.exec(html) ?? []
      const links = [...back.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
      const [, attrs = ''] = links[0] ?? []

      expect(links).toHaveLength(1)
      expect({
        href: attributeOf(attrs, 'href'),
        backLink: attrs.includes('data-back-link'),
      }).toEqual({ href: '/', backLink: true })
      expect(
        cachedBuiltPages
          .filter(
            ({ path, html: page }) => path !== toolPagePath && page.includes('data-back-link'),
          )
          .map(({ path }) => path),
      ).toEqual([])
    },
  )

  testWithoutDatabase(
    "every URL in the tool page's graph is absolute on the product origin",
    () => {
      const graph: Record<string, unknown>[] =
        JSON.parse(jsonLdBlocksOf(builtToolHtml())[0] ?? '{}')['@graph'] ?? []
      const urls = graph
        .flatMap((node) => [
          node['@id'],
          node.url,
          (node.publisher as { '@id'?: unknown })?.['@id'],
        ])
        .filter((url) => url !== undefined)
        .map(String)

      expect(urls.length).toBeGreaterThan(0)
      for (const url of urls) {
        expect({ url, origin: new URL(url).origin, encoded: new URL(url).href }).toEqual({
          url,
          origin: productOrigin,
          encoded: url,
        })
      }
    },
  )
})

describe('seam 1: the release pages', () => {
  const { releases } = readReleaseContent(fixtureContentRoot)

  function footerLinksReleases(html: string): boolean {
    return elementOf(html, 'footer').includes('href="/releases/"')
  }

  async function contentRootWith(files: Record<string, string>): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'release-content-'))
    tempDirs.push(root)
    for (const [path, text] of Object.entries(files)) {
      await mkdir(join(root, path, '..'), { recursive: true })
      await writeFile(join(root, path), text)
    }
    return root
  }

  test('/releases/ and each release page answer 200 at their clean paths, among the pages every page rule reads', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { siteRoot })
    const expected = ['/releases/', ...releases.map(({ path }) => path)]

    expect((await pagesAtCleanPaths()).map(({ path }) => path)).toEqual(
      expect.arrayContaining(expected),
    )
    for (const path of expected) {
      expect({ path, status: (await fetch(`${origin}${path}`)).status }).toEqual({
        path,
        status: 200,
      })
    }
  })

  testWithoutDatabase(
    'the index links every release page, newest first, app and extension together',
    () => {
      const index = cachedBuiltPages.find(({ path }) => path === '/releases/')?.html ?? ''
      const links = [...elementOf(index, 'main').matchAll(/\bhref="(\/releases\/[^"]+)"/g)].map(
        ([, href]) => href,
      )

      expect(new Set(releases.map(({ product }) => product))).toEqual(new Set(['app', 'extension']))
      expect(links).toEqual(releases.map(({ path }) => path))
    },
  )

  testWithoutDatabase(
    "a release page's description is its note's summary, and its main holds the note",
    () => {
      for (const { path, summary, html } of releases) {
        const page = cachedBuiltPages.find((each) => each.path === path)?.html ?? ''

        expect({ path, descriptions: metaContentsOf(page, 'description') }).toEqual({
          path,
          descriptions: [summary],
        })
        expect({ path, holdsNote: elementOf(page, 'main').includes(html) }).toEqual({
          path,
          holdsNote: true,
        })
      }
    },
  )

  testWithoutDatabase('with a release note, the footer on every site page links /releases/', () => {
    for (const { path, html } of cachedBuiltPages) {
      expect({ path, linksReleases: footerLinksReleases(html) }).toEqual({
        path,
        linksReleases: true,
      })
    }
  })

  test('with no release note, the build emits no release page and no footer link, and /releases/ answers 404', async ({
    web,
  }) => {
    const root = await builtSite(await contentRootWith({}))
    const pages = await builtPagesIn(root)
    const { origin } = await startApi(web, { siteRoot: root })
    const sitemap = await (await fetch(`${origin}/sitemap.xml`)).text()

    expect(
      (await readdir(root, { recursive: true })).filter((file) => file.startsWith('releases')),
    ).toEqual([])
    expect(sitemap).not.toContain('/releases')
    expect((await fetch(`${origin}/releases/`)).status).toBe(404)
    for (const { path, html } of pages) {
      expect({ path, linksReleases: footerLinksReleases(html) }).toEqual({
        path,
        linksReleases: false,
      })
    }
  })

  testWithoutDatabase(
    'a release note that breaks a rule fails the build, naming the file',
    async () => {
      const root = await contentRootWith({
        'notes/2026.11.09.md':
          '---\nproduct: app\ndate: 2026-11-09\nsummary: A fix.\nhighlights: []\nremoves: false\n---\n',
      })

      await expect(builtSite(root)).rejects.toThrow(/notes\/2026\.11\.09\.md/)
    },
  )
})

describe('the markdown parser', () => {
  testWithoutDatabase('no script or page the site build writes carries its code', async () => {
    const files = (await readdir(siteRoot, { recursive: true })).filter((file) =>
      /\.(?:js|html)$/.test(file),
    )
    const texts = await Promise.all(files.map((file) => readFile(join(siteRoot, file), 'utf8')))

    expect(files.some((file) => file.endsWith('.js'))).toBe(true)
    expect(
      files.filter((_, i) => markdownParserMarkers.some((marker) => texts[i]?.includes(marker))),
    ).toEqual([])
  })
})

function sectionOf(main: string, heading: string): string {
  const start = main.indexOf(`<h2>${heading}</h2>`)
  if (start === -1) return ''
  const next = main.indexOf('<h2', start + 1)
  return main.slice(start, next === -1 ? undefined : next)
}

function privacyMain(): string {
  const html = cachedBuiltPages.find(({ path }) => path === '/privacy')?.html ?? ''
  return elementOf(html, 'main')
}

describe('seam 1: the privacy policy extension guarantees', () => {
  testWithoutDatabase(
    "the privacy policy's Studio extension section names every host the shipped extension asks for",
    () => {
      const text = textOf(sectionOf(privacyMain(), 'The Studio extension'))
      const hosts = hostOriginsOf('production').map((origin) => new URL(origin).hostname)

      expect(hosts).toEqual(['studio.youtube.com', 'stillstats.com'])
      expect(hosts.filter((host) => !text.includes(host))).toEqual([])
    },
  )

  testWithoutDatabase.for(['chrome', 'firefox'] as const)(
    "the privacy policy's Studio extension section names every host the %s extension asks for on request",
    (browser) => {
      const text = textOf(sectionOf(privacyMain(), 'The Studio extension'))
      const optional: string[] =
        manifestOf({ browser, mode: 'production' }).optional_host_permissions ?? []
      const hosts = optional.map((origin) => new URL(origin).hostname)

      expect(hosts).toEqual(['www.youtube.com'])
      expect(hosts.filter((host) => !text.includes(host))).toEqual([])
    },
  )

  testWithoutDatabase(
    "the privacy policy's Studio extension section states that no video id from www.youtube.com leaves the browser",
    () => {
      const text = textOf(sectionOf(privacyMain(), 'The Studio extension'))

      expect(text).toContain('no video id from www.youtube.com leaves your browser')
    },
  )
})

describe('seam 1: public copy matches code constants', () => {
  const comparedVideosLimit = /\bup to (\d+)\b[^.,]*?\bvideos\b/g
  const blockSize = /\bblock of (\d+) channels\b/g

  function homepageSection(id: string): string {
    return (
      new RegExp(`<section\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?<\\/section>`).exec(
        homepageOf(),
      )?.[0] ?? ''
    )
  }

  function faqDetailById(id: string): string {
    const footer = elementOf(homepageOf(), 'footer')
    const match = new RegExp(
      `<details\\b[^>]*\\bdata-faq="${id}"[^>]*>([\\s\\S]*?)<\\/details>`,
    ).exec(footer)
    return textOf(match?.[1] ?? '')
  }

  const endedAt = new Date('2026-11-01T00:00:00Z')
  const purgeDays = (purgeDateOf(endedAt).getTime() - endedAt.getTime()) / (24 * 60 * 60 * 1000)

  testWithoutDatabase.for([
    [
      'Pro pricing card compared-videos limit and block size',
      () => {
        const pricing = homepageSection('pricing')
        const paid =
          /<article\b[^>]*\baria-labelledby="plan-paid"[^>]*>[\s\S]*?<\/article>/.exec(
            pricing,
          )?.[0] ?? ''
        const text = textOf(paid)
        expect({
          comparedVideos: [...text.matchAll(comparedVideosLimit)].map(([, count]) => Number(count)),
          blockSizes: [...text.matchAll(blockSize)].map(([, size]) => Number(size)),
        }).toEqual({
          comparedVideos: [maxComparedCurves],
          blockSizes: [slotsPerBlock],
        })
      },
    ],
    [
      'FAQ Pro answer compared-videos limit and block size',
      () => {
        const answer = faqDetailById('pro')
        expect({
          comparedVideos: [...answer.matchAll(comparedVideosLimit)].map(([, count]) =>
            Number(count),
          ),
          blockSizes: [...answer.matchAll(blockSize)].map(([, size]) => Number(size)),
        }).toEqual({
          comparedVideos: [maxComparedCurves],
          blockSizes: [slotsPerBlock],
        })
      },
    ],
    [
      'FAQ blocks-of-Pro answer slots per block and purge days',
      () => {
        const answer = faqDetailById('pro-blocks')
        const slots = [...answer.matchAll(/\b(\d+) slots\b/g)].map(([, count]) => Number(count))
        expect({
          slotsPerBlock: [...new Set(slots)],
          days: [...answer.matchAll(/\b(\d+) days\b/g)].map(([, count]) => Number(count)),
        }).toEqual({ slotsPerBlock: [slotsPerBlock], days: [purgeDays] })
      },
    ],
    [
      'privacy policy retention item names the purge window from purgeDateOf',
      () => {
        const match = /<li\b[^>]*\bdata-policy="pro-purge"[^>]*>([\s\S]*?)<\/li>/.exec(
          privacyMain(),
        )
        const text = textOf(match?.[1] ?? '')
        expect([...text.matchAll(/\b(\d+) days\b/g)].map(([, count]) => Number(count))).toEqual([
          purgeDays,
        ])
      },
    ],
    [
      'privacy policy device storage section names the theme storage key',
      () => {
        const section = sectionOf(privacyMain(), 'Cookies and device storage')
        expect(section).toContain(`<code>${themeCopyKey}</code>`)
      },
    ],
    [
      'privacy policy names the settings screen by settingsName',
      () => {
        const text = textOf(privacyMain())
        expect(new RegExp(`\\b${settingsName}\\b`).test(text)).toBe(true)
      },
    ],
    [
      'privacy policy Studio extension section covers every popup click-event link host',
      () => {
        const text = textOf(sectionOf(privacyMain(), 'The Studio extension'))
        const reads: PopupRead[] = [
          { state: 'signed-in', channels: [listedChannel({})] },
          { state: 'signed-in', channels: [] },
          { state: 'signed-out' },
          { state: 'failed' },
          { state: 'host-access-missing' },
        ]
        const clicked = reads
          .map((read) =>
            popupViewOf({ read, origin: apiOriginOf('production'), youtubeAccess: false }),
          )
          .flatMap((view) => Object.values(view))
          .filter((part): part is PopupLink => typeof part === 'object' && 'href' in part)
          .flatMap(({ href, clickEvent }) => (clickEvent ? [{ href, event: clickEvent.name }] : []))
        const hosts = [...new Set(clicked.map(({ href }) => new URL(href).hostname))]

        expect(new Set(clicked.map(({ event }) => event))).toContain(
          'extension_popup_feedback_opened',
        )
        expect(hosts).toEqual(['stillstats.com'])
        expect(
          hosts.filter(
            (host) =>
              !new RegExp(`click[^.]*\\blinks?\\b[^.]*${host.replaceAll('.', '\\.')}`).test(text),
          ),
        ).toEqual([])
      },
    ],
    [
      'thumbnail tool page figures match ALLOWED_COPY_NUMBERS',
      () => {
        const html =
          cachedBuiltPages.find(({ path }) => path === '/tools/thumbnail-preview')?.html ?? ''
        const match = /<div\b[^>]*\bdata-copy="thumbnail-sizes"[^>]*>([\s\S]*?)<\/div>/.exec(html)
        const prose = textOf(match?.[1] ?? '')
        const figures = [...prose.matchAll(/\b(\d+)\b/g)]
          .filter(({ index, 0: number }) => {
            const before = prose[index - 1] ?? ''
            const after = prose[index + number.length] ?? ''
            return after !== '%' && after !== ':' && before !== ':'
          })
          .map(([number]) => Number(number))

        expect(figures.length).toBeGreaterThanOrEqual(5)
        expect(figures.filter((figure) => !ALLOWED_COPY_NUMBERS.has(figure))).toEqual([])
      },
    ],
  ] as const)('public copy matches code constants: %s', ([, verify]) => {
    verify()
  })
})
