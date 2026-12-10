// Adversarial repro for stillstats#294, in headless Chrome against the browser walk's stub API.
//
// It loads the channel summary with `release_chart_toggles` on and a chart choice of the net
// subscribers chart alone, holds the summary's read through the DevTools Fetch domain, measures
// the placeholder, lets the read go, and measures what lands, at 1440px and at 375px, with every
// format and with Shorts chosen.
//
// Build the web app first, as the browser walk does, then run from the repository root:
//
//   pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-294/repro/note-place.ts
//
// It exits 1 when a held place is not the landed one, and 0 when every place holds.
// Chrome reaches no host but 127.0.0.1 (`--host-resolver-rules`).

import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const stub = await startStubApi(0, { history: true })
stub.setFlags({ release_chart_toggles: true, release_summary_rhythm: true })
const profile = await mkdtemp(join(tmpdir(), 'stillstats-294-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

async function browserSocketUrl(): Promise<string> {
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

type Box = { top: number; height: number; left: number; width: number } | null
interface Measured {
  held: boolean
  charts: number
  note: Box
  noteText: string | null
  noteClipped: boolean | null
  plot: Box
  card: Box
  table: Box
  zeroLine: Box
  plotBox: Box
  labels: (string | null)[]
  lines: { top: number; height: number }[]
}

const measure = `(() => {
  const placeholders = document.querySelector('.placeholders')
  const held = placeholders !== null
  const root = placeholders ?? document
  const charts = [...root.querySelectorAll('.metric-charts .metric-chart')]
  const chart = charts.at(-1)
  const box = (element) => {
    if (!element) return null
    const { top, height, left, width } = element.getBoundingClientRect()
    return { top: top + scrollY, height, left, width }
  }
  const note = chart?.querySelector(
    held ? '.placeholder-note, .placeholder-net-every-format-note' : 'p.note',
  ) ?? null
  const plot = chart?.querySelector('.chart-plot') ?? null
  return {
    held,
    charts: charts.length,
    note: box(note),
    noteText: held ? null : (note?.textContent ?? null),
    noteClipped: note && !held ? note.scrollWidth > note.clientWidth : null,
    plot: box(chart?.querySelector(held ? '.placeholder-chart' : '.chart')),
    card: box(root.querySelector('.summary-grid > [data-card-type="charts"]')),
    table: box(root.querySelector('.summary-grid > [data-card-type="numbersTable"]')),
    zeroLine: box(chart?.querySelector('.zero-line')),
    plotBox: box(plot),
    labels: [...(chart?.querySelectorAll('.chart-label') ?? [])].map(({ textContent }) => textContent),
    lines: [...(plot?.querySelectorAll('svg path') ?? [])].map((path) => {
      const { top, height } = path.getBoundingClientRect()
      return { top: top + scrollY, height }
    }),
  }
})()`

const problems: string[] = []
try {
  const socket = new WebSocket(await browserSocketUrl())
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>()
  const held: string[] = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
    } else if (message.method === 'Fetch.requestPaused') {
      held.push(String(message.params.requestId))
    }
  })
  const call = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      nextId += 1
      pending.set(nextId, { resolve: resolve as (value: unknown) => void, reject })
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
    })
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = (await call('Target.attachToTarget', { targetId, flatten: true })) as {
    sessionId: string
  }
  const send = (method: string, params?: object) => call(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')
  const evaluate = async (expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: { value: unknown }; exceptionDetails?: { text: string } }
    if (exceptionDetails) throw new Error(exceptionDetails.text)
    return result.value
  }
  async function waitFor(expression: string, what: string): Promise<void> {
    for (let attempt = 0; attempt < 150; attempt++) {
      if ((await evaluate(expression)) === true) return
      await delay(100)
    }
    throw new Error(what)
  }

  const at = (value: number | undefined) => (value === undefined ? 'none' : value.toFixed(1))
  for (const width of [1440, 375]) {
    for (const format of ['all', 'short']) {
      const where = `At ${width}px, format ${format}:`
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      })
      held.length = 0
      await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/channels/*/summary*' }] })
      const query = `window=last7${format === 'all' ? '' : `&format=${format}`}&card=subscribers`
      await send('Page.navigate', { url: `${stub.origin}/app/?${query}` })
      await waitFor(
        `document.querySelector('.placeholders .summary-grid > [data-card-type="numbersTable"]') !== null`,
        `${where} the summary placeholder never showed`,
      )
      for (let attempt = 0; attempt < 100 && held.length === 0; attempt++) await delay(50)
      if (held.length === 0) throw new Error(`${where} the summary read was never held`)
      await delay(400)
      const before = (await evaluate(measure)) as Measured
      await send('Fetch.disable')
      await waitFor(
        `document.querySelector('.placeholders') === null && [...document.querySelectorAll('section.metric-charts .metric-chart h2')].some(({ textContent }) => textContent === 'Net subscribers')`,
        `${where} the net subscribers chart never landed`,
      )
      await delay(600)
      const after = (await evaluate(measure)) as Measured
      console.log(JSON.stringify({ width, format, held: before, landed: after }))

      if (!before.held || after.held) problems.push(`${where} the read was not held, then landed`)
      if (before.charts !== 1 || after.charts !== 1) {
        problems.push(
          `${where} ${before.charts} chart places held and ${after.charts} landed, not 1`,
        )
      }
      const moved = (name: string, a: number | undefined, b: number | undefined) => {
        if (a === undefined || b === undefined ? a !== b : Math.abs(a - b) > 0.5) {
          problems.push(`${where} ${name} is ${at(a)} held and ${at(b)} landed`)
        }
      }
      moved("the note's height", before.note?.height, after.note?.height)
      moved("the plot's top", before.plot?.top, after.plot?.top)
      moved("the charts card's height", before.card?.height, after.card?.height)
      moved("the numbers table's top", before.table?.top, after.table?.top)

      if (format !== 'all') {
        if (after.noteText !== 'These numbers count every format.') {
          problems.push(`${where} the landed note reads ${JSON.stringify(after.noteText)}`)
        }
        if (after.noteClipped) problems.push(`${where} the landed note is clipped`)
      } else if (after.note) problems.push(`${where} a note landed with no format chosen`)

      // The zero line against the line the library drew: the line runs from the top scale label's
      // number to the bottom one's, so zero is top / (top - bottom) of the way down its box.
      const [top, bottom] = after.labels.map((text) => Number((text ?? '').replace('−', '-')))
      const line = [...after.lines].sort((a, b) => b.height - a.height)[0]
      if (after.zeroLine && line && top !== undefined && bottom !== undefined && bottom < 0) {
        const zero = line.top + (line.height * top) / (top - bottom)
        if (Math.abs(zero - after.zeroLine.top) > 1.5) {
          problems.push(
            `${where} the zero line is at ${at(after.zeroLine.top)}, and the drawn line crosses zero at ${at(zero)}`,
          )
        }
      } else {
        problems.push(
          `${where} no zero line to place: ${JSON.stringify({ zeroLine: after.zeroLine, line, labels: after.labels })}`,
        )
      }
    }
  }
  socket.close()
} finally {
  chrome.kill()
  await stub.close()
  await delay(300)
  await rm(profile, { recursive: true, force: true })
}

if (problems.length > 0) {
  console.log(`BROKE:\n${problems.join('\n')}`)
  process.exit(1)
}
console.log('HELD: every held place is the landed one, and the zero line sits at zero')
