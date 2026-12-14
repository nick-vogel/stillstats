// Repro for stillstats#481 adversarial review finding 1:
// When Engaged views and views plots at 6rem (not first in a reordered layout) as the bottom chart
// under Week grouping with card comparison on, its 5-line hover card (107.9px) is taller than its
// 96px plot, overhangs the plot bottom by ~19.9px, and overlaps .metric-charts-axis by ~7.9px.
//
// Run from the repo root (after `pnpm --filter @creator-analytics/web build`):
//   node docs/reviews/stillstats-481/repro/six-rem-hover-card-overlap.ts
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'
import { appliedCopyOf } from '../../../../packages/api-types/src/index.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function browserSocketUrl(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) return `ws://127.0.0.1:${port}${path}`
    } catch {
      // Chrome has not written DevToolsActivePort yet.
    }
    await delay(100)
  }
  throw new Error('Chrome did not open its DevTools port')
}

async function connect(url: string) {
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 0
  const pending = new Map<number, { resolve(value: object): void; reject(error: Error): void }>()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id !== undefined) {
      const call = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) call?.reject(new Error(JSON.stringify(message.error)))
      else call?.resolve(message.result)
    }
  })
  return {
    send: (method: string, params: object = {}, sessionId?: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        nextId += 1
        pending.set(nextId, { resolve, reject })
        socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
      }),
    close: () => socket.close(),
  }
}

const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'repro-stillstats-481-'))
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
const chromeExited = new Promise<void>((resolve) => chrome.once('exit', () => resolve()))

try {
  const browser = await connect(await browserSocketUrl(profile))
  const { targetId } = (await browser.send('Target.createTarget', { url: 'about:blank' })) as {
    targetId: string
  }
  const { sessionId } = (await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  })) as { sessionId: string }
  const send = (method: string, params?: object) => browser.send(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')

  const evaluate = async (expression: string) => {
    const res = (await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result?: { value?: unknown }; exceptionDetails?: { text?: string } }
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text)
    return res.result?.value
  }
  const waitFor = async (expr: string, label: string) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expr)) return
      await delay(50)
    }
    throw new Error(`Timed out waiting for ${label}`)
  }

  const everything = appliedCopyOf('everything')
  const reordered = {
    ...everything,
    cards: [
      ...everything.cards.filter((card) => card.type === 'revenue'),
      ...everything.cards.filter((card) => card.type === 'watchTime'),
      ...everything.cards.filter((card) => card.type === 'engagedViews'),
      ...everything.cards.filter(
        (card) =>
          card.type !== 'revenue' && card.type !== 'watchTime' && card.type !== 'engagedViews',
      ),
    ],
  }

  stub.setFlags({
    release_chart_toggles: true,
    release_summary_rhythm: true,
    release_chart_grouping: true,
    release_card_comparison: true,
  })
  await fetch(`${stub.origin}/api/me/preferences`, { method: 'DELETE' })
  await fetch(`${stub.origin}/api/me/preferences`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ layout: reordered }),
  })

  const failures: string[] = []
  for (const width of [1440, 375]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.navigate', {
      url: `${stub.origin}/app/?window=last28&group=week&card=revenue,watchTime,engagedViews`,
    })
    await waitFor(
      `[...document.querySelectorAll('section.metric-charts .metric-chart h2')].map((el) => el.textContent).join('|') === 'Estimated revenue|Watch hours|Engaged views and views' && document.fonts.status === 'loaded'`,
      `charts landed at ${width}px`,
    )
    await evaluate(`(() => {
      const slider = document.querySelector('section.metric-charts .metric-chart [role="slider"]')
      slider?.focus()
      slider?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    })()`)
    await delay(150)

    const measured = (await evaluate(`(() => {
      const charts = [...document.querySelectorAll('section.metric-charts .metric-chart')]
      const ev = charts.find((chart) => chart.querySelector('h2')?.textContent === 'Engaged views and views')
      const plot = ev?.querySelector('.cursor-plot')?.getBoundingClientRect()
      const card = ev?.querySelector('.ts-chart-tooltip:not([hidden]) .chart-hover-card')?.getBoundingClientRect()
      const axis = document.querySelector('section.metric-charts .metric-charts-axis')?.getBoundingClientRect()
      const lines = [...(ev?.querySelectorAll('.chart-hover-card p') ?? [])].map((p) => p.textContent?.trim())
      if (!plot || !card || !axis) return null
      return {
        lines,
        plotHeight: Number(plot.height.toFixed(1)),
        cardHeight: Number(card.height.toFixed(1)),
        overhangPx: Number((card.bottom - plot.bottom).toFixed(1)),
        axisOverlapPx: Number((card.bottom - axis.top).toFixed(1)),
      }
    })()`)) as {
      lines: string[]
      plotHeight: number
      cardHeight: number
      overhangPx: number
      axisOverlapPx: number
    } | null

    if (!measured) {
      failures.push(`at ${width}px: hover card did not render`)
      continue
    }
    console.log(`${width}px:`, JSON.stringify(measured))
    if (measured.overhangPx > 0.5 || measured.axisOverlapPx > 0) {
      failures.push(
        `at ${width}px: 5-line hover card (${measured.cardHeight}px) overhangs ${measured.plotHeight}px plot by ${measured.overhangPx}px and overlaps .metric-charts-axis by ${measured.axisOverlapPx}px`,
      )
    }
  }

  browser.close()
  if (failures.length > 0) {
    console.error(`FAIL:\n- ${failures.join('\n- ')}`)
    process.exitCode = 1
  }
} finally {
  chrome.kill()
  await chromeExited
  await stub.close()
  await rm(profile, { recursive: true, force: true })
}
