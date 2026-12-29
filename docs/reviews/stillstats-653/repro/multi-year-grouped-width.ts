// Repro (stillstats#653 adversarial review): at 1280px with default preferences
// (revenueSources false), Everything holding the Average viewed card, stored history, and both
// average columns shown, every built-in window offered by the picker for week, month and quarter
// must fit the numbers table's box at the walk's sample figures, as every one of them does with
// release_average_viewed off. At HEAD 111f3ae9, last28 by week, last90 by month and last365 by
// quarter fit, while the multi-year windows (last365, last12months, last24months, lifetime) still
// run 38 to 39px past the box by week and 2 to 6px past it by month.
// Run after building apps/web:
//   RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-653/repro/multi-year-grouped-width.ts
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'
import { appliedCopyOf } from '../../../../packages/api-types/src/index.ts'

type Json = Record<string, unknown>

interface TableMeasure {
  box: number
  overflow: number
  room: number
  page: number
  columns: number
  first: string
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'stillstats-653-multi-year-'))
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

let failed = false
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
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data)) as { id?: number; error?: unknown; result?: Json }
    if (message.id === undefined) return
    const resolve = pending.get(message.id)
    pending.delete(message.id)
    if (typeof resolve === 'function')
      resolve(message.error ? { error: message.error } : (message.result ?? {}))
  })
  const call = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Json>((resolve) => {
      id += 1
      pending.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })
  const { targetId } = (await call('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await call('Target.attachToTarget', { targetId, flatten: true })) as {
    sessionId: string
  }
  const send = (method: string, params: object = {}) => call(method, params, sessionId)
  const put = (body: object) =>
    fetch(`${stub.origin}/api/me/preferences`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })

  const cases = [
    ['last365', 'week'],
    ['last12months', 'week'],
    ['last24months', 'week'],
    ['lifetime', 'week'],
    ['last365', 'month'],
    ['last12months', 'month'],
    ['last24months', 'month'],
    ['lifetime', 'month'],
  ] as const

  for (const flagOn of [false, true]) {
    stub.setFlags({
      release_average_viewed: flagOn,
      release_phone_controls: true,
      release_phone_retention: true,
    })
    await put({
      layout: appliedCopyOf('everything', flagOn ? new Set() : undefined),
      revenueSources: false,
    })
    for (const [windowName, grouping] of cases) {
      await send('Page.navigate', { url: 'about:blank' })
      await delay(20)
      await send('Page.navigate', {
        url: `${stub.origin}/app/?window=${windowName}&group=${grouping}&card=averageViewDuration,averageViewPercentage`,
      })
      let table: TableMeasure | null = null
      const expectedColumns = flagOn ? 10 : 8
      for (let i = 0; i < 100 && !table; i++) {
        await delay(50)
        const { result } = (await send('Runtime.evaluate', {
          returnByValue: true,
          expression: `(() => {
            const box = document.querySelector('section.metric-charts .numbers-table')
            const table = box?.querySelector('table')
            if (!box || !table || !box.classList.contains('numbers-table-periods') || !box.querySelector('tbody tr')) return null
            const columns = box.querySelectorAll('thead tr:first-child th').length
            if (columns !== ${expectedColumns}) return null
            const measure = {
              box: box.clientWidth,
              overflow: Math.round((box.scrollWidth - box.clientWidth) * 10) / 10,
              page: Math.round((document.documentElement.scrollWidth - innerWidth) * 10) / 10,
              columns,
              first: box.querySelector('tbody tr:first-child th')?.textContent?.trim() ?? '',
            }
            table.style.width = 'min-content'
            const narrowest = table.getBoundingClientRect().width
            table.style.width = ''
            return { ...measure, room: Math.round((box.clientWidth - narrowest) * 10) / 10 }
          })()`,
        })) as { result?: { value?: TableMeasure | null } }
        table = result?.value ?? null
      }
      console.log(
        `1280px flag=${flagOn ? 'on ' : 'off'} window=${windowName.padEnd(12)} grouping=${grouping.padEnd(5)} sources=false: ${JSON.stringify(table)}`,
      )
      if (!table || table.overflow > 0.5 || table.page > 0.5) failed = true
    }
  }
} finally {
  chrome.kill()
  if (chrome.exitCode === null && chrome.signalCode === null) {
    await new Promise((resolve) => chrome.once('exit', resolve))
  }
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
console.log(
  failed ? 'BROKE: a multi-year grouped numbers table runs past its box at 1280px' : 'HELD',
)
process.exit(failed ? 1 : 0)
