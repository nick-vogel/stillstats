// Retakes the homepage screenshot, apps/site/public/app-screenshot.webp (creator-analytics#39), and
// the narrower file of the same screen that phones download, app-screenshot-1280.webp
// (stillstats#879):
//
//   pnpm --filter @creator-analytics/site screenshot
//
// It builds the web app with no OpenPanel or GlitchTip host, serves it from the stub API with the
// sample channel, opens /app in headless Chrome and saves the screen once nothing is loading. It
// needs Google Chrome, at CHROME_PATH or in /Applications, and adds no dependency: it speaks the
// Chrome DevTools Protocol over Node's own WebSocket.
//
// The viewport is 1280 by 1232 CSS pixels. At a device scale of 1.5 the image is 1920 by 1848, and
// at 1 it is 1280 by 1232. The viewport is tall enough for the six metric cards and the engaged
// views chart, and it stops in the video list below them (creator-analytics#455). The homepage shows
// the image at up to about 1008 CSS pixels wide, where 1920 pixels stay sharp on a 2x screen, and at
// up to 400 on a phone 440 wide, which needs 1200 pixels at 3x.
//
// Chrome encodes the WebP itself. The protocol's definition calls `quality` "jpeg only", but
// Chromium's page_handler.cc passes it to its WebP encoder too, with 80 as the default.
import { readFileSync, realpathSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { type Layout, layoutFormatVersion } from '@creator-analytics/api-types'
import { readReleaseContent } from '@creator-analytics/releases'
import { connect, delay, run } from './devtools.ts'
import { browserSocketUrl, launchChrome } from './headless-chrome.ts'
import { startStubApi } from './stub-api.ts'

const viewport = { width: 1280, height: 1232 }
/** The files a retake writes into `public/`, which the homepage's `srcset` names. */
export const screenshotFiles = [
  { name: 'app-screenshot.webp', deviceScaleFactor: 1.5 },
  { name: 'app-screenshot-1280.webp', deviceScaleFactor: 1 },
]
const webpQuality = 90
const outputFolder = new URL('../../public/', import.meta.url)
const productionFlagsPath = fileURLToPath(
  new URL('../../../api/flags/production.json', import.meta.url),
)

/** The build's environment, without the hosts that would send the capture's events or errors. */
function buildEnvironment(): NodeJS.ProcessEnv {
  const env = { ...process.env }
  delete env.VITE_OPENPANEL_API_URL
  delete env.VITE_GLITCHTIP_DSN
  return env
}

// Ready when the fonts have loaded, no region is busy, no placeholder is left, every image in the
// viewport has loaded (the list's thumbnails load lazily, so those below it never do), and two
// frames have drawn since.
const readyCheck = `(async () => {
  await document.fonts.ready
  const busy = document.querySelector('[aria-busy="true"], [class*="placeholder"]')
  const images = [...document.images]
    .filter((image) => image.getBoundingClientRect().top < innerHeight)
    .every((image) => image.complete && image.naturalWidth > 0)
  const charts = document.querySelectorAll('svg path').length > 0
  if (busy || !images || !charts || document.fonts.status !== 'loaded') return false
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return true
})()`

/** The screen once it has loaded, as one image per device scale, from one page and one load. */
async function capture(origin: string, deviceScaleFactors: number[]): Promise<Buffer[]> {
  const chrome = await launchChrome('stillstats-screenshot-')
  try {
    const browser = await connect(await browserSocketUrl(chrome.profile))
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = (await browser.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    })) as { sessionId: string }
    const send = (method: string, params?: object) => browser.send(method, params, sessionId)
    await send('Page.enable')
    const setScale = (deviceScaleFactor?: number) =>
      send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor, mobile: false })
    // The page loads at the first image's scale.
    await setScale(deviceScaleFactors[0])
    await send('Emulation.setScrollbarsHidden', { hidden: true })
    await send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: 'light' },
        { name: 'prefers-reduced-motion', value: 'reduce' },
      ],
    })
    const waitUntilReady = async () => {
      for (let attempt = 0; ; attempt++) {
        const { result } = (await send('Runtime.evaluate', {
          expression: readyCheck,
          awaitPromise: true,
          returnByValue: true,
        })) as { result: { value: unknown } }
        if (result.value === true) break
        if (attempt === 100) throw new Error('The channel screen did not finish loading')
        await delay(100)
      }
    }
    const loaded = new Promise<void>((resolve) => {
      browser.listen((event) => {
        if (event.method === 'Page.loadEventFired' && event.sessionId === sessionId) resolve()
      })
    })
    await send('Page.navigate', { url: `${origin}/app` })
    // A closed connection ends the wait too, and the next call then says so.
    await Promise.race([loaded, browser.closed])
    await waitUntilReady()
    const { result: banner } = (await send('Runtime.evaluate', {
      expression: `document.querySelector('[aria-label="New in Stillstats"]') !== null`,
      returnByValue: true,
    })) as { result: { value: unknown } }
    if (banner.value === true) {
      throw new Error('The homepage screenshot shows the "What\'s new" banner')
    }
    const images: Buffer[] = []
    for (const deviceScaleFactor of deviceScaleFactors) {
      await setScale(deviceScaleFactor)
      await waitUntilReady()
      const { data } = (await send('Page.captureScreenshot', {
        format: 'webp',
        quality: webpQuality,
      })) as { data: string }
      images.push(Buffer.from(data, 'base64'))
    }
    browser.close()
    return images
  } finally {
    chrome.close()
  }
}

/**
 * The homepage screenshot's layout: six metric cards in two rows of three above the charts card,
 * a layout a creator can set up in the app's own layout editor (stillstats#730).
 */
export const screenshotLayout: Layout = {
  version: layoutFormatVersion,
  cards: [
    { type: 'engagedViews', width: 4 },
    { type: 'watchTime', width: 4 },
    { type: 'revenue', width: 4 },
    { type: 'views', width: 4 },
    { type: 'subscribersGained', width: 4 },
    { type: 'averageViewDuration', width: 4 },
    { type: 'charts', width: 12 },
  ],
  audience: true,
  retention: true,
}

/**
 * The stub options the screenshot capture runs with: the newest highlighted release in
 * `contentRoot` as `whatsNewMarker`, so a retake never shows the "What's new" banner whatever
 * highlights later releases add (stillstats#729), production's feature flags, and the six-card
 * screenshot layout (stillstats#730).
 */
export function screenshotStubOptions(contentRoot?: string): {
  whatsNewMarker?: string
  flags: Record<string, boolean>
  layout: Layout
} {
  const newest = readReleaseContent(contentRoot).highlights[0]?.release
  const flags = JSON.parse(readFileSync(productionFlagsPath, 'utf8')) as Record<string, boolean>
  return {
    ...(newest === undefined ? {} : { whatsNewMarker: newest }),
    flags,
    layout: screenshotLayout,
  }
}

const isMain =
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))

if (isMain) {
  await run('pnpm', ['--filter', '@creator-analytics/web', 'build'], buildEnvironment())
  const stub = await startStubApi(
    0,
    screenshotStubOptions(process.env.RELEASE_CONTENT_ROOT || undefined),
  )
  try {
    const images = await capture(
      stub.origin,
      screenshotFiles.map(({ deviceScaleFactor }) => deviceScaleFactor),
    )
    if (stub.unanswered.length > 0) {
      throw new Error(`The stub had no answer for:\n${stub.unanswered.join('\n')}`)
    }
    for (const [index, { name }] of screenshotFiles.entries()) {
      const output = fileURLToPath(new URL(name, outputFolder))
      await writeFile(output, images[index] ?? '')
      console.log(`Wrote ${output}`)
    }
  } finally {
    await stub.close()
  }
}
