// What the numbers table costs the browser, on two real builds of the web app: the long tasks after
// the summary's answer, and the main thread's time for each mouse move over the first chart.
//
// Run from the repository root, with Node 24 and Google Chrome:
//
//   cd apps/web && NODE_ENV=production pnpm exec vite build --outDir "$OUT/before" --emptyOutDir
//   (the same at the other commit, into "$OUT/after")
//   node docs/reviews/stillstats-877/repro/table-render.ts "$OUT/before" "$OUT/after"
//
// Limits: headless Chrome on one Mac, the browser walk's stub API and its sample channel, and
// Chrome's own CPU throttling. No real device. A pass is `LOADS` loads (5) of each range at each CPU
// rate, and the passes run before, after, after, before, so a load that drifts falls on both builds.
import { readFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { loadavg } from 'node:os'
import { extname, join } from 'node:path'
import { connect, delay } from '../../../../apps/site/test/screenshot/devtools.ts'
import {
  browserSocketUrl,
  launchChrome,
} from '../../../../apps/site/test/screenshot/headless-chrome.ts'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const [before, after] = process.argv.slice(2)
if (!before || !after) throw new Error('Usage: table-render.ts <build before> <build after>')
const loads = Number(process.env.LOADS ?? 5)
const moves = 40
const ranges = ['last28', 'last90', 'last365']
const rates = [1, 4]

const stub = await startStubApi(0)
const api = new URL(stub.origin)
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
}
let served = before
const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname
  if (path.startsWith('/app/')) {
    const isFile = path.startsWith('/app/assets/') || path.startsWith('/app/fonts/')
    const file = join(served, isFile ? path.slice(5) : 'index.html')
    try {
      const body = readFileSync(file)
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
    return
  }
  const proxied = request(
    {
      host: api.hostname,
      port: api.port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: api.host },
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(res)
    },
  )
  proxied.on('error', () => res.writeHead(502).end())
  req.pipe(proxied)
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const address = server.address()
if (address === null || typeof address === 'string') throw new Error('No port')
const origin = `http://127.0.0.1:${address.port}`

const median = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN

const chrome = await launchChrome('stillstats-877-')
const browser = await connect(await browserSocketUrl(chrome.profile))

async function measure(range: string, rate: number) {
  const { browserContextId } = await browser.send('Target.createBrowserContext')
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
    width: 1280,
    height: 1000,
  })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method: string, params: Record<string, unknown> = {}) =>
    browser.send(method, params, sessionId)
  const read = async (expression: string) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      .value
  const taskMs = async () => {
    const { metrics } = await send('Performance.getMetrics')
    const task = metrics.find(({ name }: { name: string }) => name === 'TaskDuration')
    return task.value * 1000
  }
  await send('Page.enable')
  await send('Performance.enable')
  await send('Emulation.setCPUThrottlingRate', { rate })
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.longTasks = []
      new PerformanceObserver((list) => {
        for (const { startTime, duration } of list.getEntries()) longTasks.push([startTime, duration])
      }).observe({ type: 'longtask', buffered: true })`,
  })
  await send('Page.navigate', { url: `${origin}/app/?window=${range}` })
  await delay(rate === 1 ? 3000 : 6000)

  const answered: number = await read(
    `performance.getEntriesByType('resource').filter(({ name }) => /summary/.test(name)).at(-1).responseEnd`,
  )
  const tasks: [number, number][] = await read('longTasks')
  const longTasks = tasks
    .filter(([start, duration]) => start + duration > answered)
    .reduce((sum, [, duration]) => sum + duration, 0)
  const rows: number = await read(`document.querySelectorAll('.numbers-table tbody tr').length`)
  const headings: string = await read(
    `[...document.querySelectorAll('.numbers-table thead th')].map((th) => th.textContent).join(', ')`,
  )
  const [x, y, width, height]: number[] = await read(`(() => {
    const chart = [...document.querySelectorAll('svg')].find((svg) => {
      const { width, height } = svg.getBoundingClientRect()
      return width > 300 && height > 80
    })
    chart.scrollIntoView({ block: 'center' })
    const box = chart.getBoundingClientRect()
    return [box.x, box.y, box.width, box.height]
  })()`)
  await delay(300)
  const started = await taskMs()
  for (let i = 0; i < moves; i++) {
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: (x ?? 0) + 10 + (((width ?? 0) - 20) * i) / moves,
      y: (y ?? 0) + (height ?? 0) / 2,
    })
    await delay(20)
  }
  await delay(200)
  const perMove = ((await taskMs()) - started) / moves
  await browser.send('Target.disposeBrowserContext', { browserContextId })
  return { longTasks, perMove, rows, headings }
}

try {
  const passes = [
    ['before', before],
    ['after', after],
    ['after', after],
    ['before', before],
  ] as const
  for (const [pass, [name, build]] of passes.entries()) {
    served = build
    for (const rate of rates) {
      for (const range of ranges) {
        const load = loadavg()[0]?.toFixed(1)
        const runs = []
        for (let i = 0; i < loads; i++) runs.push(await measure(range, rate))
        const [first] = runs
        if (pass === 0 && rate === 1)
          console.log(`${range}: ${first?.rows} rows, ${first?.headings}`)
        console.log(
          `pass ${pass + 1} ${name} | ${range} at ${rate}x | n ${runs.length}`,
          `| long tasks ${median(runs.map(({ longTasks }) => longTasks)).toFixed(0)} ms`,
          `| a move ${median(runs.map(({ perMove }) => perMove)).toFixed(1)} ms`,
          `| load ${load}`,
        )
      }
    }
  }
} finally {
  browser.close()
  chrome.close()
  server.close()
  stub.close()
}
process.exit(0)
