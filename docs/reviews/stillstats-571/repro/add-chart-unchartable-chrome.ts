// Adversarial pass repro for stillstats#571 finding 1 in real headless Chrome, against the built
// web app served by the browser walk's stub API. Build first, then run from the repo root:
//
//   VITE_YOUTUBE_IFRAME_API_URL=/sample/youtube-iframe-api.js pnpm --filter @creator-analytics/web build
//   node docs/reviews/stillstats-571/repro/add-chart-unchartable-chrome.ts
//
// Prints one JSON line per probe. Exit code 1 when any probe shows "Add a chart" with zero
// chart-toggling cards under it.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startStubApi } from '../../../../apps/site/test/screenshot/stub-api.ts'
import { appliedCopyOf } from '../../../../packages/api-types/src/index.ts'

const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const phone375 = { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const { from: _from, ...everythingCopy } = appliedCopyOf('everything')

const stub = await startStubApi(0, { history: true })
const profile = await mkdtemp(join(tmpdir(), 'break-571-'))
const chrome = spawn(
  chromePath,
  [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
let broke = false

try {
  let wsUrl = ''
  for (let i = 0; i < 100 && !wsUrl; i++) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')
      if (port && path) wsUrl = `ws://127.0.0.1:${port}${path}`
    } catch {}
    if (!wsUrl) await delay(100)
  }
  const socket = new WebSocket(wsUrl)
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))

  let nextId = 0
  const waiters: Array<{ id: number; resolve: (value: unknown) => void }> = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (typeof message.id !== 'number') return
    const index = waiters.findIndex((entry) => entry.id === message.id)
    if (index === -1) return
    const entry = waiters.splice(index, 1)[0]
    if (entry) entry.resolve(message.error ? { __error: message.error } : message.result)
  })
  const raw = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((resolve) => {
      nextId += 1
      waiters.push({ id: nextId, resolve: resolve as (value: unknown) => void })
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }))
    })

  const target = await raw('Target.createTarget', { url: 'about:blank' })
  const attached = await raw('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: true,
  })
  const sessionId = String(attached.sessionId)
  const send = (method: string, params?: object) => raw(method, params, sessionId)
  await send('Page.enable')
  await send('Runtime.enable')

  const evaluate = async (expression: string) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
    const inner = result.result as { value: unknown }
    return inner.value
  }
  const waitFor = async (expression: string, what: string) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return
      await delay(100)
    }
    throw new Error(`timed out: ${what}`)
  }
  const frames = () =>
    evaluate(
      'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150))))',
    )
  const resetPrefs = async () => {
    const res = await fetch(`${stub.origin}/api/me/preferences`, { method: 'DELETE' })
    if (!res.ok) throw new Error(`DELETE preferences failed: ${res.status}`)
  }
  const putPrefs = async (body: object) => {
    const res = await fetch(`${stub.origin}/api/me/preferences`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`PUT preferences failed: ${res.status}`)
  }
  const readAddChart = () =>
    evaluate(`(() => {
      const grid = [...document.querySelectorAll('.summary-grid')].find((e) => !e.closest('.placeholders'))
      if (!grid) return null
      const children = [...grid.children]
      const h2Index = children.findIndex((c) => c.matches('h2.summary-add-chart'))
      const under = h2Index >= 0 ? children.slice(h2Index + 1) : []
      const cardsUnder = under.map((c) => ({
        type: c.dataset.cardType ?? c.tagName,
        hasChartToggle: c.querySelector('button.card-choose, button.card-choose-detail') !== null,
      }))
      return {
        headingShown: h2Index >= 0,
        headingText: h2Index >= 0 ? children[h2Index].textContent : null,
        toggleableUnderHeading: cardsUnder.filter((c) => c.hasChartToggle).length,
        cardsUnder,
      }
    })()`) as Promise<{
      headingShown: boolean
      headingText: string | null
      toggleableUnderHeading: number
      cardsUnder: Array<{ type: string; hasChartToggle: boolean }>
    }>

  stub.setFlags({ release_date_range_picker: true, release_phone_controls: true })
  await send('Emulation.setDeviceMetricsOverride', phone375)

  // Probe 1: Free channel without revenue consent, custom layout with only unchartable remaining cards.
  stub.setTier('free')
  stub.setRevenueConsented(false)
  await resetPrefs()
  await putPrefs({
    layout: {
      ...everythingCopy,
      cards: [
        { type: 'engagedViews', width: 4 },
        { type: 'charts', width: 12 },
        { type: 'revenue', width: 4 },
        { type: 'impressions', width: 4 },
        { type: 'ctr', width: 4 },
      ],
    },
  })
  await send('Page.navigate', { url: `${stub.origin}/app/?window=last28` })
  await waitFor(
    `[...document.querySelectorAll('.summary-grid')].some((g) => !g.closest('.placeholders') && g.querySelector('[data-card-type="charts"] .metric-chart .chart') !== null)`,
    'probe 1 landed',
  )
  await frames()
  const p1 = await readAddChart()
  const p1Break = p1.headingShown && p1.toggleableUnderHeading === 0
  if (p1Break) broke = true
  console.log(
    JSON.stringify({
      probe: 'custom layout on free unconsented channel (revenue, impressions, ctr)',
      break: p1Break,
      ...p1,
    }),
  )

  // Probe 2: Paid channel on 2025 (before stored history starts), default Everything layout with
  // every drawable chart turned on: only unchartable impressions and CTR remain.
  stub.setTier('paid')
  stub.setRevenueConsented(true)
  await resetPrefs()
  await putPrefs({
    chartChoice: [
      'engagedViews',
      'watchTime',
      'revenue',
      'views',
      'subscribersGained',
      'averageViewDuration',
      'subscribers',
    ],
  })
  await send('Page.navigate', {
    url: `${stub.origin}/app/?window=custom&from=2025-01-01&to=2025-12-31`,
  })
  await waitFor(
    `[...document.querySelectorAll('.summary-grid')].some((g) => !g.closest('.placeholders') && g.querySelector('[data-card-type="charts"] .metric-chart .chart') !== null)`,
    'probe 2 landed',
  )
  await frames()
  const p2 = await readAddChart()
  const p2Break = p2.headingShown && p2.toggleableUnderHeading === 0
  if (p2Break) broke = true
  console.log(
    JSON.stringify({
      probe: 'Everything on 2025 (paid channel) with all drawable charts turned on',
      break: p2Break,
      ...p2,
    }),
  )
} finally {
  await stub.close()
  chrome.kill()
  await delay(200)
  await rm(profile, { recursive: true, force: true })
}
process.exit(broke ? 1 : 0)
