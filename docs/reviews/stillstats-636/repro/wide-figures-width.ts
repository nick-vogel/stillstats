// Measurement (stillstats#636): the room the numbers table has left at 1280px and 1366px with every
// value column shown (the stored history, revenue and its three sources) and both average columns,
// on made-up figures wider than the walk's sample: six-digit views and engaged views a day,
// five-digit watch hours a day, four-digit revenue and each source a day, 1:02:05 and 112.5% in the
// average columns, and the total row summed from those days. Run after `pnpm test:browser` has
// built apps/web/dist: node docs/reviews/stillstats-636/repro/wide-figures-width.ts
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'
import { appliedCopyOf } from '../../../../packages/api-types/src/index.ts'

type Json = Record<string, unknown>

function widened(body: Json): Json {
  const daily = body.daily as Json[]
  let views = 0
  let engagedViews = 0
  let minutes = 0
  daily.forEach((day, i) => {
    day.views = 123456 + i * 1111
    day.engagedViews = 98765 + i * 1111
    day.estimatedMinutesWatched = 740700 + i * 600
    views += day.views as number
    engagedViews += day.engagedViews as number
    minutes += day.estimatedMinutesWatched as number
    if (typeof day.estimatedRevenue === 'number') {
      day.estimatedRevenue = 5678.91
      day.estimatedAdRevenue = 2345.67
      day.estimatedRedPartnerRevenue = 1234.56
    }
    if (typeof day.averageViewDuration === 'number') day.averageViewDuration = 3725
    if (typeof day.averageViewPercentage === 'number') day.averageViewPercentage = 112.5
  })
  body.views = views
  body.engagedViews = engagedViews
  body.estimatedMinutesWatched = minutes
  body.averageViewDuration = 3725
  if (typeof body.averageViewPercentage === 'number') body.averageViewPercentage = 112.5
  const revenue = body.revenue as Json
  if (typeof revenue.estimatedRevenue === 'number') {
    revenue.estimatedRevenue = 5678.91 * daily.length
    revenue.estimatedAdRevenue = 2345.67 * daily.length
    revenue.estimatedRedPartnerRevenue = 1234.56 * daily.length
  }
  return body
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const stub = await startStubApi(0, { history: true })
stub.setFlags({
  release_average_viewed: true,
  release_phone_controls: true,
  release_phone_retention: true,
})
const profile = await mkdtemp(join(tmpdir(), 'wide-figures-'))
const chrome = spawn(
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
try {
  let url = ''
  for (let i = 0; i < 100 && !url; i++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) url = `ws://127.0.0.1:${port}${path}`
    } catch {}
    if (!url) await delay(100)
  }
  const socket = new WebSocket(url)
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))
  let id = 0
  const pending = new Map<number, (value: Json) => void>()
  let sessionId = ''
  const call = (method: string, params: object = {}, session?: string) =>
    new Promise<Json>((resolve) => {
      id += 1
      pending.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params, sessionId: session }))
    })
  const send = (method: string, params: object = {}) => call(method, params, sessionId)
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const resolve = pending.get(message.id)
      pending.delete(message.id)
      if (typeof resolve === 'function')
        resolve(message.error ? { error: message.error } : message.result)
    } else if (message.method === 'Fetch.requestPaused') {
      const { requestId, responseStatusCode, responseHeaders } = message.params
      void (async () => {
        const { body, base64Encoded } = (await send('Fetch.getResponseBody', { requestId })) as {
          body: string
          base64Encoded: boolean
        }
        const text = base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body
        const wide = JSON.stringify(widened(JSON.parse(text)))
        await send('Fetch.fulfillRequest', {
          requestId,
          responseCode: responseStatusCode,
          responseHeaders: (responseHeaders as { name: string; value: string }[]).filter(
            ({ name }) => !['content-length', 'content-encoding'].includes(name.toLowerCase()),
          ),
          body: Buffer.from(wide).toString('base64'),
        })
      })()
    }
  })
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  sessionId = ((await call('Target.attachToTarget', { targetId, flatten: true })) as Json)
    .sessionId as string
  await send('Fetch.enable', {
    patterns: [{ urlPattern: '*/api/channels/*/summary*', requestStage: 'Response' }],
  })
  await fetch(`${stub.origin}/api/me/preferences`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ layout: appliedCopyOf('everything', new Set()), revenueSources: true }),
  })
  for (const width of [1280, 1366]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    for (const cards of [
      'engagedViews',
      'averageViewDuration',
      'averageViewDuration,averageViewPercentage',
    ]) {
      await send('Page.navigate', { url: `${stub.origin}/app/?window=last28&card=${cards}` })
      let table: Json | null = null
      for (let i = 0; i < 100 && !table; i++) {
        await delay(100)
        const { result } = (await send('Runtime.evaluate', {
          returnByValue: true,
          expression: `(() => {
            const box = document.querySelector('section.metric-charts .numbers-table')
            const row = box && box.querySelector('tbody tr')
            if (!row || !box.querySelector('thead th[colspan]')) return null
            return {
              columns: box.querySelectorAll('thead tr:first-child th').length,
              box: box.clientWidth,
              overflow: box.scrollWidth - box.clientWidth,
              page: document.documentElement.scrollWidth - innerWidth,
              first: [...row.children].map((cell) => cell.textContent).join(' | '),
              total: [...box.querySelectorAll('tfoot tr:first-child > *')].map((cell) => cell.textContent).join(' | '),
            }
          })()`,
        })) as { result?: { value?: Json } }
        table = result?.value ?? null
      }
      console.log(`${width}px card=${cards}: ${JSON.stringify(table)}`)
    }
  }
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
