// Adversarial repro for stillstats#291: are the charts card's heading toggles the height of the
// "Show numbers as" buttons when the charts card shares a row with a taller card?
//
//   node docs/reviews/stillstats-291/repro/toggle-stretch.ts
//
// It needs Chrome and the web app's build as the browser walk makes it, from the repo root:
//   RELEASE_CONTENT_ROOT="$PWD/apps/web/test/fixtures/" VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
// It serves
// the build from the walk's stub API with the paid sample channel and `release_chart_toggles` on,
// at 1024x768, and measures the landed charts card twice for each chart choice, the default and
// the saved empty set: in Everything, where the charts card takes the full row (the control), and
// in a layout of five metric cards, then the charts card and the numbers table at 6 columns each,
// which share a row (the same top in the output). It exits 1 when
// a heading toggle or the empty line is taller beside the numbers table than on a row of its own.

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const stub = await startStubApi(0, { history: true })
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

  const measure = () =>
    evaluate(`(() => {
      const grid = [...document.querySelectorAll('.summary-grid')].find((each) => each.closest('.placeholders') === null)
      const cardOf = (type) => grid && [...grid.children].find((child) => child.dataset.cardType === type)
      const charts = cardOf('charts')
      const table = cardOf('numbersTable')
      if (!charts || !table) return null
      const heightOf = (element) => (element ? Math.round(element.getBoundingClientRect().height * 100) / 100 : null)
      return {
        chartsCardBox: [charts.getBoundingClientRect().left, charts.getBoundingClientRect().top + scrollY, charts.getBoundingClientRect().right].map(Math.round),
        numbersTableBox: [table.getBoundingClientRect().left, table.getBoundingClientRect().top + scrollY, table.getBoundingClientRect().right].map(Math.round),
        sectionHeight: heightOf(charts.querySelector('.metric-charts')),
        toggleRowHeight: heightOf(charts.querySelector('.chart-toggles')),
        chartsCardHeight: heightOf(charts),
        numbersTableHeight: heightOf(table),
        toggleHeights: [...charts.querySelectorAll('.chart-toggles button')].map(heightOf),
        modeButtonHeights: [...charts.querySelectorAll('fieldset[aria-label="Show numbers as"] :is(button, label)')].map(heightOf),
        emptyLineHeight: heightOf(charts.querySelector('.charts-empty')),
        chartsShown: charts.querySelectorAll('.metric-chart').length,
      }
    })()`) as Promise<{
      chartsCardHeight: number
      numbersTableHeight: number
      toggleHeights: number[]
      modeButtonHeights: number[]
      emptyLineHeight: number | null
      chartsShown: number
    } | null>
  const put = async (body: object) => {
    const answer = await fetch(`${stub.origin}/api/me/preferences`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (answer.status !== 200) throw new Error(`PUT /api/me/preferences answered ${answer.status}`)
  }
  const current = (await (await fetch(`${stub.origin}/api/me/preferences`)).json()) as {
    layout: { cards: { type: string; width: number }[] }
  }
  const everything = current.layout
  const sideBySide = {
    version: 1,
    audience: true,
    retention: true,
    cards: [
      { type: 'engagedViews', width: 4 },
      { type: 'watchTime', width: 4 },
      { type: 'revenue', width: 4 },
      { type: 'impressions', width: 4 },
      { type: 'ctr', width: 4 },
      { type: 'charts', width: 6 },
      { type: 'numbersTable', width: 6 },
    ],
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1024,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false,
  })
  for (const [choiceName, choice] of [
    ['the saved empty set', { chartChoice: [] }],
    ['the default, engaged views', { chartChoice: ['engagedViews'] }],
  ] as const) {
    const measured: Record<string, Awaited<ReturnType<typeof measure>>> = {}
    for (const [layoutName, layout] of [
      ['full row', everything],
      ['beside the numbers table', sideBySide],
    ] as const) {
      await put({ ...choice, layout })
      await send('Page.navigate', { url: `${stub.origin}/app/` })
      await waitFor(
        `[...document.querySelectorAll('.summary-grid')].some((each) => each.closest('.placeholders') === null && each.querySelector('.metric-charts .chart-toggles button') !== null)`,
        `With ${choiceName}, ${layoutName}: no heading toggle landed`,
      )
      await delay(600)
      measured[layoutName] = await measure()
    }
    const alone = measured['full row']
    const beside = measured['beside the numbers table']
    if (!alone || !beside) throw new Error(`With ${choiceName}: no charts card or numbers table`)
    const taller =
      Math.max(...beside.toggleHeights) - Math.max(...alone.toggleHeights) > 0.5 ||
      (beside.emptyLineHeight ?? 0) - (alone.emptyLineHeight ?? 0) > 0.5
    if (taller) failed = true
    console.log(
      JSON.stringify(
        { choice: choiceName, verdict: taller ? 'STRETCHED' : 'same height', ...measured },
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
