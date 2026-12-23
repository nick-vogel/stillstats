// Repro (stillstats#632 / stillstats#636, fixed by stillstats#653): at 1280px with the default
// preferences (revenueSources false), Everything holding the Average viewed card, stored history,
// and an average column shown, Week, Month and Quarter groupings must fit the numbers table's box at
// the walk's sample figures, as they do with release_average_viewed off. Before stillstats#653 they
// ran 26px, 34px and 38px past it with both average columns.
// Each line also prints `room`: the box's width less the table's narrowest width (its min-content),
// the pixels a wider figure can still take before the table scrolls sideways inside its box.
// Run after building apps/web:
//   RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-632/repro/grouped-table-width.ts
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
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'stillstats-632-grouped-width-'))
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

  const groupings = [
    ['week', 'window=last28&group=week'],
    ['month', 'window=last90&group=month'],
    ['quarter', 'window=last365&group=quarter'],
  ] as const
  const choices = [
    ['both', 'averageViewDuration,averageViewPercentage'],
    ['duration', 'averageViewDuration'],
    ['viewed', 'averageViewPercentage'],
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
    for (const [grouping, query] of groupings) {
      for (const [columns, cards] of flagOn ? choices : choices.slice(0, 1)) {
        await send('Page.navigate', { url: `${stub.origin}/app/?${query}&card=${cards}` })
        let table: TableMeasure | null = null
        for (let i = 0; i < 100 && !table; i++) {
          await delay(50)
          const { result } = (await send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const box = document.querySelector('section.metric-charts .numbers-table')
              const table = box?.querySelector('table')
              if (!box || !table || !box.querySelector('tbody tr')) return null
              const measure = {
                box: box.clientWidth,
                overflow: Math.round((box.scrollWidth - box.clientWidth) * 10) / 10,
                page: Math.round((document.documentElement.scrollWidth - innerWidth) * 10) / 10,
                columns: box.querySelectorAll('thead tr:first-child th').length,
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
          `1280px flag=${flagOn ? 'on ' : 'off'} grouping=${grouping.padEnd(7)} averages=${flagOn ? columns.padEnd(8) : 'none    '} sources=false: ${JSON.stringify(table)}`,
        )
        if (!table || table.overflow > 0.5 || table.page > 0.5) failed = true
      }
    }
  }
} finally {
  chrome.kill()
  await new Promise((resolve) => chrome.once('exit', resolve))
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
console.log(failed ? 'BROKE: a grouped numbers table runs past its box at 1280px' : 'HELD')
process.exit(failed ? 1 : 0)
