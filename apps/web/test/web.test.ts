// Limits: these tests read the HTML and CSS the build writes, and run no script, so they cannot
// show the screens React renders. No tool here evaluates a stylesheet or a media query either, so
// no test shows the web app in the look of the site, in the light or the dark mode. Nick checks
// both modes of every screen at /app in a real browser. The one exception is the print header
// test, which resolves the served sheet's cascade for one element in happy-dom, at a phone's
// width in print and screen media; happy-dom lays nothing out and draws nothing.
// The package's tests hold the visual system's colours to the #27 rules. The web app's own sheet,
// read from source without the package it imports, may write no colour, so those rules cover
// every colour the web app serves, in light and dark mode. The stillness test reads the
// stylesheets only, so it cannot see an animation a script drives; `pnpm test:browser` checks
// real layout, placeholders, and rendered styles in Chrome.
// The inline style test reads the served markup only. A style React or a script sets at run time
// could still raise a content security policy violation; `pnpm test:browser` walks the built app
// in Chrome and fails on one, on the routes and states it visits (creator-analytics#361).
// The rule 3 test (ADR 0014) reads the CSS the build serves, so it sees what Tailwind emits and the
// visual system's tokens as built. Its shadcn values are a fixture read from shadcn's docs for one
// version (shadcn-default-theme.ts), so a default shadcn adds later is caught only once the
// fixture has it.
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from '@creator-analytics/database/testing'
import {
  colourSchemesIn,
  coloursIn,
  darkTokensIn,
  declarationsIn,
  fontLicenceFiles,
  fontUrlsIn,
  isWarmTinted,
  lightTokensIn,
  lightValuesIn,
  printThemeBlockIn,
  printThemeSelector,
  responsesTo,
  rulesDeclaringIn,
  themeBlocksIn,
  valueIn,
  visualSystemSheet,
  withoutImports,
} from '@creator-analytics/visual-system/testing'
import { Window } from 'happy-dom'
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
import { markdownParserMarkers } from '../../../packages/releases/test/testing.ts'
import { startApi } from '../../api/test/start-api.ts'
import { themeCopyKey } from '../src/theme.ts'
import { coloursOutsideTokens, preflightRulesIn, shadcnDefaultsIn } from './built-css.ts'
import { shadcnDefaultTheme } from './shadcn-default-theme.ts'

const webDirectory = fileURLToPath(new URL('..', import.meta.url))
/**
 * The web app's own release notes and highlights: three app releases, the first two on different
 * days each listing one highlight, the third a second release on the second day listing none.
 */
const webContentRoot = fileURLToPath(new URL('./fixtures/', import.meta.url))

let webRoot = ''

async function servedPage(origin: string): Promise<string> {
  return (await fetch(`${origin}/app/`)).text()
}

/** The web app's stylesheets as the API serves them, joined into one text. */
async function servedCss(origin: string): Promise<string> {
  const html = await servedPage(origin)
  const hrefs = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)].map(
    ([link]) => /\bhref="([^"]+)"/.exec(link)?.[1] ?? '',
  )
  expect(hrefs.length).toBeGreaterThan(0)
  const sheets = hrefs.map(async (href) => (await fetch(new URL(href, origin))).text())
  return (await Promise.all(sheets)).join('\n')
}

/** The text inside every `@layer utilities` block of a stylesheet, nested blocks included. */
function utilityLayersIn(css: string): string {
  const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...uncommented.matchAll(/@layer\s+utilities\s*\{/g)]
    .map((opening) => {
      const open = (opening.index ?? 0) + opening[0].length - 1
      let depth = 0
      for (let at = open; at < uncommented.length; at++) {
        if (uncommented[at] === '{') depth += 1
        if (uncommented[at] === '}') depth -= 1
        if (depth === 0) return uncommented.slice(open + 1, at)
      }
      return uncommented.slice(open + 1)
    })
    .join('\n')
}

async function webOwnSheet(): Promise<string> {
  return withoutImports(await readFile(new URL('../src/app.css', import.meta.url), 'utf8'))
}

const clientIdInTheEnv = 'a-client-id-left-in-the-build-env'

beforeAll(async () => {
  webRoot = await mkdtemp(join(tmpdir(), 'web-build-'))
  // The image build always sets an OpenPanel API URL, so the test builds with a dummy one.
  vi.stubEnv('VITE_OPENPANEL_API_URL', 'https://openpanel.invalid')
  // A client ID left in the build's env, which the build must never carry (creator-analytics#575).
  vi.stubEnv('VITE_OPENPANEL_CLIENT_ID', clientIdInTheEnv)
  vi.stubEnv('RELEASE_CONTENT_ROOT', webContentRoot)
  await build({
    root: webDirectory,
    logLevel: 'silent',
    build: { outDir: webRoot, emptyOutDir: true },
  })
  vi.unstubAllEnvs()
})

afterAll(async () => {
  if (webRoot) await rm(webRoot, { recursive: true, force: true })
})

describe('the web app in the visual system', () => {
  test('every font the stylesheet names answers under /app as a font', async ({ web }) => {
    const { origin } = await startApi(web, { webRoot })
    const fonts = fontUrlsIn(await servedCss(origin))

    expect(fonts.length).toBeGreaterThan(0)
    // A missing file under /app answers 200 with the entry page, so the type is the proof.
    expect(await responsesTo(origin, fonts)).toEqual(
      fonts.map(() => ({
        url: expect.stringMatching(/^\/app\//),
        status: 200,
        type: 'font/woff2',
      })),
    )
  })

  test('every font licence answers at /app/fonts/ with its text', async ({ web }) => {
    const { origin } = await startApi(web, { webRoot })
    const licences = await fontLicenceFiles()

    expect(licences.length).toBeGreaterThan(0)
    for (const { name, text } of licences) {
      const response = await fetch(`${origin}/app/fonts/${name}`)

      // A missing file under /app answers 200 with the entry page, so the text is the proof.
      expect({ name, status: response.status, text: await response.text() }).toEqual({
        name,
        status: 200,
        text,
      })
    }
  })

  test('the stylesheet the web app serves declares every token of the visual system, in both modes', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const css = await servedCss(origin)
    const shared = await visualSystemSheet()

    expect(lightTokensIn(shared).length).toBeGreaterThan(0)
    expect(darkTokensIn(shared).length).toBeGreaterThan(0)
    expect(lightTokensIn(css)).toEqual(expect.arrayContaining(lightTokensIn(shared)))
    expect(darkTokensIn(css)).toEqual(expect.arrayContaining(darkTokensIn(shared)))
  })

  test('the stylesheet the web app serves applies the dark tokens under data-theme="dark", and under the system\'s dark mode only without data-theme="light", from two blocks that hold the same declarations, and sets color-scheme for each case (creator-analytics#688)', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const css = await servedCss(origin)
    const { light, dark, systemDark } = themeBlocksIn(css)

    expect(darkTokensIn(css).length).toBeGreaterThan(0)
    expect(rulesDeclaringIn(css, darkTokensIn(css))).toEqual([
      { selector: ':root', media: null },
      { selector: ':root[data-theme=dark]', media: null },
      { selector: ':root:not([data-theme=light])', media: '(prefers-color-scheme:dark)' },
      // The sponsor report's print block, which puts the light values back (creator-analytics#956).
      { selector: printThemeSelector, media: 'print' },
    ])
    expect(light).toEqual({})
    expect(Object.keys(dark).length).toBeGreaterThan(0)
    expect(systemDark).toEqual(dark)
    expect(colourSchemesIn(css)).toEqual({ none: 'light dark', light: 'light', dark: 'dark' })
  })

  test("the stylesheet the web app serves prints light whatever the theme: its print block holds the light value of every dark token and color-scheme light, and hides the shell, the grain, the sponsor report's link back and button (creator-analytics#956), and its figure checklist and a refused save of it (creator-analytics#957)", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const css = await servedCss(origin)
    const tokens = darkTokensIn(css)
    const light = lightValuesIn(css, tokens)

    expect(tokens.length).toBeGreaterThan(0)
    expect(Object.values(light)).not.toContain(undefined)
    expect(printThemeBlockIn(css)).toEqual({ 'color-scheme': 'light', ...light })
    for (const selector of [
      '.app-header:not([hidden])',
      '.sidebar',
      '.whats-new-banner',
      '[data-slot=toast-viewport]',
      '.sponsor-report-actions',
      '.sponsor-report-choice',
      '.sponsor-report-choice-failure',
      'body:before',
    ]) {
      expect({ selector, display: valueIn(css, selector, 'display', 'print') }).toEqual({
        selector,
        display: 'none',
      })
    }
    expect(css).toMatch(/@page\s*\{[^{}]*margin/)
  })

  test("a printed page at a phone's width hides the header, the shell's only part there, as the cascade resolves it, so no rule that shows it on screen outranks the print block (creator-analytics#956)", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const css = await servedCss(origin)
    // The header as Header.tsx renders it outside a consent screen: shown, not `hidden`.
    const headerDisplayIn = (mediaType: 'screen' | 'print') => {
      const window = new Window({ width: 375, height: 667, settings: { device: { mediaType } } })
      onTestFinished(() => window.happyDOM.close())
      const style = window.document.createElement('style')
      style.textContent = css
      window.document.head.append(style)
      window.document.body.innerHTML = '<div class="app"><header class="app-header"></header></div>'
      const header = window.document.querySelector('header')
      if (!header) throw new Error('no header')
      return window.getComputedStyle(header).display
    }

    expect({ screen: headerDisplayIn('screen'), print: headerDisplayIn('print') }).toEqual({
      screen: 'flex',
      print: 'none',
    })
  })

  test("the stylesheet the web app serves holds Tailwind's theme and utilities, and no Preflight rule (creator-analytics#362)", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const css = await servedCss(origin)

    expect(css).toMatch(/@layer theme\s*\{[^{}]*\{[^{}]*--/)
    expect(css).toMatch(/@layer utilities\s*\{[^{}]*\{/)
    expect(preflightRulesIn(css)).toEqual([])
  })

  test("the stylesheet the web app serves writes no colour outside the visual system's tokens, and none of shadcn's default theme values (ADR 0014 rule 3)", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const css = await servedCss(origin)
    const shared = await visualSystemSheet()
    const tokens = [...lightTokensIn(shared), ...darkTokensIn(shared)]

    expect(coloursOutsideTokens(css, tokens)).toEqual([])
    expect(shadcnDefaultsIn(css, tokens, shadcnDefaultTheme)).toEqual([])
  })

  testWithoutDatabase(
    "the web app's own sheet writes no colour: every colour comes from a visual system token",
    async () => {
      const own = await webOwnSheet()

      expect(declarationsIn(own).length).toBeGreaterThan(0)
      expect(coloursIn(own).map(({ written }) => written)).toEqual([])
    },
  )

  testWithoutDatabase(
    "nothing in the web app's stylesheets animates, and no placeholder rule has a transition (creator-analytics#70)",
    async () => {
      const own = await webOwnSheet()
      const shared = await visualSystemSheet()

      expect(`${own}\n${shared}`).not.toMatch(/@keyframes\b/)
      expect(
        declarationsIn(`${own}\n${shared}`).filter(({ property }) => /^animation\b/.test(property)),
      ).toEqual([])
    },
  )

  test("no token the served utilities paint a background with is cream, ivory, beige or sepia, in light or dark mode, the chosen Format's fill among them", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const utilities = utilityLayersIn(await servedCss(origin))
    const shared = await visualSystemSheet()
    const tokens = new Set(
      [...utilities.matchAll(/\bbackground(?:-color|-image)?\s*:([^;}]*)/g)].flatMap(
        ([, value = '']) =>
          [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, token = '']) => token),
      ),
    )

    // The chosen Format's fill, which the copied Radio Group paints with a utility.
    expect(tokens).toContain('--accent')
    for (const token of tokens) {
      const colours = declarationsIn(shared)
        .filter(({ property }) => property === token)
        .flatMap(({ colours }) => colours)
      // One value in the light scheme, the dark value in each of the two dark blocks, and the
      // light value again in the print block (creator-analytics#956).
      expect({ token, values: colours.length }).toEqual({ token, values: 4 })
      for (const { written, oklab } of colours) {
        expect({ token, written, warm: isWarmTinted(oklab) }).toEqual({
          token,
          written,
          warm: false,
        })
      }
    }
  })

  // ListSelect gives every native select its label and the copied Native Select's look and
  // chevron, so a native select rendered anywhere else would miss them.
  testWithoutDatabase(
    'ListSelect is the only web source file that renders a native select',
    async () => {
      const sources = new URL('../src/', import.meta.url)
      const files = (await readdir(sources, { recursive: true }))
        .filter((name) => name.endsWith('.tsx'))
        .sort()
      const texts = await Promise.all(files.map((name) => readFile(new URL(name, sources), 'utf8')))
      const holding = (markup: string) => files.filter((_, i) => texts[i]?.includes(markup))

      expect(holding('<select')).toEqual(['components/ui/native-select.tsx'])
      expect(holding('<NativeSelect')).toEqual(['ListSelect.tsx'])
    },
  )

  test('the web app loads no script, stylesheet or font from another origin', async ({ web }) => {
    const { origin } = await startApi(web, { webRoot })
    const html = await servedPage(origin)
    const loads = [...html.matchAll(/<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
    const offOrigin = loads
      .map(([, url = '']) => url)
      .filter((url) => new URL(url, origin).origin !== origin)
    const css = await servedCss(origin)

    expect(offOrigin).toEqual([])
    expect(css).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//)
    expect(css).not.toMatch(/@import/)
  })

  test("the page's policy connects to the OpenPanel host the build names", async ({ web }) => {
    const { origin } = await startApi(web, { webRoot })
    // Vite escapes the attribute's quotes, which the browser reads back as quotes.
    const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/
      .exec(await servedPage(origin))?.[1]
      ?.replaceAll('&#39;', "'")
    const connectSrc = policy
      ?.split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('connect-src '))

    expect(connectSrc).toBe("connect-src 'self' https://openpanel.invalid")
  })

  test('the page carries its policy before any script', async ({ web }) => {
    const { origin } = await startApi(web, { webRoot })
    const html = await servedPage(origin)

    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'))
  })

  test('the page sends only its origin as a referrer, so no product event carries an id from an address', async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })

    expect(await servedPage(origin)).toContain('<meta name="referrer" content="strict-origin"')
  })

  test("the page has no inline script, which the policy's script-src 'self' would block", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const inlineScripts = [
      ...(await servedPage(origin)).matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>/g),
    ]

    expect(inlineScripts).toEqual([])
  })

  // The theme (creator-analytics#691): the script that sets `data-theme` from the browser's copy
  // must run before the first paint, so it is a classic script in the head, ahead of the
  // stylesheet, which a browser waits for before it draws.
  test("the head loads the theme script from the page's own origin before the stylesheet", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const html = await servedPage(origin)
    const head = html.slice(0, html.indexOf('</head>'))
    const [first] = [...head.matchAll(/<script\b[^>]*>/g)]
    const tag = first?.[0] ?? ''
    const src = /\bsrc="([^"]+)"/.exec(tag)?.[1] ?? ''
    const script = await fetch(new URL(src, `${origin}/app/`))

    expect(tag).not.toMatch(/\b(type="module"|async|defer)\b/)
    expect(new URL(src, `${origin}/app/`).origin).toBe(origin)
    expect(first?.index).toBeGreaterThan(head.indexOf('Content-Security-Policy'))
    expect(first?.index).toBeLessThan(head.search(/<link\b[^>]*\brel="stylesheet"/))
    expect(script.headers.get('content-type')).toMatch(/^(text|application)\/javascript\b/)
    // The minifier may quote the key with any of the three quotes, a backtick included.
    expect(await script.text()).toMatch(new RegExp(`['"\`]${themeCopyKey}['"\`]`))
  })

  test("the page has no inline style, which the policy's style-src 'self' would block", async ({
    web,
  }) => {
    const { origin } = await startApi(web, { webRoot })
    const html = await servedPage(origin)

    expect([...html.matchAll(/<[^>]*\sstyle\s*=[^>]*>/g)].map(([tag]) => tag)).toEqual([])
    expect([...html.matchAll(/<style\b[^>]*>/g)].map(([tag]) => tag)).toEqual([])
  })
})

/** Every script the build writes, joined into one text. */
async function builtScripts(): Promise<string> {
  const files = (await readdir(webRoot, { recursive: true })).filter((file) => file.endsWith('.js'))
  expect(files.length).toBeGreaterThan(0)
  return (await Promise.all(files.map((file) => readFile(join(webRoot, file), 'utf8')))).join('\n')
}

describe("the build's YouTube player (creator-analytics#645)", () => {
  testWithoutDatabase(
    "holds none of the browser walk's fake player, and loads YouTube's own IFrame API script",
    async () => {
      const fake = await readFile(
        new URL('../../site/test/screenshot/fake-youtube-iframe-api.js', import.meta.url),
        'utf8',
      )
      const [, marker = ''] = /const marker = '([^']+)'/.exec(fake) ?? []
      const files = (await readdir(webRoot, { recursive: true, withFileTypes: true })).filter(
        (entry) => entry.isFile(),
      )
      const holding = []
      for (const entry of files) {
        const path = join(entry.parentPath, entry.name)
        if ((await readFile(path, 'utf8')).includes(marker)) holding.push(path)
      }

      expect(marker).not.toBe('')
      expect(files.length).toBeGreaterThan(0)
      expect(holding).toEqual([])
      expect(await builtScripts()).toContain('https://www.youtube.com/iframe_api')
      expect(await builtScripts()).not.toContain('youtube-iframe-api.js')
    },
  )
})

describe("the build's OpenPanel client (creator-analytics#575)", () => {
  testWithoutDatabase(
    'holds no client ID, which the API answers at load, so one build serves staging and production',
    async () => {
      const files = (await readdir(webRoot, { recursive: true, withFileTypes: true })).filter(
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

describe("the build's highlights (creator-analytics#577)", () => {
  testWithoutDatabase(
    "the build carries each highlight's title and its description as HTML, from the content root it is pointed at",
    async () => {
      const scripts = await builtScripts()

      expect(
        [
          'Audience in the sidebar',
          'A page for every release',
          'Open the <strong>Audience</strong> screen from the sidebar on any channel screen.',
        ].filter((text) => !scripts.includes(text)),
      ).toEqual([])
    },
  )
})

describe('the markdown parser', () => {
  // Limits: this reads for markdown-it's own error messages, so it would miss another markdown
  // parser, and a markdown-it release that rewords both messages. A library added to the web app
  // still needs Nick's approval on its issue (ADR 0014), which names the parser it brings.
  testWithoutDatabase('no script or page the web app build writes carries its code', async () => {
    const files = (await readdir(webRoot, { recursive: true })).filter((file) =>
      /\.(?:js|html)$/.test(file),
    )
    const texts = await Promise.all(files.map((file) => readFile(join(webRoot, file), 'utf8')))

    expect(files.some((file) => file.endsWith('.js'))).toBe(true)
    expect(
      files.filter((_, i) => markdownParserMarkers.some((marker) => texts[i]?.includes(marker))),
    ).toEqual([])
  })
})

describe('the dev server', () => {
  testWithoutDatabase(
    "sends the release pages' paths to the API, which serves the site, as it does the legal pages (creator-analytics#577)",
    async () => {
      const server = await createServer({ root: webDirectory, logLevel: 'silent' })
      onTestFinished(() => server.close())
      const { proxy = {} } = server.config.server

      expect(proxy['/releases']).toBe('http://localhost:3000')
      expect(proxy['/releases']).toBe(proxy['/privacy'])
    },
  )

  testWithoutDatabase('every font the stylesheet names answers as a font', async () => {
    const server = await createServer({
      root: webDirectory,
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
    })
    onTestFinished(() => server.close())
    await server.listen()
    const [origin = ''] = server.resolvedUrls?.local ?? []
    const fonts = fontUrlsIn(await (await fetch(new URL('/app/src/app.css?direct', origin))).text())

    expect(fonts.length).toBeGreaterThan(0)
    expect(await responsesTo(origin, fonts)).toEqual(
      fonts.map((url) => ({ url, status: 200, type: 'font/woff2' })),
    )
  })
})
