// stillstats#879: which picture file the homepage gives each screen, its bytes, and when the picture
// and the largest paint are done, for one or more built sites. Kept out of the suite: it needs Google
// Chrome, and its times are a machine's, not a pass or a fail.
//
// Build the site at each commit with the licensed fonts in place (`pnpm fonts`, then
// `pnpm --filter @creator-analytics/site build`), then run from the repo root:
//   node docs/reviews/stillstats-879/repro/homepage-picture.ts pick main=<dist> head=<dist>
//   node docs/reviews/stillstats-879/repro/homepage-picture.ts time main=<dist> head=<dist>
// `pick` also reads WebKit when PLAYWRIGHT_CORE names an installed playwright-core folder with its
// WebKit. `time` runs each case 6 times, the sites in turn, each run in a new Chrome with an empty
// cache and the CPU slowed 4 times, and prints the medians and every value.
//
// Limits: the server is on this machine, over HTTP/1.1, and Chrome slows the line itself, so a real
// phone, its line and Cloudflare are not measured. WebKit here is Playwright's, not an iPhone's
// Safari, and it gives which file it picks, no times.
import { readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { cpus, loadavg } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { connect, delay } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'

type Screen = { width: number; height: number; scale: number }

const runs = 6
const cpuSlowdown = 4
const screens: Screen[] = [
  { width: 360, height: 780, scale: 3 },
  { width: 390, height: 844, scale: 3 },
  { width: 402, height: 874, scale: 3 },
  { width: 412, height: 765, scale: 2.625 },
  { width: 430, height: 932, scale: 3 },
  { width: 440, height: 956, scale: 3 },
  { width: 768, height: 1024, scale: 2 },
  { width: 834, height: 1194, scale: 2 },
  { width: 1024, height: 1366, scale: 2 },
  { width: 1100, height: 800, scale: 2 },
  { width: 1280, height: 800, scale: 1 },
  { width: 1440, height: 900, scale: 2 },
]
const timedScreens: Screen[] = [
  { width: 412, height: 765, scale: 2.625 },
  { width: 393, height: 659, scale: 3 },
]
const lines = [
  { name: '1.6 Mbps, 150 ms', latency: 150, downloadThroughput: 1.6e6 / 8 },
  { name: '10 Mbps, 40 ms', latency: 40, downloadThroughput: 10e6 / 8 },
]
const types: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

/** Serves a built site as the API does, its text gzipped. No visitor is signed in. */
async function serve(folder: string) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    if (pathname.startsWith('/api/')) {
      response.writeHead(401, { 'content-type': 'application/json' }).end('{}')
      return
    }
    const file = join(folder, pathname === '/' ? 'index.html' : pathname)
    const type = types[extname(file)]
    if (!type || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      response.writeHead(404).end()
      return
    }
    const body = readFileSync(file)
    const text = ['.css', '.html', '.js', '.svg'].includes(extname(file))
    response.writeHead(200, {
      'content-type': type,
      ...(text ? { 'content-encoding': 'gzip' } : {}),
    })
    response.end(text ? gzipSync(body) : body)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    close: () => {
      server.close()
      server.closeAllConnections()
    },
  }
}

// With width descriptors, `naturalWidth` is the width the `sizes` attribute gives.
const readPicture = `(() => {
  const picture = document.querySelector('.app-screenshot')
  const files = performance.getEntriesByType('resource').filter(({ name }) => name.endsWith('.webp'))
  return JSON.stringify({
    file: picture.currentSrc.split('/').pop(),
    shown: Math.round(picture.getBoundingClientRect().width * 10) / 10,
    sizes: picture.srcset ? picture.naturalWidth : null,
    downloads: files.map(({ name, encodedBodySize }) => [name.split('/').pop(), encodedBodySize]),
    finished: Math.round(Math.max(...files.map(({ responseEnd }) => responseEnd))),
    largest: window.largestPaint?.time,
    element: window.largestPaint?.element,
  })
})()`

const watchLargestPaint = `new PerformanceObserver((list) => {
  const entry = list.getEntries().at(-1)
  window.largestPaint = {
    time: Math.round(entry.startTime),
    element: entry.element?.className || entry.element?.tagName,
  }
}).observe({ type: 'largest-contentful-paint', buffered: true })`

type Reading = {
  file: string
  shown: number
  sizes: number | null
  downloads: [string, number][]
  finished: number
  largest: number
  element: string
}

async function readInChrome(
  url: string,
  { width, height, scale }: Screen,
  line?: (typeof lines)[number],
): Promise<Reading> {
  const chrome = await launchChrome('stillstats-879-')
  try {
    const browser = await connect(await browserSocketUrl(chrome.profile))
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = (await browser.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    })) as { sessionId: string }
    const send = (method: string, params?: object) => browser.send(method, params, sessionId)
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: width < 1100,
    })
    if (line) {
      const { latency, downloadThroughput } = line
      await send('Network.enable')
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency,
        downloadThroughput,
        uploadThroughput: downloadThroughput,
      })
      await send('Emulation.setCPUThrottlingRate', { rate: cpuSlowdown })
    }
    await send('Page.addScriptToEvaluateOnNewDocument', { source: watchLargestPaint })
    const loaded = new Promise<void>((done) => {
      browser.listen(({ method }) => {
        if (method === 'Page.loadEventFired') done()
      })
    })
    await send('Page.navigate', { url })
    await Promise.race([loaded, browser.closed])
    await delay(line ? 1500 : 300)
    const { result } = (await send('Runtime.evaluate', {
      expression: readPicture,
      returnByValue: true,
    })) as { result: { value: string } }
    browser.close()
    return JSON.parse(result.value)
  } finally {
    chrome.close()
  }
}

async function readInWebKit(url: string, playwrightCore: string): Promise<Reading[]> {
  const { webkit } = createRequire(join(resolve(playwrightCore), 'package.json'))('playwright-core')
  const browser = await webkit.launch()
  try {
    const readings: Reading[] = []
    for (const { width, height, scale } of screens) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
      await page.goto(url, { waitUntil: 'load' })
      readings.push(JSON.parse(await page.evaluate(readPicture)))
      await page.close()
    }
    return readings
  } finally {
    await browser.close()
  }
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = sorted.length / 2
  return Math.round(
    ((sorted[Math.ceil(middle) - 1] ?? Number.NaN) + (sorted[Math.floor(middle)] ?? Number.NaN)) /
      2,
  )
}

const [mode, ...named] = process.argv.slice(2)
if (!['pick', 'time'].includes(mode ?? '') || named.length === 0) {
  throw new Error('Usage: homepage-picture.ts pick|time <name>=<built site> ...')
}
const sites = await Promise.all(
  named.map(async (argument) => {
    const [name = '', folder = ''] = argument.split('=')
    return { name, ...(await serve(resolve(folder))) }
  }),
)
const load = () =>
  loadavg()
    .map((value) => value.toFixed(1))
    .join(' ')
console.log(`Node ${process.version}, ${cpus().length} cores, load ${load()}`)

try {
  if (mode === 'pick') {
    const playwrightCore = process.env.PLAYWRIGHT_CORE
    for (const { name, url } of sites) {
      const inChrome: Reading[] = []
      for (const screen of screens) inChrome.push(await readInChrome(url, screen))
      const engines: [string, Reading[]][] = [['Chrome', inChrome]]
      if (playwrightCore) engines.push(['WebKit', await readInWebKit(url, playwrightCore)])
      for (const [engine, readings] of engines) {
        for (const [index, { file, shown, sizes, downloads }] of readings.entries()) {
          const { width, scale } = screens[index] as Screen
          console.log(
            `${name} ${engine} ${width} px at ${scale}x: ${file}, downloads ${JSON.stringify(downloads)}, shown ${shown} px wide (${Math.round(shown * scale)} device px), sizes says ${sizes ?? 'nothing'}`,
          )
        }
      }
    }
  } else {
    for (const line of lines) {
      for (const screen of timedScreens) {
        const readings = new Map<string, Reading[]>(sites.map(({ name }) => [name, []]))
        for (let run = 0; run < runs; run++) {
          for (const { name, url } of sites) {
            readings.get(name)?.push(await readInChrome(url, screen, line))
          }
        }
        for (const [name, all] of readings) {
          const finished = all.map((reading) => reading.finished)
          const largest = all.map((reading) => reading.largest)
          console.log(
            `${name} ${screen.width} x ${screen.height}, ${line.name}: ${all[0]?.file} finished ${median(finished)} ms [${finished}], largest paint ${median(largest)} ms [${largest}] on ${[...new Set(all.map(({ element }) => element))]}`,
          )
        }
      }
    }
  }
  console.log(`Load at the end ${load()}`)
} finally {
  for (const { close } of sites) close()
}
