// Limits: the build test weighs the files uncompressed, as the build writes them, and only the
// ones the page loads or preloads, so an import moved behind a dynamic import passes however large
// it is. It builds with the released notes, as the API image does, but without the GlitchTip DSN
// the image's build carries. The PR for stillstats#220 shows it red on a build with a 70 KB import
// added to the entry. The highlight test looks for each description as the release content package
// writes it, and checks first that each one is in some built file, so a description the minifier
// re-encodes turns it red rather than passing unseen. It checks the released highlights only.
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageContentRoot, readReleaseContent } from '@creator-analytics/releases'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import {
  type InitialScript,
  initialJavaScriptBudget,
  initialJavaScriptOverBudget,
  initialScriptsIn,
} from './initial-javascript.ts'

let webRoot = ''

beforeAll(async () => {
  webRoot = await mkdtemp(join(tmpdir(), 'web-initial-javascript-'))
  // The image build always sets an OpenPanel API URL, so the test builds with a dummy one.
  vi.stubEnv('VITE_OPENPANEL_API_URL', 'https://openpanel.invalid')
  // Vitest sets NODE_ENV to test, and `vite build` keeps a NODE_ENV already set (vite.dev, "Env
  // Variables and Modes", v8.4), so without this the build bundles React's development code. On
  // 2026-12-04, at the commit stillstats#220 started from, this build's initial JavaScript weighed
  // 947,017 bytes without the stub and 679,749 with it.
  vi.stubEnv('NODE_ENV', 'production')
  await build({
    root: fileURLToPath(new URL('..', import.meta.url)),
    logLevel: 'silent',
    build: { outDir: webRoot, emptyOutDir: true },
  })
  vi.unstubAllEnvs()
})

afterAll(async () => {
  if (webRoot) await rm(webRoot, { recursive: true, force: true })
})

/** The scripts the built page loads or preloads, by their URLs. */
async function builtInitialScripts(): Promise<string[]> {
  return initialScriptsIn(await readFile(join(webRoot, 'index.html'), 'utf8'))
}

/** A built file's text, by its URL under /app. */
function builtFile(url: string): Promise<string> {
  return readFile(join(webRoot, url.replace(/^\/app\//, '')), 'utf8')
}

describe("the web app's initial JavaScript, as the build writes it", () => {
  test('stays within its budget', async () => {
    const scripts = await builtInitialScripts()
    const files = await Promise.all(
      scripts.map(async (url) => ({
        url,
        bytes: (await stat(join(webRoot, url.replace(/^\/app\//, '')))).size,
      })),
    )

    expect(scripts.some((url) => /\/index-[^/]+\.js$/.test(url))).toBe(true)
    expect(initialJavaScriptOverBudget(files, initialJavaScriptBudget)).toBeUndefined()
  })

  // The entry changes in every release. A browser keeps React across releases only while react-dom
  // sits in its own chunk (stillstats#861). react-dom's production code links its errors to
  // react.dev/errors, and nothing else in the initial JavaScript does.
  test('holds react-dom in the react-vendor chunk, not in the entry', async () => {
    const scripts = await builtInitialScripts()
    const code = await Promise.all(scripts.map(builtFile))
    const holders = scripts.filter((_, index) => code[index]?.includes('react.dev/errors'))

    expect(holders).toEqual([expect.stringMatching(/\/react-vendor-[^/]+\.js$/)])
  })

  // Only the lazy "What's new" screen reads a highlight's title and description. In the initial
  // JavaScript, every release's highlights would add to it for good.
  test("holds no highlight's description, which only the lazy What's new screen loads", async () => {
    const { highlights } = readReleaseContent(packageContentRoot)
    const assets = await readdir(join(webRoot, 'assets'))
    const built = await Promise.all(
      assets.filter((name) => name.endsWith('.js')).map((name) => builtFile(`/app/assets/${name}`)),
    )
    const initial = await Promise.all((await builtInitialScripts()).map(builtFile))
    const inAny = (files: string[]) =>
      highlights
        .filter(({ html }) => files.some((code) => code.includes(html)))
        .map(({ name }) => name)

    expect(highlights.length).toBeGreaterThan(0)
    expect(inAny(built)).toEqual(highlights.map(({ name }) => name))
    expect(inAny(initial)).toEqual([])
  })
})

describe('the scripts a page loads before its first render', () => {
  test('are every script it names by src and every module it preloads, in page order', () => {
    const page =
      '<script src="/app/assets/theme-a.js"></script>' +
      '<script type="module" crossorigin src="/app/assets/index-b.js"></script>' +
      '<link rel="modulepreload" crossorigin href="/app/assets/react-vendor-c.js">' +
      '<link href="/app/assets/shared-d.js" rel="modulepreload">'

    expect(initialScriptsIn(page)).toEqual([
      '/app/assets/theme-a.js',
      '/app/assets/index-b.js',
      '/app/assets/react-vendor-c.js',
      '/app/assets/shared-d.js',
    ])
  })

  test('leave out a stylesheet, an icon, an inline script and a prefetched chunk', () => {
    const page =
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />' +
      '<link rel="stylesheet" crossorigin href="/app/assets/index-a.css">' +
      '<link rel="prefetch" href="/app/assets/VideoDetail-b.js">' +
      '<script>document.documentElement.dataset.theme = "dark"</script>' +
      '<script type="module" src="/app/assets/index-c.js"></script>'

    expect(initialScriptsIn(page)).toEqual(['/app/assets/index-c.js'])
  })

  test('are read in upper case too, as a browser reads tag and attribute names in any case', () => {
    const page =
      '<SCRIPT SRC="/app/assets/theme-a.js"></SCRIPT>' +
      '<LINK REL="ModulePreload" HREF="/app/assets/shared-b.js">'

    expect(initialScriptsIn(page)).toEqual(['/app/assets/theme-a.js', '/app/assets/shared-b.js'])
  })

  test('name a script once when the page both loads and preloads it', () => {
    const page =
      '<script type="module" src="/app/assets/index-a.js"></script>' +
      '<link rel="modulepreload" href="/app/assets/index-a.js">'

    expect(initialScriptsIn(page)).toEqual(['/app/assets/index-a.js'])
  })
})

describe('the initial JavaScript against its budget', () => {
  const files: InitialScript[] = [
    { url: '/app/assets/shared-a.js', bytes: 40 },
    { url: '/app/assets/index-b.js', bytes: 50 },
    { url: '/app/assets/theme-c.js', bytes: 10 },
  ]

  test('is within it at the budget and under it', () => {
    expect(initialJavaScriptOverBudget(files, 100)).toBeUndefined()
    expect(initialJavaScriptOverBudget(files, 1_000)).toBeUndefined()
  })

  test('one byte over names the total, the budget, the excess, and every file with its size, largest first', () => {
    expect(initialJavaScriptOverBudget(files, 99)).toBe(
      [
        "The web app's initial JavaScript is 100 bytes, 1 over its budget of 99:",
        '  50  /app/assets/index-b.js',
        '  40  /app/assets/shared-a.js',
        '  10  /app/assets/theme-c.js',
      ].join('\n'),
    )
  })
})
