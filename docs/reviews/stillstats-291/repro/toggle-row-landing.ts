// Adversarial repro for stillstats#291: does the charts card hold still when the numbers land, on a
// channel whose answer draws fewer charts than the placeholder's toggle row expects?
//
//   node docs/reviews/stillstats-291/repro/toggle-row-landing.ts free
//   node docs/reviews/stillstats-291/repro/toggle-row-landing.ts paid   (the control)
//
// It needs Chrome and the web app's build as the browser walk makes it, from the repo root:
//   RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
// It serves
// the build from the walk's stub API, holds the summary's read through the DevTools Fetch domain,
// measures the placeholder, lets the read land and measures again, at 375px and 1440px. It exits 1
// when the charts card's height or the numbers table's top moves by more than half a pixel.

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const tier = process.argv[2] === 'paid' ? 'paid' : 'free'
const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const stub = await startStubApi(0, { history: tier === 'paid' })
if (tier === 'free') stub.setTier('free')
stub.setFlags({ release_chart_toggles: true, release_summary_rhythm: true })

const profile = await mkdtemp(join(tmpdir(), 'stillstats-291-repro-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function socketUrl(): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Not written yet.
    }
    await delay(100)
  }
  throw new Error('Chrome did not open its DevTools port')
}

type Event = { method: string; params: Record<string, unknown>; sessionId?: string }

let failed = false
try {
  const socket = new WebSocket(await socketUrl())
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: object): void; reject(error: Error): void }>()
  const listeners: ((event: Event) => void)[] = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
      return
    }
    for (const listener of listeners) listener(message)
  })
  const call = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      nextId += 1
      pending.set(nextId, { resolve, reject })
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
    })

  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = (await call('Target.attachToTarget', { targetId, flatten: true })) as {
    sessionId: string
  }
  const send = (method: string, params?: object) => call(method, params, sessionId)
  const held: string[] = []
  listeners.push(({ method, params, sessionId: from }) => {
    if (from === sessionId && method === 'Fetch.requestPaused') held.push(String(params.requestId))
  })
  await send('Page.enable')
  await send('Runtime.enable')

  async function evaluate(expression: string): Promise<unknown> {
    const { result } = (await send('Runtime.evaluate', { expression, returnByValue: true })) as {
      result: { value: unknown }
    }
    return result.value
  }
  async function waitFor(expression: string, what: string): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt++) {
      if ((await evaluate(expression)) === true) return
      await delay(50)
    }
    throw new Error(what)
  }

  interface Measured {
    toggles: string[]
    toggleRowHeight: number
    chartPlaces: number
    chartsTop: number
    chartsHeight: number
    tableTop: number
  }
  const measure = (placeholder: boolean) =>
    evaluate(`(() => {
      const grid = [...document.querySelectorAll('.summary-grid')].find((each) => (each.closest('.placeholders') !== null) === ${placeholder})
      if (!grid) return null
      const cardOf = (type) => [...grid.children].find((child) => child.dataset.cardType === type)
      const charts = cardOf('charts')
      const table = cardOf('numbersTable')
      if (!charts || !table) return null
      const row = charts.querySelector('.chart-toggles')
      const box = charts.getBoundingClientRect()
      return {
        toggles: row ? [...row.children].map(({ textContent }) => textContent) : [],
        toggleRowHeight: row ? row.getBoundingClientRect().height : 0,
        chartPlaces: charts.querySelectorAll('.metric-chart').length,
        chartsTop: box.top + scrollY,
        chartsHeight: box.height,
        tableTop: table.getBoundingClientRect().top + scrollY,
      }
    })()`) as Promise<Measured | null>

  for (const [name, metrics] of [
    ['375px', { width: 375, height: 812, deviceScaleFactor: 2 }],
    ['1440px', { width: 1440, height: 900, deviceScaleFactor: 1 }],
  ] as const) {
    await send('Emulation.setDeviceMetricsOverride', { ...metrics, mobile: false })
    held.length = 0
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/summary*' }] })
    await send('Page.navigate', { url: `${stub.origin}/app/` })
    await waitFor(
      `document.querySelector('.placeholders .summary-grid > [data-card-type="numbersTable"]') !== null`,
      `At ${name}, the summary placeholder held no place for the numbers table`,
    )
    for (let attempt = 0; attempt < 100 && held.length === 0; attempt++) await delay(50)
    if (held.length === 0) throw new Error(`At ${name}, the summary read was never held`)
    await delay(300)
    const place = await measure(true)
    if (!place) throw new Error(`At ${name}, the placeholder holds no charts card or numbers table`)
    await send('Fetch.disable')
    await waitFor(
      `[...document.querySelectorAll('.summary-grid')].some((each) => each.closest('.placeholders') === null && each.querySelector('.metric-charts .chart-toggles button') !== null)`,
      `At ${name}, no heading toggle landed`,
    )
    let landed = await measure(false)
    for (let attempt = 0; attempt < 20; attempt++) {
      await delay(100)
      const next = await measure(false)
      if (JSON.stringify(next) === JSON.stringify(landed)) break
      landed = next
    }
    if (!landed) throw new Error(`At ${name}, no charts card or numbers table landed`)
    const moved =
      Math.abs(place.chartsHeight - landed.chartsHeight) > 0.5 ||
      Math.abs(place.chartsTop - landed.chartsTop) > 0.5 ||
      Math.abs(place.tableTop - landed.tableTop) > 0.5
    if (moved) failed = true
    console.log(
      JSON.stringify(
        { tier, width: name, verdict: moved ? 'MOVED' : 'held still', place, landed },
        null,
        2,
      ),
    )
  }
  socket.close()
} finally {
  chrome.kill()
  await stub.close()
  await delay(300)
  await rm(profile, { recursive: true, force: true }).catch(() => undefined)
}
process.exit(failed ? 1 : 0)
